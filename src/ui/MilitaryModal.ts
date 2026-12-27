import {
  MAX_SQUADS,
  MAX_SQUAD_SIZE,
  type MetalTierPreference,
  type SquadSchedule,
  type UniformPresetId,
} from '../shared/constants';
import type { CombatLogEntry, SquadSummary, UiSnapshot } from '../shared/types';

export type MilitaryModalTab = 'squads' | 'combat';

export interface MilitaryModalCallbacks {
  onCreateSquad: (name?: string) => void;
  onAssignMember: (squadId: number, unitId: number) => void;
  onRemoveMember: (squadId: number, unitId: number) => void;
  onSetUniform: (squadId: number, uniform: UniformPresetId, metalPref: MetalTierPreference) => void;
  onSetSchedule: (squadId: number, schedule: SquadSchedule) => void;
  onRequestMapOrder: (squadId: number, order: 'station' | 'patrol' | 'attack') => void;
  onStandDown: (squadId: number) => void;
  onToggleAlert: () => void;
}

const UNIFORM_LABELS: Record<UniformPresetId, string> = {
  light_skirmisher: 'Light Skirmisher',
  heavy_infantry: 'Heavy Infantry',
  marksman: 'Marksman',
  custom: 'Custom',
};

const METAL_LABELS: Record<MetalTierPreference, string> = {
  any: 'Any Metal',
  copper: 'Copper',
  bronze: 'Bronze',
  iron: 'Iron',
  steel: 'Steel',
};

const SCHEDULE_LABELS: Record<SquadSchedule, string> = {
  off_duty: 'Off Duty',
  train: 'Train',
  station: 'Station',
  patrol: 'Patrol',
  attack: 'Attack',
};

export class MilitaryModal {
  readonly el = document.createElement('section');
  private callbacks: MilitaryModalCallbacks;
  private tabSquadsBtn = document.createElement('button');
  private tabCombatBtn = document.createElement('button');
  private alertBtn = document.createElement('button');
  private closeBtn = document.createElement('button');
  private createSquadBtn = document.createElement('button');
  private summaryEl = document.createElement('div');
  private bodyEl = document.createElement('div');

  private activeTab: MilitaryModalTab = 'squads';
  private open = false;
  private lastSnapshot: UiSnapshot | null = null;

  constructor(callbacks: MilitaryModalCallbacks) {
    this.callbacks = callbacks;
    this.el.className = 'labor-modal military-modal';
    this.el.setAttribute('data-testid', 'military-modal');
    this.el.setAttribute('role', 'dialog');
    this.el.setAttribute('aria-label', 'Military & Combat Log');

    const header = document.createElement('div');
    header.className = 'labor-header';

    const title = document.createElement('strong');
    title.className = 'labor-title';
    title.textContent = 'Military & Defense';

    const headerControls = document.createElement('div');
    headerControls.className = 'labor-header-controls';

    this.alertBtn.type = 'button';
    this.alertBtn.textContent = '🛡 Alert: Safe Zone (Off)';
    this.alertBtn.setAttribute('data-testid', 'military-alert-btn');
    this.alertBtn.setAttribute('aria-pressed', 'false');
    this.alertBtn.addEventListener('click', () => this.callbacks.onToggleAlert());

    this.closeBtn.type = 'button';
    this.closeBtn.textContent = '✕ Close';
    this.closeBtn.setAttribute('data-testid', 'military-close-btn');
    this.closeBtn.addEventListener('click', () => this.hide());

    headerControls.append(this.alertBtn, this.closeBtn);
    header.append(title, headerControls);

    const tabs = document.createElement('div');
    tabs.className = 'modal-tabs';
    tabs.setAttribute('role', 'tablist');

    this.tabSquadsBtn.type = 'button';
    this.tabSquadsBtn.textContent = 'Squads';
    this.tabSquadsBtn.className = 'subtool-pill active';
    this.tabSquadsBtn.setAttribute('role', 'tab');
    this.tabSquadsBtn.setAttribute('aria-selected', 'true');
    this.tabSquadsBtn.setAttribute('data-testid', 'military-tab-squads');
    this.tabSquadsBtn.addEventListener('click', () => this.setTab('squads'));

    this.tabCombatBtn.type = 'button';
    this.tabCombatBtn.textContent = 'Combat Log';
    this.tabCombatBtn.className = 'subtool-pill';
    this.tabCombatBtn.setAttribute('role', 'tab');
    this.tabCombatBtn.setAttribute('aria-selected', 'false');
    this.tabCombatBtn.setAttribute('data-testid', 'military-tab-combat');
    this.tabCombatBtn.addEventListener('click', () => this.setTab('combat'));

    this.createSquadBtn.type = 'button';
    this.createSquadBtn.textContent = '+ Create Squad';
    this.createSquadBtn.className = 'btn-confirm';
    this.createSquadBtn.setAttribute('data-testid', 'military-create-squad-btn');
    this.createSquadBtn.addEventListener('click', () => this.callbacks.onCreateSquad());

    tabs.append(this.tabSquadsBtn, this.tabCombatBtn, this.createSquadBtn);

    this.summaryEl.className = 'labor-summary';
    this.bodyEl.className = 'stockpile-body';

    this.el.append(header, tabs, this.summaryEl, this.bodyEl);
  }

