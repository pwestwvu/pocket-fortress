import {
  ITEM_QUALITY_NAMES,
  type ItemQualityValue,
  STOCKPILE_ALL_MASK,
  STOCKPILE_CATEGORY_NAMES,
  StockpileCategory,
  type StockpileCategoryValue,
} from '../shared/constants';
import type { StockpileZoneSummary, UiSnapshot } from '../shared/types';

export interface StockpileFilterPayload {
  zoneId: number;
  preset?: string;
  categoriesMask: number;
  minQuality: number;
  maxCasks: number;
  maxCrates: number;
  allowAnywhere: boolean;
  giveWorkshopIds: number[];
  takeFromIds: number[];
}

export interface StockpileModalCallbacks {
  onApplyFilter: (payload: StockpileFilterPayload) => void;
  onDeleteZone: (zoneId: number) => void;
}

const PRESETS: Array<{ id: string; label: string; mask: number }> = [
  { id: 'food', label: 'Food', mask: 1 << StockpileCategory.FOOD },
  { id: 'wood', label: 'Wood', mask: 1 << StockpileCategory.WOOD },
  { id: 'stone', label: 'Stone', mask: 1 << StockpileCategory.STONE },
  {
    id: 'ore',
    label: 'Ore',
    mask: (1 << StockpileCategory.BARS_BLOCKS) | (1 << StockpileCategory.GEMS),
  },
  {
    id: 'goods',
    label: 'Goods',
    mask:
      (1 << StockpileCategory.FINISHED_GOODS) |
      (1 << StockpileCategory.FURNITURE) |
      (1 << StockpileCategory.WEAPONS) |
      (1 << StockpileCategory.ARMOR) |
      (1 << StockpileCategory.AMMO) |
      (1 << StockpileCategory.LEATHER) |
      (1 << StockpileCategory.CLOTH_THREAD),
  },
  { id: 'refuse', label: 'Refuse', mask: 1 << StockpileCategory.REFUSE_CORPSES },
];

const ALL_CATEGORIES = Object.values(StockpileCategory) as StockpileCategoryValue[];

type StockpileEditField =
  | 'categoriesMask'
  | 'maxCasks'
  | 'maxCrates'
  | 'allowAnywhere'
  | 'minQuality'
  | 'giveWorkshopIds'
  | 'takeFromIds';

interface StockpileDomRefs {
  presetButtons: Array<{ mask: number; btn: HTMLButtonElement }>;
  catButtons: Map<StockpileCategoryValue, HTMLButtonElement>;
  casksLabel: HTMLSpanElement;
  cratesLabel: HTMLSpanElement;
  anywhereBtn: HTMLButtonElement;
  qualitySelect: HTMLSelectElement;
  giveInput: HTMLInputElement;
  takeSelect: HTMLSelectElement;
  takeOptionsKey: string;
}

const PENDING_EDIT_MS = 800;

export class StockpileModal {
  readonly el = document.createElement('section');
  private callbacks: StockpileModalCallbacks;
  private titleEl = document.createElement('strong');
  private closeBtn = document.createElement('button');
  private bodyEl = document.createElement('div');

  private open = false;
  private currentZoneId: number | null = null;
  private zone: StockpileZoneSummary | null = null;
  private allStockpiles: StockpileZoneSummary[] = [];

  private builtZoneId: number | null = null;
  private refs: StockpileDomRefs | null = null;
  private pendingEdits = new Map<StockpileEditField, number>();

  constructor(callbacks: StockpileModalCallbacks) {
    this.callbacks = callbacks;
    this.el.className = 'stockpile-modal';
    this.el.setAttribute('data-testid', 'stockpile-modal');
    this.el.setAttribute('role', 'dialog');
    this.el.setAttribute('aria-label', 'Stockpile Configuration');

    const header = document.createElement('div');
    header.className = 'stockpile-header';

    this.titleEl.className = 'stockpile-title';
    this.titleEl.textContent = 'Stockpile Filters';

    this.closeBtn.textContent = '✕ Close';
    this.closeBtn.setAttribute('data-testid', 'stockpile-close-btn');
    this.closeBtn.addEventListener('click', () => this.hide());

    header.append(this.titleEl, this.closeBtn);

    this.bodyEl.className = 'stockpile-body';
    this.el.append(header, this.bodyEl);
  }

