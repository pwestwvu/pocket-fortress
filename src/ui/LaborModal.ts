import { LABOR_META, type LaborIdValue } from '../shared/constants';
import type { LaborLock, LaborPresetId, SettlerLaborState, UiSnapshot } from '../shared/types';

export interface LaborModalCallbacks {
  onSetAutoLabor: (enabled: boolean) => void;
  onSetLaborLock: (unitId: number, laborId: LaborIdValue, lock: LaborLock) => void;
  onApplyPreset: (unitId: number, preset: LaborPresetId) => void;
}

const PRESET_OPTIONS: Array<{ id: LaborPresetId; label: string }> = [
  { id: 'miner', label: 'Miner' },
  { id: 'farmer', label: 'Farmer' },
  { id: 'builder', label: 'Builder' },
  { id: 'crafter', label: 'Crafter' },
  { id: 'soldier_off', label: 'Soldier/Off' },
  { id: 'all_auto', label: 'All Auto' },
];

function nextLock(cur: LaborLock): LaborLock {
  if (cur === 'auto') return 'on';
  if (cur === 'on') return 'off';
  return 'auto';
}

function lockGlyph(lock: LaborLock): string {
  if (lock === 'on') return '✓';
  if (lock === 'off') return '✕';
  return '•';
}

interface LaborCellRef {
  btn: HTMLButtonElement;
  glyphSpan: HTMLSpanElement;
  rankSpan: HTMLSpanElement;
}

interface LaborRowRef {
  tr: HTMLTableRowElement;
  nameLine: HTMLDivElement;
  roleLine: HTMLDivElement;
  presetSelect: HTMLSelectElement;
  cells: Map<LaborIdValue, LaborCellRef>;
}

const PENDING_EDIT_MS = 800;

export class LaborModal {
  readonly el = document.createElement('section');
  private callbacks: LaborModalCallbacks;
  private autoToggleBtn = document.createElement('button');
  private closeBtn = document.createElement('button');
  private summaryEl = document.createElement('div');
  private gridWrap = document.createElement('div');

  private autoLaborEnabled = true;
  private settlers: SettlerLaborState[] = [];
  private open = false;
  private focusUnitId: number | null = null;

  private structureKey: string | null = null;
  private cornerTh: HTMLTableCellElement | null = null;
  private colCountRefs = new Map<LaborIdValue, HTMLSpanElement>();
  private rowRefs = new Map<number, LaborRowRef>();

  private pendingAutoToggleUntil = 0;
  private pendingCellEdits = new Map<string, number>();

  constructor(callbacks: LaborModalCallbacks) {
    this.callbacks = callbacks;
    this.el.className = 'labor-modal';
    this.el.setAttribute('data-testid', 'labor-modal');
    this.el.setAttribute('role', 'dialog');
    this.el.setAttribute('aria-label', 'Settler Labor Matrix');

    const header = document.createElement('div');
    header.className = 'labor-header';

    const title = document.createElement('strong');
    title.className = 'labor-title';
    title.textContent = 'Settler × Labor Grid';

    const controls = document.createElement('div');
    controls.className = 'labor-header-controls';

    this.autoToggleBtn.className = 'btn-accent';
    this.autoToggleBtn.setAttribute('data-testid', 'auto-labor-toggle');
    this.autoToggleBtn.addEventListener('click', () => {
      this.autoLaborEnabled = !this.autoLaborEnabled;
      this.pendingAutoToggleUntil = Date.now() + PENDING_EDIT_MS;
      this.syncAutoToggle();
      this.callbacks.onSetAutoLabor(this.autoLaborEnabled);
    });

    this.closeBtn.textContent = '✕ Close';
    this.closeBtn.setAttribute('data-testid', 'labor-close-btn');
    this.closeBtn.addEventListener('click', () => this.hide());

    controls.append(this.autoToggleBtn, this.closeBtn);
    header.append(title, controls);

    this.summaryEl.className = 'labor-summary';
    this.summaryEl.textContent = 'Tap cell: • Auto → ✓ Lock On → ✕ Lock Off';

    this.gridWrap.className = 'labor-grid-wrap';

    this.el.append(header, this.summaryEl, this.gridWrap);
    this.syncAutoToggle();
  }

  show(snap: UiSnapshot | null, focusUnitId?: number): void {
    this.focusUnitId = focusUnitId ?? null;
    this.open = true;
    this.el.classList.add('open');
    if (snap) {
      this.update(snap);
    } else if (this.structureKey === null) {
      this.buildGrid();
    } else {
      this.syncGrid();
    }
  }