  setTab(tab: MilitaryModalTab): void {
    this.activeTab = tab;
    this.tabSquadsBtn.classList.toggle('active', tab === 'squads');
    this.tabSquadsBtn.setAttribute('aria-selected', tab === 'squads' ? 'true' : 'false');
    this.tabCombatBtn.classList.toggle('active', tab === 'combat');
    this.tabCombatBtn.setAttribute('aria-selected', tab === 'combat' ? 'true' : 'false');
    this.render();
  }

  show(snapshot: UiSnapshot | null, tab: MilitaryModalTab = 'squads'): void {
    this.open = true;
    this.lastSnapshot = snapshot;
    this.el.classList.add('open');
    this.setTab(tab);
  }

  hide(): void {
    this.open = false;
    this.el.classList.remove('open');
  }

  update(snapshot: UiSnapshot): void {
    this.lastSnapshot = snapshot;
    if (this.open) {
      this.render();
    }
  }

  private render(): void {
    const snap = this.lastSnapshot;
    const squads = snap?.squads ?? [];
    const safeAlert = Boolean(snap?.safeZoneAlert);
    const wildlifeCount = snap?.wildlifeCount ?? 0;
    const raiderCount = snap?.raiderCount ?? 0;

    this.alertBtn.textContent = safeAlert
      ? '🛡 Alert: Safe Zone (ON)'
      : '🛡 Alert: Safe Zone (Off)';
    this.alertBtn.className = safeAlert ? 'btn-danger active' : '';
    this.alertBtn.setAttribute('aria-pressed', safeAlert ? 'true' : 'false');

    this.createSquadBtn.disabled = squads.length >= MAX_SQUADS;
    this.createSquadBtn.style.display = this.activeTab === 'squads' ? 'inline-flex' : 'none';

    this.summaryEl.textContent = `Squads: ${squads.length}/${MAX_SQUADS} · Wildlife: ${wildlifeCount} · Raiders: ${raiderCount}`;

    this.bodyEl.innerHTML = '';
    if (this.activeTab === 'squads') {
      this.renderSquads(squads, snap);
    } else {
      this.renderCombatLog(snap?.combatLog ?? []);
    }
  }