  show(zoneId: number, snap: UiSnapshot | null): void {
    if (this.currentZoneId !== zoneId) {
      this.zone = null;
      this.builtZoneId = null;
      this.refs = null;
      this.pendingEdits.clear();
    }
    this.currentZoneId = zoneId;
    this.open = true;
    this.el.classList.add('open');
    if (snap) {
      this.update(snap);
    } else {
      this.build();
    }
  }

  hide(): void {
    this.open = false;
    this.currentZoneId = null;
    this.el.classList.remove('open');
  }

  isOpen(): boolean {
    return this.open;
  }

  update(snap: UiSnapshot): void {
    this.allStockpiles = snap.stockpiles ?? [];
    if (this.currentZoneId !== null) {
      const found =
        this.allStockpiles.find((s) => s.id === this.currentZoneId) ??
        (snap.selectedStockpile?.id === this.currentZoneId ? snap.selectedStockpile : null);
      if (found) {
        const now = Date.now();
        if (this.zone && this.zone.id === found.id) {
          const prev = this.zone;
          this.zone = {
            ...found,
            categoriesMask:
              now < (this.pendingEdits.get('categoriesMask') ?? 0)
                ? prev.categoriesMask
                : found.categoriesMask,
            maxCasks:
              now < (this.pendingEdits.get('maxCasks') ?? 0) ? prev.maxCasks : found.maxCasks,
            maxCrates:
              now < (this.pendingEdits.get('maxCrates') ?? 0)
                ? prev.maxCrates
                : found.maxCrates,
            allowAnywhere:
              now < (this.pendingEdits.get('allowAnywhere') ?? 0)
                ? prev.allowAnywhere
                : found.allowAnywhere,
            minQuality:
              now < (this.pendingEdits.get('minQuality') ?? 0)
                ? prev.minQuality
                : found.minQuality,
            giveWorkshopIds:
              now < (this.pendingEdits.get('giveWorkshopIds') ?? 0)
                ? [...prev.giveWorkshopIds]
                : [...found.giveWorkshopIds],
            takeFromIds:
              now < (this.pendingEdits.get('takeFromIds') ?? 0)
                ? [...prev.takeFromIds]
                : [...found.takeFromIds],
          };
        } else {
          this.zone = {
            ...found,
            giveWorkshopIds: [...found.giveWorkshopIds],
            takeFromIds: [...found.takeFromIds],
          };
          this.pendingEdits.clear();
        }
      }
    }
    if (this.open) {
      const targetZoneId = this.zone?.id ?? null;
      if (this.builtZoneId !== targetZoneId || !this.refs || this.bodyEl.childElementCount === 0) {
        this.build();
      } else {
        this.sync();
      }
    }
  }

  private markPending(field: StockpileEditField): void {
    this.pendingEdits.set(field, Date.now() + PENDING_EDIT_MS);
  }

  private emitCurrent(preset?: string): void {
    if (!this.zone) return;
    this.callbacks.onApplyFilter({
      zoneId: this.zone.id,
      preset,
      categoriesMask: this.zone.categoriesMask,
      minQuality: this.zone.minQuality,
      maxCasks: this.zone.maxCasks,
      maxCrates: this.zone.maxCrates,
      allowAnywhere: this.zone.allowAnywhere,
      giveWorkshopIds: this.zone.giveWorkshopIds,
      takeFromIds: this.zone.takeFromIds,
    });
  }