  hide(): void {
    this.open = false;
    this.focusUnitId = null;
    this.el.classList.remove('open');
  }

  isOpen(): boolean {
    return this.open;
  }

  update(snap: UiSnapshot): void {
    const now = Date.now();
    if (now >= this.pendingAutoToggleUntil) {
      this.autoLaborEnabled = snap.autoLaborEnabled ?? this.autoLaborEnabled;
    }

    if (snap.settlers) {
      const prevById = new Map(this.settlers.map((s) => [s.unitId, s]));
      this.settlers = snap.settlers.map((s) => {
        const prev = prevById.get(s.unitId);
        const locks = { ...s.locks };
        const effective = { ...s.effective };

        if (prev) {
          for (const labor of LABOR_META) {
            const key = `${s.unitId}:${labor.id}`;
            const until = this.pendingCellEdits.get(key) ?? 0;
            if (now < until) {
              locks[labor.id] = prev.locks[labor.id] ?? locks[labor.id];
              effective[labor.id] = prev.effective[labor.id] ?? effective[labor.id];
            } else if (until > 0) {
              this.pendingCellEdits.delete(key);
            }
          }
        }

        return {
          ...s,
          locks,
          effective,
          skills: { ...s.skills },
        };
      });
    }

    this.syncAutoToggle();
    if (this.open) {
      const nextKey = this.settlers.map((s) => s.unitId).join(',');
      if (this.structureKey !== nextKey || this.gridWrap.childElementCount === 0) {
        this.buildGrid();
      } else {
        this.syncGrid();
      }
    }
  }

  private syncAutoToggle(): void {
    this.autoToggleBtn.textContent = this.autoLaborEnabled
      ? 'Auto-Assign All: ON'
      : 'Auto-Assign All: OFF';
    this.autoToggleBtn.setAttribute('aria-pressed', this.autoLaborEnabled ? 'true' : 'false');
    this.autoToggleBtn.classList.toggle('active', this.autoLaborEnabled);
  }

  private buildGrid(): void {
    this.gridWrap.innerHTML = '';
    this.rowRefs.clear();
    this.colCountRefs.clear();
    this.cornerTh = null;

    const nextKey = this.settlers.map((s) => s.unitId).join(',');
    this.structureKey = nextKey;

    if (this.settlers.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'docs-card';
      empty.textContent = 'Waiting for settler roster from simulation…';
      this.gridWrap.appendChild(empty);
      return;
    }

    const table = document.createElement('table');
    table.className = 'labor-table';

    const thead = document.createElement('thead');
    const headRow = document.createElement('tr');

    const cornerTh = document.createElement('th');
    cornerTh.className = 'labor-settler-col labor-corner';
    this.cornerTh = cornerTh;
    headRow.appendChild(cornerTh);

    for (const labor of LABOR_META) {
      const th = document.createElement('th');
      th.className = 'labor-col-head';
      th.title = labor.label;

      const nameSpan = document.createElement('span');
      nameSpan.className = 'labor-col-name';
      nameSpan.textContent = labor.shortLabel;

      const badge = document.createElement('span');
      badge.className = 'labor-col-count';
      this.colCountRefs.set(labor.id, badge);

      th.append(nameSpan, badge);
      headRow.appendChild(th);
    }

    thead.appendChild(headRow);
    table.appendChild(thead);

    const tbody = document.createElement('tbody');
    for (const settler of this.settlers) {
      const unitId = settler.unitId;
      const tr = document.createElement('tr');

      const nameTd = document.createElement('td');
      nameTd.className = 'labor-settler-col labor-settler-cell';

      const nameLine = document.createElement('div');
      nameLine.className = 'labor-settler-name';

      const roleLine = document.createElement('div');
      roleLine.className = 'labor-settler-role';

      const presetSelect = document.createElement('select');
      presetSelect.className = 'labor-preset-select';
      presetSelect.setAttribute('data-testid', `labor-preset-${unitId}`);
      presetSelect.setAttribute('aria-label', `Preset for ${settler.name}`);

      const defaultOpt = document.createElement('option');
      defaultOpt.value = '';
      defaultOpt.textContent = 'Preset…';
      presetSelect.appendChild(defaultOpt);

      for (const optDef of PRESET_OPTIONS) {
        const opt = document.createElement('option');
        opt.value = optDef.id;
        opt.textContent = optDef.label;
        presetSelect.appendChild(opt);
      }

      presetSelect.addEventListener('change', () => {
        const val = presetSelect.value as LaborPresetId | '';
        if (!val) return;
        for (const labor of LABOR_META) {
          this.pendingCellEdits.delete(`${unitId}:${labor.id}`);
        }
        this.callbacks.onApplyPreset(unitId, val);
        presetSelect.value = '';
      });

      nameTd.append(nameLine, roleLine, presetSelect);
      tr.appendChild(nameTd);

      const cells = new Map<LaborIdValue, LaborCellRef>();

      for (const labor of LABOR_META) {
        const td = document.createElement('td');
        const btn = document.createElement('button');
        btn.setAttribute('data-testid', `labor-cell-${unitId}-${labor.id}`);

        const glyphSpan = document.createElement('span');
        glyphSpan.className = 'labor-cell-glyph';

        const rankSpan = document.createElement('span');
        rankSpan.className = 'labor-cell-rank';

        btn.append(glyphSpan, rankSpan);
        btn.addEventListener('click', () => {
          const curSettler = this.settlers.find((s) => s.unitId === unitId);
          if (!curSettler) return;
          const next = nextLock(curSettler.locks[labor.id] ?? 'auto');
          curSettler.locks[labor.id] = next;
          if (next === 'on') curSettler.effective[labor.id] = true;
          if (next === 'off') curSettler.effective[labor.id] = false;
          this.pendingCellEdits.set(`${unitId}:${labor.id}`, Date.now() + PENDING_EDIT_MS);
          this.callbacks.onSetLaborLock(unitId, labor.id, next);
          this.syncGrid();
        });

        cells.set(labor.id, { btn, glyphSpan, rankSpan });
        td.appendChild(btn);
        tr.appendChild(td);
      }

      this.rowRefs.set(unitId, { tr, nameLine, roleLine, presetSelect, cells });
      tbody.appendChild(tr);
    }

    table.appendChild(tbody);
    this.gridWrap.appendChild(table);
    this.syncGrid();
  }