  private renderSquads(squads: SquadSummary[], snap: UiSnapshot | null): void {
    if (squads.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'docs-card';
      empty.textContent =
        'No active squads yet. Tap + Create Squad to form up to 4 Cragkin defense squads.';
      this.bodyEl.appendChild(empty);
      return;
    }

    const settlers = snap?.settlers ?? [];
    const surfaceZ = snap?.surfaceZ ?? 3;

    for (const squad of squads) {
      const card = document.createElement('div');
      card.className = 'docs-card squad-card';
      card.setAttribute('data-testid', `squad-card-${squad.id}`);

      const head = document.createElement('div');
      head.className = 'labor-header';

      const nameEl = document.createElement('strong');
      nameEl.textContent = `${squad.name} (${squad.memberIds.length}/${MAX_SQUAD_SIZE})`;

      const statusEl = document.createElement('span');
      statusEl.className = 'labor-summary';
      if (squad.orderTarget) {
        const dz = squad.orderTarget.z - surfaceZ;
        const zStr = dz > 0 ? `Z+${dz}` : `Z${dz}`;
        statusEl.textContent = `Target: (${squad.orderTarget.x}, ${squad.orderTarget.y}, ${zStr})`;
      } else {
        statusEl.textContent = SCHEDULE_LABELS[squad.schedule];
      }
      head.append(nameEl, statusEl);

      const controlsGrid = document.createElement('div');
      controlsGrid.className = 'squad-controls-grid';

      // Schedule select
      const schedLabel = document.createElement('label');
      schedLabel.className = 'worldgen-field';
      schedLabel.textContent = 'Schedule';
      const schedSelect = document.createElement('select');
      schedSelect.className = 'stockpile-select';
      schedSelect.setAttribute('data-testid', `squad-schedule-${squad.id}`);
      for (const sched of Object.keys(SCHEDULE_LABELS) as SquadSchedule[]) {
        const opt = document.createElement('option');
        opt.value = sched;
        opt.textContent = SCHEDULE_LABELS[sched];
        if (sched === squad.schedule) opt.selected = true;
        schedSelect.appendChild(opt);
      }
      schedSelect.addEventListener('change', () => {
        this.callbacks.onSetSchedule(squad.id, schedSelect.value as SquadSchedule);
      });
      schedLabel.appendChild(schedSelect);

      // Uniform select
      const uniLabel = document.createElement('label');
      uniLabel.className = 'worldgen-field';
      uniLabel.textContent = 'Uniform';
      const uniSelect = document.createElement('select');
      uniSelect.className = 'stockpile-select';
      uniSelect.setAttribute('data-testid', `squad-uniform-${squad.id}`);
      for (const uni of Object.keys(UNIFORM_LABELS) as UniformPresetId[]) {
        const opt = document.createElement('option');
        opt.value = uni;
        opt.textContent = UNIFORM_LABELS[uni];
        if (uni === squad.uniform) opt.selected = true;
        uniSelect.appendChild(opt);
      }
      uniSelect.addEventListener('change', () => {
        this.callbacks.onSetUniform(
          squad.id,
          uniSelect.value as UniformPresetId,
          squad.metalPref
        );
      });
      uniLabel.appendChild(uniSelect);

      // Metal tier select
      const metalLabel = document.createElement('label');
      metalLabel.className = 'worldgen-field';
      metalLabel.textContent = 'Metal Tier';
      const metalSelect = document.createElement('select');
      metalSelect.className = 'stockpile-select';
      metalSelect.setAttribute('data-testid', `squad-metal-${squad.id}`);
      for (const metal of Object.keys(METAL_LABELS) as MetalTierPreference[]) {
        const opt = document.createElement('option');
        opt.value = metal;
        opt.textContent = METAL_LABELS[metal];
        if (metal === squad.metalPref) opt.selected = true;
        metalSelect.appendChild(opt);
      }
      metalSelect.addEventListener('change', () => {
        this.callbacks.onSetUniform(
          squad.id,
          squad.uniform,
          metalSelect.value as MetalTierPreference
        );
      });
      metalLabel.appendChild(metalSelect);

      controlsGrid.append(schedLabel, uniLabel, metalLabel);

      // Map orders row
      const ordersRow = document.createElement('div');
      ordersRow.className = 'save-slot-actions';

      const stationBtn = document.createElement('button');
      stationBtn.type = 'button';
      stationBtn.textContent = '📍 Station';
      stationBtn.setAttribute('data-testid', `squad-station-${squad.id}`);
      stationBtn.addEventListener('click', () => {
        this.hide();
        this.callbacks.onRequestMapOrder(squad.id, 'station');
      });

      const patrolBtn = document.createElement('button');
      patrolBtn.type = 'button';
      patrolBtn.textContent = '🔁 Patrol';
      patrolBtn.setAttribute('data-testid', `squad-patrol-${squad.id}`);
      patrolBtn.addEventListener('click', () => {
        this.hide();
        this.callbacks.onRequestMapOrder(squad.id, 'patrol');
      });

      const attackBtn = document.createElement('button');
      attackBtn.type = 'button';
      attackBtn.className = 'btn-danger';
      attackBtn.textContent = '⚔ Attack';
      attackBtn.setAttribute('data-testid', `squad-attack-${squad.id}`);
      attackBtn.addEventListener('click', () => {
        this.hide();
        this.callbacks.onRequestMapOrder(squad.id, 'attack');
      });

      const standDownBtn = document.createElement('button');
      standDownBtn.type = 'button';
      standDownBtn.textContent = '⏹ Stand Down';
      standDownBtn.setAttribute('data-testid', `squad-stand-down-${squad.id}`);
      standDownBtn.addEventListener('click', () => {
        this.callbacks.onStandDown(squad.id);
      });

      ordersRow.append(stationBtn, patrolBtn, attackBtn, standDownBtn);

      // Settler assignment roster
      const rosterTitle = document.createElement('div');
      rosterTitle.className = 'labor-summary';
      rosterTitle.textContent = 'Assign / Remove Cragkin Settlers:';

      const roster = document.createElement('div');
      roster.className = 'squad-roster';

      if (settlers.length === 0) {
        const noSettlers = document.createElement('span');
        noSettlers.className = 'labor-summary';
        noSettlers.textContent = 'Waiting for settler roster...';
        roster.appendChild(noSettlers);
      } else {
        for (const s of settlers) {
          const isMember = squad.memberIds.includes(s.unitId);
          const chip = document.createElement('button');
          chip.type = 'button';
          chip.className = isMember ? 'subtool-pill active' : 'subtool-pill';
          chip.textContent = isMember ? `✓ ${s.name}` : `+ ${s.name}`;
          chip.setAttribute('aria-pressed', isMember ? 'true' : 'false');
          chip.addEventListener('click', () => {
            if (isMember) {
              this.callbacks.onRemoveMember(squad.id, s.unitId);
            } else {
              this.callbacks.onAssignMember(squad.id, s.unitId);
            }
          });
          roster.appendChild(chip);
        }
      }

      card.append(head, controlsGrid, ordersRow, rosterTitle, roster);
      this.bodyEl.appendChild(card);
    }
  }