  private build(): void {
    this.bodyEl.innerHTML = '';

    if (!this.zone) {
      this.builtZoneId = null;
      this.refs = null;
      this.titleEl.textContent = 'Stockpile Filters';
      const empty = document.createElement('div');
      empty.className = 'docs-card';
      empty.textContent = 'No stockpile zone selected.';
      this.bodyEl.appendChild(empty);
      return;
    }

    this.builtZoneId = this.zone.id;

    // Quick All / None + Presets
    const quickCard = document.createElement('div');
    quickCard.className = 'docs-card';
    const quickRow = document.createElement('div');
    quickRow.className = 'stockpile-chip-row';

    const allBtn = document.createElement('button');
    allBtn.textContent = 'All';
    allBtn.setAttribute('data-testid', 'stockpile-all-btn');
    allBtn.addEventListener('click', () => {
      if (!this.zone) return;
      this.zone.categoriesMask = STOCKPILE_ALL_MASK;
      this.markPending('categoriesMask');
      this.emitCurrent('all');
      this.sync();
    });

    const noneBtn = document.createElement('button');
    noneBtn.textContent = 'None';
    noneBtn.setAttribute('data-testid', 'stockpile-none-btn');
    noneBtn.addEventListener('click', () => {
      if (!this.zone) return;
      this.zone.categoriesMask = 0;
      this.markPending('categoriesMask');
      this.emitCurrent('none');
      this.sync();
    });

    quickRow.append(allBtn, noneBtn);

    const presetButtons: Array<{ mask: number; btn: HTMLButtonElement }> = [];
    for (const preset of PRESETS) {
      const pBtn = document.createElement('button');
      pBtn.textContent = preset.label;
      pBtn.addEventListener('click', () => {
        if (!this.zone) return;
        this.zone.categoriesMask = preset.mask;
        this.markPending('categoriesMask');
        this.emitCurrent(preset.id);
        this.sync();
      });
      presetButtons.push({ mask: preset.mask, btn: pBtn });
      quickRow.appendChild(pBtn);
    }
    quickCard.appendChild(quickRow);

    // 13 Category Toggles
    const catCard = document.createElement('div');
    catCard.className = 'docs-card';
    const catHeading = document.createElement('h3');
    catHeading.textContent = 'Allowed Categories (13)';
    const catGrid = document.createElement('div');
    catGrid.className = 'stockpile-cat-grid';

    const catButtons = new Map<StockpileCategoryValue, HTMLButtonElement>();
    for (const catId of ALL_CATEGORIES) {
      const btn = document.createElement('button');
      btn.className = 'stockpile-cat-btn';
      btn.setAttribute('data-testid', `stockpile-cat-${catId}`);
      btn.addEventListener('click', () => {
        if (!this.zone) return;
        this.zone.categoriesMask ^= 1 << catId;
        this.markPending('categoriesMask');
        this.emitCurrent();
        this.sync();
      });
      catButtons.set(catId, btn);
      catGrid.appendChild(btn);
    }
    catCard.append(catHeading, catGrid);

    // Containers, Quality & Allow Anywhere
    const rulesCard = document.createElement('div');
    rulesCard.className = 'docs-card stockpile-rules-card';

    const casksRow = document.createElement('div');
    casksRow.className = 'stockpile-stepper-row';
    const casksLabel = document.createElement('span');
    const casksBtns = document.createElement('div');
    casksBtns.className = 'crew-stepper-group';
    const casksDec = document.createElement('button');
    casksDec.textContent = '−';
    casksDec.setAttribute('data-testid', 'stockpile-casks-dec');
    casksDec.addEventListener('click', () => {
      if (!this.zone) return;
      this.zone.maxCasks = Math.max(0, this.zone.maxCasks - 1);
      this.markPending('maxCasks');
      this.emitCurrent();
      this.sync();
    });
    const casksInc = document.createElement('button');
    casksInc.textContent = '+';
    casksInc.setAttribute('data-testid', 'stockpile-casks-inc');
    casksInc.addEventListener('click', () => {
      if (!this.zone) return;
      this.zone.maxCasks = Math.min(50, this.zone.maxCasks + 1);
      this.markPending('maxCasks');
      this.emitCurrent();
      this.sync();
    });
    casksBtns.append(casksDec, casksInc);
    casksRow.append(casksLabel, casksBtns);

    const cratesRow = document.createElement('div');
    cratesRow.className = 'stockpile-stepper-row';
    const cratesLabel = document.createElement('span');
    const cratesBtns = document.createElement('div');
    cratesBtns.className = 'crew-stepper-group';
    const cratesDec = document.createElement('button');
    cratesDec.textContent = '−';
    cratesDec.setAttribute('data-testid', 'stockpile-crates-dec');
    cratesDec.addEventListener('click', () => {
      if (!this.zone) return;
      this.zone.maxCrates = Math.max(0, this.zone.maxCrates - 1);
      this.markPending('maxCrates');
      this.emitCurrent();
      this.sync();
    });
    const cratesInc = document.createElement('button');
    cratesInc.textContent = '+';
    cratesInc.setAttribute('data-testid', 'stockpile-crates-inc');
    cratesInc.addEventListener('click', () => {
      if (!this.zone) return;
      this.zone.maxCrates = Math.min(50, this.zone.maxCrates + 1);
      this.markPending('maxCrates');
      this.emitCurrent();
      this.sync();
    });
    cratesBtns.append(cratesDec, cratesInc);
    cratesRow.append(cratesLabel, cratesBtns);

    const anywhereBtn = document.createElement('button');
    anywhereBtn.setAttribute('data-testid', 'stockpile-anywhere-toggle');
    anywhereBtn.addEventListener('click', () => {
      if (!this.zone) return;
      this.zone.allowAnywhere = !this.zone.allowAnywhere;
      this.markPending('allowAnywhere');
      this.emitCurrent();
      this.sync();
    });

    const qualityField = document.createElement('label');
    qualityField.className = 'worldgen-field';
    qualityField.textContent = 'Minimum Quality';
    const qualitySelect = document.createElement('select');
    qualitySelect.className = 'stockpile-select';
    for (const [valStr, label] of Object.entries(ITEM_QUALITY_NAMES)) {
      const opt = document.createElement('option');
      opt.value = valStr;
      opt.textContent = label;
      qualitySelect.appendChild(opt);
    }
    qualitySelect.addEventListener('change', () => {
      if (!this.zone) return;
      this.zone.minQuality = Number(qualitySelect.value) as ItemQualityValue;
      this.markPending('minQuality');
      this.emitCurrent();
    });
    qualityField.appendChild(qualitySelect);

    rulesCard.append(casksRow, cratesRow, anywhereBtn, qualityField);

    // Give / Take Links
    const linksCard = document.createElement('div');
    linksCard.className = 'docs-card stockpile-links-card';
    const linksTitle = document.createElement('h3');
    linksTitle.textContent = 'Give / Take Links';

    const giveField = document.createElement('label');
    giveField.className = 'worldgen-field';
    giveField.textContent = 'Give to Workshop IDs (comma-separated)';
    const giveInput = document.createElement('input');
    giveInput.type = 'text';
    giveInput.className = 'worldgen-input';
    giveInput.placeholder = 'e.g. 1, 2';
    giveInput.addEventListener('change', () => {
      if (!this.zone) return;
      this.zone.giveWorkshopIds = giveInput.value
        .split(',')
        .map((s) => Number(s.trim()))
        .filter((n) => Number.isInteger(n) && n > 0);
      this.markPending('giveWorkshopIds');
      this.emitCurrent();
    });
    giveField.appendChild(giveInput);

    const takeField = document.createElement('label');
    takeField.className = 'worldgen-field';
    takeField.textContent = 'Take from Stockpile';
    const takeSelect = document.createElement('select');
    takeSelect.className = 'stockpile-select';
    takeSelect.addEventListener('change', () => {
      if (!this.zone) return;
      const id = Number(takeSelect.value);
      this.zone.takeFromIds = Number.isInteger(id) && id > 0 ? [id] : [];
      this.markPending('takeFromIds');
      this.emitCurrent();
    });
    takeField.appendChild(takeSelect);

    linksCard.append(linksTitle, giveField, takeField);

    // Delete Zone
    const deleteBtn = document.createElement('button');
    deleteBtn.className = 'btn-cancel stockpile-delete-btn';
    deleteBtn.setAttribute('data-testid', 'stockpile-delete-btn');
    deleteBtn.textContent = 'Delete Zone';
    deleteBtn.addEventListener('click', () => {
      if (!this.zone) return;
      const zoneId = this.zone.id;
      this.callbacks.onDeleteZone(zoneId);
      this.hide();
    });

    this.refs = {
      presetButtons,
      catButtons,
      casksLabel,
      cratesLabel,
      anywhereBtn,
      qualitySelect,
      giveInput,
      takeSelect,
      takeOptionsKey: '',
    };

    this.bodyEl.append(quickCard, catCard, rulesCard, linksCard, deleteBtn);
    this.sync();
  }