  private syncGrid(): void {
    if (this.cornerTh) {
      this.cornerTh.textContent = `Settler (${this.settlers.length})`;
    }

    for (const labor of LABOR_META) {
      const badge = this.colCountRefs.get(labor.id);
      if (!badge) continue;
      const activeCount = this.settlers.reduce(
        (sum, s) => sum + (s.effective[labor.id] ? 1 : 0),
        0
      );
      badge.classList.toggle('has-workers', activeCount > 0);
      badge.textContent = String(activeCount);
    }

    for (const settler of this.settlers) {
      const refs = this.rowRefs.get(settler.unitId);
      if (!refs) continue;

      refs.tr.classList.toggle(
        'labor-row-focused',
        this.focusUnitId !== null && settler.unitId === this.focusUnitId
      );
      if (refs.nameLine.textContent !== settler.name) {
        refs.nameLine.textContent = settler.name;
      }
      const roleText = settler.equippedTool
        ? `${settler.role} · ${settler.equippedTool}`
        : settler.role;
      if (refs.roleLine.textContent !== roleText) {
        refs.roleLine.textContent = roleText;
      }

      for (const labor of LABOR_META) {
        const cellRef = refs.cells.get(labor.id);
        if (!cellRef) continue;
        const lock: LaborLock = settler.locks[labor.id] ?? 'auto';
        const isEffective = Boolean(settler.effective[labor.id]);
        const skillRank =
          labor.skillId !== null ? (settler.skills[labor.skillId] ?? 0) : null;

        const nextClass = `labor-cell labor-lock-${lock}${isEffective ? ' labor-effective' : ''}`;
        if (cellRef.btn.className !== nextClass) {
          cellRef.btn.className = nextClass;
        }
        cellRef.btn.setAttribute('aria-pressed', lock === 'on' ? 'true' : 'false');
        cellRef.btn.setAttribute(
          'aria-label',
          `${settler.name} ${labor.label}: ${lock}${isEffective ? ' (active)' : ''}`
        );
        const glyph = lockGlyph(lock);
        if (cellRef.glyphSpan.textContent !== glyph) {
          cellRef.glyphSpan.textContent = glyph;
        }
        const rankText = skillRank !== null ? `R${skillRank}` : '·';
        if (cellRef.rankSpan.textContent !== rankText) {
          cellRef.rankSpan.textContent = rankText;
        }
      }
    }
  }
}