  private renderCombatLog(entries: CombatLogEntry[]): void {
    if (entries.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'docs-card';
      empty.textContent =
        'No combat engagements recorded yet. Wildlife skirmishes and Ashfang Horde raids will appear here.';
      this.bodyEl.appendChild(empty);
      return;
    }

    const list = document.createElement('div');
    list.className = 'combat-log-list';
    const sorted = [...entries].sort((a, b) => b.tick - a.tick);

    for (const entry of sorted) {
      const row = document.createElement('div');
      row.className = `docs-card combat-log-entry combat-result-${entry.defenseResult}`;

      const top = document.createElement('div');
      top.className = 'combat-log-head';
      const actors = document.createElement('strong');
      actors.textContent = `${entry.attacker} → ${entry.defender}`;
      const tickEl = document.createElement('span');
      tickEl.className = 'labor-summary';
      tickEl.textContent = `T${entry.tick} · ${entry.weapon}`;
      top.append(actors, tickEl);

      const detail = document.createElement('div');
      detail.className = 'combat-log-detail';
      const woundPart = entry.woundApplied ? ` · Wound: ${entry.woundApplied}` : '';
      detail.textContent = `${entry.hitZone} [${entry.defenseResult.toUpperCase()}]${woundPart} — ${entry.summary}`;

      row.append(top, detail);
      list.appendChild(row);
    }

    this.bodyEl.appendChild(list);
  }
}