  private sync(): void {
    if (!this.zone || !this.refs) return;
    const z = this.zone;
    const refs = this.refs;

    const titleText = `${z.name} · ${z.usedTiles}/${z.tileCount} tiles (${z.itemCount} items)`;
    if (this.titleEl.textContent !== titleText) {
      this.titleEl.textContent = titleText;
    }

    for (const { mask, btn } of refs.presetButtons) {
      btn.classList.toggle('btn-accent', z.categoriesMask === mask);
    }

    for (const catId of ALL_CATEGORIES) {
      const btn = refs.catButtons.get(catId);
      if (!btn) continue;
      const enabled = (z.categoriesMask & (1 << catId)) !== 0;
      btn.classList.toggle('active', enabled);
      btn.setAttribute('aria-pressed', enabled ? 'true' : 'false');
      const label = `${enabled ? '✓' : '✕'} ${STOCKPILE_CATEGORY_NAMES[catId]}`;
      if (btn.textContent !== label) {
        btn.textContent = label;
      }
    }

    const casksText = `Max Casks: ${z.maxCasks}`;
    if (refs.casksLabel.textContent !== casksText) {
      refs.casksLabel.textContent = casksText;
    }

    const cratesText = `Max Crates: ${z.maxCrates}`;
    if (refs.cratesLabel.textContent !== cratesText) {
      refs.cratesLabel.textContent = cratesText;
    }

    refs.anywhereBtn.className = z.allowAnywhere ? 'btn-accent' : '';
    refs.anywhereBtn.setAttribute('aria-pressed', z.allowAnywhere ? 'true' : 'false');
    const anywhereText = `Allow Anywhere: ${z.allowAnywhere ? 'ON' : 'OFF'}`;
    if (refs.anywhereBtn.textContent !== anywhereText) {
      refs.anywhereBtn.textContent = anywhereText;
    }

    if (document.activeElement !== refs.qualitySelect) {
      refs.qualitySelect.value = String(z.minQuality);
    }

    if (document.activeElement !== refs.giveInput) {
      const giveVal = z.giveWorkshopIds.join(', ');
      if (refs.giveInput.value !== giveVal) {
        refs.giveInput.value = giveVal;
      }
    }

    const others = this.allStockpiles.filter((s) => s.id !== z.id);
    const nextTakeKey = others.map((s) => `${s.id}:${s.name}`).join('|');
    if (document.activeElement !== refs.takeSelect) {
      if (refs.takeOptionsKey !== nextTakeKey || refs.takeSelect.options.length === 0) {
        refs.takeOptionsKey = nextTakeKey;
        refs.takeSelect.innerHTML = '';
        const noneTake = document.createElement('option');
        noneTake.value = '';
        noneTake.textContent = 'None (Any)';
        refs.takeSelect.appendChild(noneTake);

        for (const other of others) {
          const opt = document.createElement('option');
          opt.value = String(other.id);
          opt.textContent = `${other.name} (#${other.id})`;
          refs.takeSelect.appendChild(opt);
        }
      }
      refs.takeSelect.value = z.takeFromIds.length > 0 ? String(z.takeFromIds[0]) : '';
    }
  }
}
