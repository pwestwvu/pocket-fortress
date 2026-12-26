import {
  BIOME_COLORS,
  BIOME_NAMES,
  BiomeId,
  DB32,
  EMBARK_POINTS_BUDGET,
  FACTION_COLORS,
  FACTION_NAMES,
  type FactionIdValue,
  MAX_SKILLS_PER_SETTLER,
  MAX_STARTING_SKILL_RANK,
  SKILL_NAMES,
  STARTING_SETTLER_COUNT,
  SkillId,
  type SkillIdValue,
  WorldCellFlag,
} from '../shared/constants';
import { readWorldCell } from '../shared/protocol';
import type {
  EmbarkCrewPayload,
  EmbarkFilter,
  EmbarkSitePreview,
  SettlerDraft,
  SupplyItem,
  WorldCell,
  WorldChronicle,
} from '../shared/types';

import {
  SKILL_RANK_POINT_COST,
  calculateCrewPointsCost,
  createDefaultSupplies,
} from '../sim/gen/startingCrew';

export type WorldLayerMode = 'biome' | 'elevation' | 'civs' | 'rivers';

export interface WorldGenModalCallbacks {
  onGenerateWorld: (seed: number, size: 'tiny' | 'small', historyYears: 50 | 100) => void;
  onSelectEmbark: (
    wx: number,
    wy: number,
    cursorSize: 2 | 3,
    settlementName: string,
    crew?: EmbarkCrewPayload
  ) => void;
}

const DEFAULT_SETTLER_NAMES = [
  'Bramwell Flintbeard',
  'Keldra Stonehelm',
  'Torin Oakenshield',
  'Mirella Deepdelver',
  'Dain Ironfoot',
  'Vespera Mossbrew',
  'Garrick Emberforge',
];

const CUSTOMIZER_SKILLS: SkillIdValue[] = [
  SkillId.MINING,
  SkillId.WOODCUTTING,
  SkillId.CARPENTRY,
  SkillId.STONECUTTING,
  SkillId.MASONRY,
  SkillId.FARMING,
  SkillId.BREWING,
  SkillId.COOKING,
  SkillId.SMITHING,
  SkillId.AXE_COMBAT,
  SkillId.MEDICINE,
  SkillId.APPRAISAL,
];

const DIR_DX = [0, 1, 1, 1, 0, -1, -1, -1];
const DIR_DY = [-1, -1, 0, 1, 1, 1, 0, -1];

function hexCss(colorNum: number): string {
  return `#${colorNum.toString(16).padStart(6, '0')}`;
}

export class WorldGenModal {
  readonly el = document.createElement('section');
  private callbacks: WorldGenModalCallbacks;

  private mainView = document.createElement('div');
  private crewView = document.createElement('div');

  // Setup controls
  private nameInput = document.createElement('input');
  private seedInput = document.createElement('input');
  private diceBtn = document.createElement('button');
  private size33Btn = document.createElement('button');
  private size17Btn = document.createElement('button');
  private years50Btn = document.createElement('button');
  private years100Btn = document.createElement('button');
  private generateBtn = document.createElement('button');
  private chronicleCard = document.createElement('div');

  // Site picker controls
  private pickerSection = document.createElement('div');
  private canvas = document.createElement('canvas');
  private ctx: CanvasRenderingContext2D | null = null;
  private layerBtns = new Map<WorldLayerMode, HTMLButtonElement>();
  private cursor2Btn = document.createElement('button');
  private cursor3Btn = document.createElement('button');
  private filterToggleBtn = document.createElement('button');
  private filterDrawer = document.createElement('div');
  private filterRiverChk = document.createElement('input');
  private filterShallowChk = document.createElement('input');
  private filterDeepChk = document.createElement('input');
  private filterFluxChk = document.createElement('input');
  private filterTreesSel = document.createElement('select');
  private filterSoilSel = document.createElement('select');
  private filterSavagerySel = document.createElement('select');
  private filterMatchesEl = document.createElement('div');

  private previewCard = document.createElement('div');
  private rejectBanner = document.createElement('div');
  private quickEmbarkBtn = document.createElement('button');
  private customEmbarkBtn = document.createElement('button');

  // Crew customizer controls
  private settlementInput = document.createElement('input');
  private pointsRemainingEl = document.createElement('div');
  private crewWarningsEl = document.createElement('div');
  private crewListEl = document.createElement('div');
  private crewBackBtn = document.createElement('button');
  private embarkConfirmBtn = document.createElement('button');

  // State
  private worldSize: 'tiny' | 'small' = 'small';
  private historyYears: 50 | 100 = 50;
  private gridWidth = 33;
  private gridHeight = 33;
  private cells: WorldCell[] = [];
  private chronicle: WorldChronicle | null = null;
  private layerMode: WorldLayerMode = 'biome';
  private cursorSize: 2 | 3 = 2;
  private cursorX = 15;
  private cursorY = 15;
  private draggingCanvas = false;
  private matchingCoords = new Set<string>();
  private lastPreview: EmbarkSitePreview | null = null;

  private settlers: SettlerDraft[] = [];
  private supplies: SupplyItem[] = [];

  constructor(callbacks: WorldGenModalCallbacks) {
    this.callbacks = callbacks;
    this.el.className = 'worldgen-modal';
    this.el.setAttribute('data-testid', 'worldgen-modal');

    this.initHeader();
    this.initMainView();
    this.initCrewView();

    this.el.append(this.mainView, this.crewView);
    this.resetCrewDrafts();
  }

  private initHeader(): void {
    const header = document.createElement('div');
    header.className = 'worldgen-header';

    const title = document.createElement('div');
    title.className = 'inspect-title';
    title.textContent = 'World Generation & Embark';

    const closeBtn = document.createElement('button');
    closeBtn.textContent = '✕ Close';
    closeBtn.setAttribute('data-testid', 'worldgen-close');
    closeBtn.addEventListener('click', () => this.hide());

    header.append(title, closeBtn);
    this.el.appendChild(header);
  }

  private initMainView(): void {
    this.mainView.className = 'worldgen-main';

    // Setup card
    const setupCard = document.createElement('div');
    setupCard.className = 'docs-card worldgen-setup-card';

    const setupTitle = document.createElement('h3');
    setupTitle.textContent = '1. World Parameters';

    const inputsGrid = document.createElement('div');
    inputsGrid.className = 'worldgen-inputs-grid';

    const nameWrap = document.createElement('label');
    nameWrap.className = 'worldgen-field';
    nameWrap.textContent = 'World Name';
    this.nameInput.type = 'text';
    this.nameInput.value = 'Aethervale';
    this.nameInput.className = 'worldgen-input';
    this.nameInput.setAttribute('data-testid', 'worldgen-name-input');
    nameWrap.appendChild(this.nameInput);

    const seedWrap = document.createElement('label');
    seedWrap.className = 'worldgen-field';
    seedWrap.textContent = 'Seed';
    const seedRow = document.createElement('div');
    seedRow.className = 'worldgen-seed-row';
    this.seedInput.type = 'number';
    this.seedInput.value = '2026';
    this.seedInput.className = 'worldgen-input';
    this.seedInput.setAttribute('data-testid', 'worldgen-seed-input');

    this.diceBtn.textContent = '🎲';
    this.diceBtn.setAttribute('data-testid', 'worldgen-dice');
    this.diceBtn.setAttribute('aria-label', 'Randomize Seed');
    this.diceBtn.addEventListener('click', () => {
      const rand = Math.floor(1000 + Math.random() * 900000);
      this.seedInput.value = String(rand);
    });
    seedRow.append(this.seedInput, this.diceBtn);
    seedWrap.appendChild(seedRow);

    inputsGrid.append(nameWrap, seedWrap);

    const togglesRow = document.createElement('div');
    togglesRow.className = 'worldgen-toggles-row';

    this.size33Btn.textContent = '33×33 Small';
    this.size33Btn.className = 'btn-accent';
    this.size33Btn.setAttribute('data-testid', 'worldgen-size-33');
    this.size33Btn.addEventListener('click', () => this.setSize('small'));

    this.size17Btn.textContent = '17×17 Tiny';
    this.size17Btn.setAttribute('data-testid', 'worldgen-size-17');
    this.size17Btn.addEventListener('click', () => this.setSize('tiny'));

    this.years50Btn.textContent = '50 yr';
    this.years50Btn.className = 'btn-accent';
    this.years50Btn.setAttribute('data-testid', 'worldgen-years-50');
    this.years50Btn.addEventListener('click', () => this.setHistoryYears(50));

    this.years100Btn.textContent = '100 yr';
    this.years100Btn.setAttribute('data-testid', 'worldgen-years-100');
    this.years100Btn.addEventListener('click', () => this.setHistoryYears(100));

    this.generateBtn.textContent = 'Generate World';
    this.generateBtn.className = 'btn-confirm worldgen-gen-btn';
    this.generateBtn.setAttribute('data-testid', 'worldgen-generate');
    this.generateBtn.addEventListener('click', () => this.triggerGenerate());

    togglesRow.append(
      this.size33Btn,
      this.size17Btn,
      this.years50Btn,
      this.years100Btn,
      this.generateBtn
    );

    setupCard.append(setupTitle, inputsGrid, togglesRow);

    // Chronicle Card
    this.chronicleCard.className = 'docs-card worldgen-chronicle';
    this.chronicleCard.setAttribute('data-testid', 'worldgen-chronicle');
    this.chronicleCard.style.display = 'none';

    // Picker section (hidden until WORLD_GENERATED)
    this.pickerSection.className = 'worldgen-picker-section';
    this.pickerSection.style.display = 'none';

    const canvasCol = document.createElement('div');
    canvasCol.className = 'docs-card worldgen-canvas-col';

    const pickerHeader = document.createElement('div');
    pickerHeader.className = 'worldgen-picker-header';
    const pickerTitle = document.createElement('h3');
    pickerTitle.textContent = '2. Embark Site Picker';

    const cursorGroup = document.createElement('div');
    cursorGroup.className = 'worldgen-chip-row';
    this.cursor2Btn.textContent = '2×2';
    this.cursor2Btn.className = 'btn-accent';
    this.cursor2Btn.setAttribute('data-testid', 'cursor-2x2');
    this.cursor2Btn.addEventListener('click', () => this.setCursorSize(2));

    this.cursor3Btn.textContent = '3×3';
    this.cursor3Btn.setAttribute('data-testid', 'cursor-3x3');
    this.cursor3Btn.addEventListener('click', () => this.setCursorSize(3));
    cursorGroup.append(this.cursor2Btn, this.cursor3Btn);
    pickerHeader.append(pickerTitle, cursorGroup);

    const layerRow = document.createElement('div');
    layerRow.className = 'worldgen-chip-row';
    const layers: Array<{ id: WorldLayerMode; label: string; testId: string }> = [
      { id: 'biome', label: 'Biome', testId: 'layer-biome' },
      { id: 'elevation', label: 'Elevation', testId: 'layer-elevation' },
      { id: 'civs', label: 'Civs', testId: 'layer-civs' },
      { id: 'rivers', label: 'Rivers', testId: 'layer-rivers' },
    ];
    for (const l of layers) {
      const btn = document.createElement('button');
      btn.textContent = l.label;
      btn.setAttribute('data-testid', l.testId);
      if (l.id === 'biome') btn.className = 'btn-accent';
      btn.addEventListener('click', () => this.setLayerMode(l.id));
      this.layerBtns.set(l.id, btn);
      layerRow.appendChild(btn);
    }

    this.canvas.width = 264;
    this.canvas.height = 264;
    this.canvas.className = 'world-canvas';
    this.canvas.setAttribute('data-testid', 'world-canvas');
    this.ctx = this.canvas.getContext('2d');
    this.bindCanvasEvents();

    // Site Finder toggle + drawer
    this.filterToggleBtn.textContent = '🔎 Site Finder Filters';
    this.filterToggleBtn.setAttribute('data-testid', 'site-finder-toggle');
    this.filterToggleBtn.addEventListener('click', () => {
      const open = this.filterDrawer.classList.toggle('open');
      this.filterToggleBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    });

    this.initFilterDrawer();

    canvasCol.append(
      pickerHeader,
      layerRow,
      this.canvas,
      this.filterToggleBtn,
      this.filterDrawer
    );

    const previewCol = document.createElement('div');
    previewCol.className = 'worldgen-preview-col';

    this.previewCard.className = 'docs-card worldgen-preview-card';
    this.previewCard.setAttribute('data-testid', 'site-preview-card');

    this.rejectBanner.className = 'worldgen-reject-banner';
    this.rejectBanner.setAttribute('data-testid', 'embark-rejected-banner');
    this.rejectBanner.style.display = 'none';

    const embarkActions = document.createElement('div');
    embarkActions.className = 'worldgen-embark-actions';

    this.quickEmbarkBtn.textContent = 'Quick Embark (7 Cragkin)';
    this.quickEmbarkBtn.className = 'btn-confirm';
    this.quickEmbarkBtn.setAttribute('data-testid', 'embark-quick');
    this.quickEmbarkBtn.addEventListener('click', () => {
      const sName = this.settlementInput.value.trim() || 'Ironhearth';
      this.callbacks.onSelectEmbark(
        this.cursorX,
        this.cursorY,
        this.cursorSize,
        sName
      );
    });

    this.customEmbarkBtn.textContent = 'Customize Crew (1,500 pt)';
    this.customEmbarkBtn.className = 'btn-accent';
    this.customEmbarkBtn.setAttribute('data-testid', 'embark-custom');
    this.customEmbarkBtn.addEventListener('click', () => {
      this.showCrewView();
    });

    embarkActions.append(this.quickEmbarkBtn, this.customEmbarkBtn);
    previewCol.append(this.previewCard, this.rejectBanner, embarkActions);

    this.pickerSection.append(canvasCol, previewCol);
    this.mainView.append(setupCard, this.chronicleCard, this.pickerSection);
  }

  private initFilterDrawer(): void {
    this.filterDrawer.className = 'worldgen-filter-drawer';

    const makeChk = (input: HTMLInputElement, label: string, testId: string): HTMLLabelElement => {
      const wrap = document.createElement('label');
      wrap.className = 'worldgen-filter-chip';
      input.type = 'checkbox';
      input.setAttribute('data-testid', testId);
      input.addEventListener('change', () => this.applySiteFinder());
      wrap.append(input, document.createTextNode(label));
      return wrap;
    };

    const makeSel = (
      sel: HTMLSelectElement,
      label: string,
      opts: string[],
      testId: string
    ): HTMLLabelElement => {
      const wrap = document.createElement('label');
      wrap.className = 'worldgen-filter-select';
      sel.setAttribute('data-testid', testId);
      for (const o of opts) {
        const opt = document.createElement('option');
        opt.value = o.toLowerCase();
        opt.textContent = `${label}: ${o}`;
        sel.appendChild(opt);
      }
      sel.addEventListener('change', () => this.applySiteFinder());
      wrap.appendChild(sel);
      return wrap;
    };

    const chipsGrid = document.createElement('div');
    chipsGrid.className = 'worldgen-filter-grid';
    chipsGrid.append(
      makeChk(this.filterRiverChk, 'River', 'filter-river'),
      makeChk(this.filterShallowChk, 'Shallow Metals', 'filter-shallow-metals'),
      makeChk(this.filterDeepChk, 'Deep Metals', 'filter-deep-metals'),
      makeChk(this.filterFluxChk, 'Flux Stone', 'filter-flux-stone'),
      makeSel(this.filterTreesSel, 'Trees', ['Any', 'Sparse', 'Dense'], 'filter-trees'),
      makeSel(this.filterSoilSel, 'Soil', ['Any', 'Shallow', 'Deep'], 'filter-soil'),
      makeSel(this.filterSavagerySel, 'Wilds', ['Any', 'Calm', 'Moderate', 'Savage'], 'filter-savagery')
    );

    this.filterMatchesEl.className = 'inspect-meta';
    this.filterMatchesEl.setAttribute('data-testid', 'site-finder-matches');
    this.filterMatchesEl.textContent = 'Filter to highlight matching embark sites.';

    this.filterDrawer.append(chipsGrid, this.filterMatchesEl);
  }

  private initCrewView(): void {
    this.crewView.className = 'worldgen-crew-view';
    this.crewView.setAttribute('data-testid', 'crew-customizer');
    this.crewView.style.display = 'none';

    const topCard = document.createElement('div');
    topCard.className = 'docs-card worldgen-crew-header';

    const nameField = document.createElement('label');
    nameField.className = 'worldgen-field';
    nameField.textContent = 'Settlement / Clan Name';
    this.settlementInput.type = 'text';
    this.settlementInput.value = 'Ironhearth';
    this.settlementInput.className = 'worldgen-input';
    this.settlementInput.setAttribute('data-testid', 'settlement-name-input');
    nameField.appendChild(this.settlementInput);

    this.pointsRemainingEl.className = 'worldgen-points-badge';
    this.pointsRemainingEl.setAttribute('data-testid', 'crew-points-remaining');

    topCard.append(nameField, this.pointsRemainingEl);

    this.crewWarningsEl.className = 'worldgen-crew-warnings';
    this.crewListEl.className = 'worldgen-crew-list';

    const footer = document.createElement('div');
    footer.className = 'worldgen-embark-actions';

    this.crewBackBtn.textContent = '← Back';
    this.crewBackBtn.setAttribute('data-testid', 'crew-back');
    this.crewBackBtn.addEventListener('click', () => this.showMainView());

    this.embarkConfirmBtn.textContent = 'Embark';
    this.embarkConfirmBtn.className = 'btn-confirm';
    this.embarkConfirmBtn.setAttribute('data-testid', 'embark-confirm');
    this.embarkConfirmBtn.addEventListener('click', () => {
      const sName = this.settlementInput.value.trim() || 'Ironhearth';
      const crew: EmbarkCrewPayload = {
        clanName: sName,
        settlers: this.settlers,
        supplies: this.supplies,
      };
      this.callbacks.onSelectEmbark(
        this.cursorX,
        this.cursorY,
        this.cursorSize,
        sName,
        crew
      );
    });

    footer.append(this.crewBackBtn, this.embarkConfirmBtn);
    this.crewView.append(topCard, this.crewWarningsEl, this.crewListEl, footer);
  }

  private bindCanvasEvents(): void {
    const pickFromEvent = (ev: PointerEvent) => {
      if (this.cells.length === 0) return;
      const rect = this.canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const rx = (ev.clientX - rect.left) / rect.width;
      const ry = (ev.clientY - rect.top) / rect.height;
      const maxX = Math.max(0, this.gridWidth - this.cursorSize);
      const maxY = Math.max(0, this.gridHeight - this.cursorSize);
      const wx = Math.max(0, Math.min(maxX, Math.floor(rx * this.gridWidth)));
      const wy = Math.max(0, Math.min(maxY, Math.floor(ry * this.gridHeight)));
      if (wx !== this.cursorX || wy !== this.cursorY) {
        this.cursorX = wx;
        this.cursorY = wy;
        this.updatePreview();
        this.renderWorldCanvas();
      }
    };

    this.canvas.addEventListener('pointerdown', (ev) => {
      this.draggingCanvas = true;
      this.canvas.setPointerCapture(ev.pointerId);
      pickFromEvent(ev);
    });
    this.canvas.addEventListener('pointermove', (ev) => {
      if (!this.draggingCanvas) return;
      pickFromEvent(ev);
    });
    const endDrag = () => {
      this.draggingCanvas = false;
    };
    this.canvas.addEventListener('pointerup', endDrag);
    this.canvas.addEventListener('pointercancel', endDrag);
  }

  private setSize(size: 'tiny' | 'small'): void {
    this.worldSize = size;
    this.size33Btn.classList.toggle('btn-accent', size === 'small');
    this.size17Btn.classList.toggle('btn-accent', size === 'tiny');
  }

  private setHistoryYears(years: 50 | 100): void {
    this.historyYears = years;
    this.years50Btn.classList.toggle('btn-accent', years === 50);
    this.years100Btn.classList.toggle('btn-accent', years === 100);
  }

  private setLayerMode(mode: WorldLayerMode): void {
    this.layerMode = mode;
    for (const [id, btn] of this.layerBtns) {
      btn.classList.toggle('btn-accent', id === mode);
    }
    this.renderWorldCanvas();
  }

  private setCursorSize(size: 2 | 3): void {
    this.cursorSize = size;
    this.cursor2Btn.classList.toggle('btn-accent', size === 2);
    this.cursor3Btn.classList.toggle('btn-accent', size === 3);
    this.cursorX = Math.min(this.cursorX, Math.max(0, this.gridWidth - size));
    this.cursorY = Math.min(this.cursorY, Math.max(0, this.gridHeight - size));
    this.applySiteFinder(false);
    this.updatePreview();
    this.renderWorldCanvas();
  }

  private triggerGenerate(): void {
    const parsed = Number.parseInt(this.seedInput.value, 10);
    const seed = Number.isFinite(parsed) ? parsed : 2026;
    this.generateBtn.disabled = true;
    this.generateBtn.textContent = 'Generating…';
    this.callbacks.onGenerateWorld(seed, this.worldSize, this.historyYears);
  }

  setWorldData(
    width: 17 | 33,
    height: 17 | 33,
    gridBuffer: ArrayBuffer,
    chronicle: WorldChronicle
  ): void {
    this.generateBtn.disabled = false;
    this.generateBtn.textContent = 'Generate World';

    this.gridWidth = width;
    this.gridHeight = height;
    this.chronicle = chronicle;

    const view = new DataView(gridBuffer);
    const total = width * height;
    const unpacked: WorldCell[] = new Array(total);
    for (let i = 0; i < total; i++) {
      unpacked[i] = readWorldCell(view, i);
    }
    this.cells = unpacked;

    this.renderChronicle();
    this.chronicleCard.style.display = 'block';
    this.pickerSection.style.display = '';

    // Pick initial valid embark site near center
    this.cursorX = Math.floor((width - this.cursorSize) / 2);
    this.cursorY = Math.floor((height - this.cursorSize) / 2);
    if (!this.evaluateSite(this.cursorX, this.cursorY, this.cursorSize).valid) {
      outer: for (let y = 0; y <= height - this.cursorSize; y++) {
        for (let x = 0; x <= width - this.cursorSize; x++) {
          if (this.evaluateSite(x, y, this.cursorSize).valid) {
            this.cursorX = x;
            this.cursorY = y;
            break outer;
          }
        }
      }
    }

    this.matchingCoords.clear();
    this.updatePreview();
    this.renderWorldCanvas();
  }

  setEmbarkRejected(message: string): void {
    this.rejectBanner.textContent = message;
    this.rejectBanner.style.display = 'block';
    this.quickEmbarkBtn.disabled = true;
  }

  private renderChronicle(): void {
    if (!this.chronicle) return;
    const customName = this.nameInput.value.trim();
    const displayName = customName || this.chronicle.worldName;
    const factionsHtml = this.chronicle.factions
      .map((f) => {
        const color = hexCss(FACTION_COLORS[f.id] ?? DB32.BRIGHT_GOLD);
        return `<span class="chronicle-faction" style="border-color:${color}">${f.name} (${f.siteCount} sites · ${f.population} pop)</span>`;
      })
      .join('');

    const figuresHtml = this.chronicle.figures
      .slice(0, 6)
      .map((fig) => `<li><strong>${fig.name}</strong> (${fig.role}) — ${fig.deed}</li>`)
      .join('');

    const eventsHtml = this.chronicle.events
      .slice(0, 5)
      .map((ev) => `<li>${ev}</li>`)
      .join('');

    this.chronicleCard.innerHTML = `
      <h3>World Chronicle — ${displayName} (${this.chronicle.historyYears} yr · Seed ${this.chronicle.seed})</h3>
      <div class="chronicle-factions">${factionsHtml}</div>
      <div class="chronicle-cols">
        <div>
          <strong>Notable Figures (${this.chronicle.figures.length})</strong>
          <ul class="chronicle-list">${figuresHtml}</ul>
        </div>
        <div>
          <strong>Chronicle Events (${this.chronicle.events.length})</strong>
          <ul class="chronicle-list">${eventsHtml}</ul>
        </div>
      </div>
    `;
  }

  private getCell(wx: number, wy: number): WorldCell | null {
    if (wx < 0 || wy < 0 || wx >= this.gridWidth || wy >= this.gridHeight) return null;
    return this.cells[wy * this.gridWidth + wx] ?? null;
  }

  private evaluateSite(wx: number, wy: number, size: 2 | 3): EmbarkSitePreview {
    const patch: WorldCell[] = [];
    for (let dy = 0; dy < size; dy++) {
      for (let dx = 0; dx < size; dx++) {
        const c = this.getCell(wx + dx, wy + dy);
        if (c) patch.push(c);
      }
    }

    const biomesSet = new Set<string>();
    let minElev = 999;
    let maxElev = 0;
    let sumElev = 0;
    let sumTemp = 0;
    let sumRain = 0;
    let sumDrain = 0;
    let sumSavagery = 0;
    let hasRiver = false;
    let treeCells = 0;
    let shallowMetals = false;
    let deepMetals = false;
    let fluxStone = false;
    let validCells = 0;
    const factionSet = new Set<FactionIdValue>();

    for (const c of patch) {
      biomesSet.add(BIOME_NAMES[c.biomeId] ?? 'Grassland');
      if (c.biomeId !== BiomeId.OCEAN && c.biomeId !== BiomeId.MOUNTAIN_PEAK) {
        validCells++;
      }
      if (c.elevation < minElev) minElev = c.elevation;
      if (c.elevation > maxElev) maxElev = c.elevation;
      sumElev += c.elevation;
      sumTemp += c.temperature;
      sumRain += c.rainfall;
      sumDrain += c.drainage;
      sumSavagery += c.savagery;
      if (c.riverFlow > 0) hasRiver = true;
      if ((c.flags & WorldCellFlag.HAS_TREES) !== 0) treeCells++;
      if ((c.flags & WorldCellFlag.SHALLOW_METALS) !== 0) shallowMetals = true;
      if ((c.flags & WorldCellFlag.DEEP_METALS) !== 0) deepMetals = true;
      if ((c.flags & WorldCellFlag.FLUX_STONE) !== 0) fluxStone = true;
      if (c.ownerFactionId >= 0) factionSet.add(c.ownerFactionId as FactionIdValue);
    }

    const count = Math.max(1, patch.length);
    const elevSpan = maxElev - minElev;
    const valid = validCells > 0;
    const relief: EmbarkSitePreview['relief'] = !valid
      ? 'Impassable'
      : elevSpan < 25
        ? 'Flat'
        : elevSpan < 70
          ? 'Rolling'
          : 'Steep';

    const treeCover: EmbarkSitePreview['treeCover'] =
      treeCells === 0 ? 'None' : treeCells < Math.ceil(count / 2) ? 'Sparse' : 'Dense';

    const avgDrain = sumDrain / count;
    const soilDepth: EmbarkSitePreview['soilDepth'] =
      !valid || avgDrain > 82 ? 'None' : avgDrain > 45 ? 'Shallow' : 'Deep';

    const avgSavagery = sumSavagery / count;
    const savageryLabel: EmbarkSitePreview['savageryLabel'] =
      avgSavagery < 35 ? 'Calm' : avgSavagery < 70 ? 'Moderate' : 'Savage';

    return {
      wx,
      wy,
      cursorSize: size,
      valid,
      rejectReason: valid ? undefined : 'NO_VALID_LAND',
      rejectMessage: valid ? undefined : 'No valid valley or flat land for camp',
      biomes: Array.from(biomesSet),
      relief,
      hasRiver,
      treeCover,
      soilDepth,
      shallowMetals,
      deepMetals,
      fluxStone,
      savageryLabel,
      avgElevation: Math.round(sumElev / count),
      avgTemperature: Math.round(sumTemp / count),
      avgRainfall: Math.round(sumRain / count),
      reachableFactions: Array.from(factionSet),
    };
  }

  private updatePreview(): void {
    if (this.cells.length === 0) return;
    const prev = this.evaluateSite(this.cursorX, this.cursorY, this.cursorSize);
    this.lastPreview = prev;

    const factionsText =
      prev.reachableFactions.length > 0
        ? prev.reachableFactions.map((id) => FACTION_NAMES[id] ?? 'Unknown').join(', ')
        : 'Wilderness (Caravans still visit)';

    this.previewCard.innerHTML = `
      <h3>Site (${prev.wx}, ${prev.wy}) · ${prev.cursorSize}×${prev.cursorSize}</h3>
      <div><strong>Biomes:</strong> ${prev.biomes.join(', ')}</div>
      <div><strong>Relief:</strong> ${prev.relief} · <strong>River:</strong> ${prev.hasRiver ? 'Yes' : 'No'}</div>
      <div><strong>Trees:</strong> ${prev.treeCover} · <strong>Soil:</strong> ${prev.soilDepth}</div>
      <div><strong>Metals:</strong> ${prev.shallowMetals ? 'Shallow' : '—'} / ${prev.deepMetals ? 'Deep' : '—'} · <strong>Flux:</strong> ${prev.fluxStone ? 'Yes' : 'No'}</div>
      <div><strong>Savagery:</strong> ${prev.savageryLabel} · <strong>Neighbors:</strong> ${factionsText}</div>
    `;

    if (!prev.valid) {
      this.rejectBanner.textContent =
        prev.rejectMessage ?? 'No valid valley or flat land for camp';
      this.rejectBanner.style.display = 'block';
      this.quickEmbarkBtn.disabled = true;
    } else {
      this.rejectBanner.style.display = 'none';
      this.quickEmbarkBtn.disabled = false;
    }
  }

  private applySiteFinder(jumpToFirst = true): void {
    if (this.cells.length === 0) return;
    const filter: EmbarkFilter = {
      river: this.filterRiverChk.checked,
      shallowMetals: this.filterShallowChk.checked,
      deepMetals: this.filterDeepChk.checked,
      fluxStone: this.filterFluxChk.checked,
      trees: (this.filterTreesSel.value as EmbarkFilter['trees']) || 'any',
      soil: (this.filterSoilSel.value as EmbarkFilter['soil']) || 'any',
      savagery: (this.filterSavagerySel.value as EmbarkFilter['savagery']) || 'any',
    };

    const anyFilter =
      Boolean(filter.river) ||
      Boolean(filter.shallowMetals) ||
      Boolean(filter.deepMetals) ||
      Boolean(filter.fluxStone) ||
      filter.trees !== 'any' ||
      filter.soil !== 'any' ||
      filter.savagery !== 'any';

    this.matchingCoords.clear();
    if (!anyFilter) {
      this.filterMatchesEl.textContent = 'Filter to highlight matching embark sites.';
      this.renderWorldCanvas();
      return;
    }

    let firstMatch: { x: number; y: number } | null = null;
    for (let y = 0; y <= this.gridHeight - this.cursorSize; y++) {
      for (let x = 0; x <= this.gridWidth - this.cursorSize; x++) {
        const p = this.evaluateSite(x, y, this.cursorSize);
        if (!p.valid) continue;
        if (filter.river && !p.hasRiver) continue;
        if (filter.shallowMetals && !p.shallowMetals) continue;
        if (filter.deepMetals && !p.deepMetals) continue;
        if (filter.fluxStone && !p.fluxStone) continue;
        if (filter.trees === 'sparse' && p.treeCover !== 'Sparse') continue;
        if (filter.trees === 'dense' && p.treeCover !== 'Dense') continue;
        if (filter.soil === 'shallow' && p.soilDepth !== 'Shallow') continue;
        if (filter.soil === 'deep' && p.soilDepth !== 'Deep') continue;
        if (filter.savagery !== 'any' && p.savageryLabel.toLowerCase() !== filter.savagery) {
          continue;
        }
        this.matchingCoords.add(`${x},${y}`);
        if (!firstMatch) firstMatch = { x, y };
      }
    }

    this.filterMatchesEl.textContent = `${this.matchingCoords.size} matching site(s) found.`;
    if (jumpToFirst && firstMatch) {
      this.cursorX = firstMatch.x;
      this.cursorY = firstMatch.y;
      this.updatePreview();
    }
    this.renderWorldCanvas();
  }

  private renderWorldCanvas(): void {
    const ctx = this.ctx;
    if (!ctx || this.cells.length === 0) return;

    const w = this.canvas.width;
    const h = this.canvas.height;
    const cellW = w / this.gridWidth;
    const cellH = h / this.gridHeight;

    ctx.fillStyle = hexCss(DB32.VOID_BLACK);
    ctx.fillRect(0, 0, w, h);

    for (let y = 0; y < this.gridHeight; y++) {
      for (let x = 0; x < this.gridWidth; x++) {
        const c = this.cells[y * this.gridWidth + x];
        if (!c) continue;

        let color = hexCss(BIOME_COLORS[c.biomeId] ?? DB32.EMERALD_GREEN);
        if (this.layerMode === 'elevation') {
          if (c.elevation < 100) color = hexCss(DB32.DEEP_COBALT);
          else if (c.elevation < 160) color = hexCss(DB32.FOREST_GREEN);
          else if (c.elevation < 220) color = hexCss(DB32.OLIVE_DIRT);
          else if (c.elevation < 280) color = hexCss(DB32.SLATE_GREY);
          else if (c.elevation < 340) color = hexCss(DB32.ASH_GREY);
          else color = hexCss(DB32.MIST_WHITE_BLUE);
        }

        ctx.fillStyle = color;
        ctx.fillRect(x * cellW, y * cellH, Math.ceil(cellW), Math.ceil(cellH));

        if (this.layerMode === 'civs' && c.ownerFactionId >= 0) {
          ctx.fillStyle = hexCss(FACTION_COLORS[c.ownerFactionId] ?? DB32.BRIGHT_GOLD);
          ctx.globalAlpha = 0.55;
          ctx.fillRect(x * cellW, y * cellH, Math.ceil(cellW), Math.ceil(cellH));
          ctx.globalAlpha = 1;
        }

        if (this.layerMode === 'rivers' && c.riverFlow > 0) {
          ctx.strokeStyle = hexCss(c.riverFlow === 2 ? DB32.ICE_CYAN : DB32.SKY_CYAN_BLUE);
          ctx.lineWidth = c.riverFlow === 2 ? Math.max(2, cellW * 0.45) : Math.max(1, cellW * 0.25);
          const cx = (x + 0.5) * cellW;
          const cy = (y + 0.5) * cellH;
          const dx = c.riverOutDir >= 0 && c.riverOutDir < 8 ? DIR_DX[c.riverOutDir] : 0;
          const dy = c.riverOutDir >= 0 && c.riverOutDir < 8 ? DIR_DY[c.riverOutDir] : 0;
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          ctx.lineTo(cx + dx * cellW * 0.6, cy + dy * cellH * 0.6);
          ctx.stroke();
        }

        if (c.siteId > 0 || (c.flags & WorldCellFlag.HAS_SITE) !== 0) {
          ctx.fillStyle = hexCss(DB32.PURE_WHITE);
          ctx.fillRect(
            x * cellW + cellW * 0.25,
            y * cellH + cellH * 0.25,
            Math.max(2, cellW * 0.5),
            Math.max(2, cellH * 0.5)
          );
        }

        if (this.matchingCoords.has(`${x},${y}`)) {
          ctx.fillStyle = hexCss(DB32.BRIGHT_GOLD);
          ctx.fillRect(x * cellW + 1, y * cellH + 1, Math.max(3, cellW * 0.4), Math.max(3, cellH * 0.4));
        }
      }
    }

    // Embark cursor
    const isValid = this.lastPreview?.valid ?? true;
    ctx.strokeStyle = hexCss(isValid ? DB32.BRIGHT_GOLD : DB32.CORAL_RED);
    ctx.lineWidth = 2.5;
    ctx.strokeRect(
      this.cursorX * cellW + 1,
      this.cursorY * cellH + 1,
      this.cursorSize * cellW - 2,
      this.cursorSize * cellH - 2
    );
  }

  private resetCrewDrafts(): void {
    this.settlers = DEFAULT_SETTLER_NAMES.slice(0, STARTING_SETTLER_COUNT).map((name) => ({
      name,
      skills: {},
    }));
    this.supplies = createDefaultSupplies();
    this.renderCrewList();
  }

  private computeRemainingPoints(): number {
    const used = calculateCrewPointsCost({
      clanName: this.getSettlementName(),
      settlers: this.settlers,
      supplies: this.supplies,
    });
    return EMBARK_POINTS_BUDGET - used;
  }

  private countSettlerPicks(settler: SettlerDraft): number {
    let total = 0;
    for (const rank of Object.values(settler.skills)) {
      if (rank) total += rank;
    }
    return total;
  }

  private renderCrewList(): void {
    const remaining = this.computeRemainingPoints();
    this.pointsRemainingEl.textContent = `${remaining.toLocaleString()} pts`;
    this.pointsRemainingEl.classList.toggle('warn', remaining < 0);

    const picksQty = this.supplies.find((s) => s.id === 'mining_pick')?.quantity ?? 0;
    const drinkQty = this.supplies.find((s) => s.id === 'brewed_drink')?.quantity ?? 0;
    const warnings: string[] = [];
    if (picksQty <= 0) warnings.push('Warning: 0 Mining Picks selected.');
    if (drinkQty <= 0) warnings.push('Warning: 0 Brewed Drinks selected.');
    if (remaining < 0) warnings.push('Point budget exceeded (must be >= 0).');

    this.crewWarningsEl.textContent = warnings.join(' ');
    this.crewWarningsEl.style.display = warnings.length > 0 ? 'block' : 'none';
    this.embarkConfirmBtn.disabled = remaining < 0 || this.settlers.length === 0;

    this.crewListEl.innerHTML = '';

    // Supplies card
    const supCard = document.createElement('div');
    supCard.className = 'docs-card crew-supplies-card';
    const supTitle = document.createElement('h3');
    supTitle.textContent = 'Expedition Supplies';
    supCard.appendChild(supTitle);

    for (const item of this.supplies) {
      const row = document.createElement('div');
      row.className = 'crew-skill-row';
      const lbl = document.createElement('span');
      lbl.textContent = `${item.label}: ${item.quantity}`;
      const btns = document.createElement('div');
      btns.className = 'crew-stepper-group';

      const minus = document.createElement('button');
      minus.textContent = '-';
      minus.disabled = item.quantity <= 0;
      minus.setAttribute('data-testid', `supply-minus-${item.id}`);
      minus.addEventListener('click', () => {
        if (item.quantity > 0) {
          item.quantity -= 1;
          this.renderCrewList();
        }
      });

      const plus = document.createElement('button');
      plus.textContent = '+';
      plus.disabled = remaining < item.unitCost;
      plus.setAttribute('data-testid', `supply-plus-${item.id}`);
      plus.addEventListener('click', () => {
        if (remaining >= item.unitCost) {
          item.quantity += 1;
          this.renderCrewList();
        }
      });

      btns.append(minus, plus);
      row.append(lbl, btns);
      supCard.appendChild(row);
    }
    this.crewListEl.appendChild(supCard);

    // 7 Settler cards
    this.settlers.forEach((settler, sIdx) => {
      const card = document.createElement('div');
      card.className = 'docs-card crew-settler-card';
      card.setAttribute('data-testid', `settler-card-${sIdx}`);

      const picks = this.countSettlerPicks(settler);
      const head = document.createElement('div');
      head.className = 'crew-settler-head';
      head.innerHTML = `<strong>${settler.name}</strong><span>${picks} / ${MAX_SKILLS_PER_SETTLER} picks</span>`;
      card.appendChild(head);

      const skillsGrid = document.createElement('div');
      skillsGrid.className = 'crew-skills-grid';

      for (const skillId of CUSTOMIZER_SKILLS) {
        const rank = settler.skills[skillId] ?? 0;
        const row = document.createElement('div');
        row.className = 'crew-skill-row';

        const lbl = document.createElement('span');
        lbl.textContent = `${SKILL_NAMES[skillId]} (${rank})`;

        const btns = document.createElement('div');
        btns.className = 'crew-stepper-group';

        const minus = document.createElement('button');
        minus.textContent = '-';
        minus.disabled = rank <= 0;
        minus.setAttribute('data-testid', `skill-minus-${sIdx}-${skillId}`);
        minus.addEventListener('click', () => {
          if (rank > 0) {
            settler.skills[skillId] = rank - 1;
            this.renderCrewList();
          }
        });

        const plus = document.createElement('button');
        plus.textContent = '+';
        plus.disabled =
          rank >= MAX_STARTING_SKILL_RANK ||
          picks >= MAX_SKILLS_PER_SETTLER ||
          remaining < SKILL_RANK_POINT_COST;
        plus.setAttribute('data-testid', `skill-plus-${sIdx}-${skillId}`);
        plus.addEventListener('click', () => {
          if (
            rank < MAX_STARTING_SKILL_RANK &&
            picks < MAX_SKILLS_PER_SETTLER &&
            remaining >= SKILL_RANK_POINT_COST
          ) {
            settler.skills[skillId] = rank + 1;
            this.renderCrewList();
          }
        });

        btns.append(minus, plus);
        row.append(lbl, btns);
        skillsGrid.appendChild(row);
      }

      card.appendChild(skillsGrid);
      this.crewListEl.appendChild(card);
    });
  }

  private showMainView(): void {
    this.crewView.style.display = 'none';
    this.mainView.style.display = '';
  }

  private showCrewView(): void {
    this.mainView.style.display = 'none';
    this.crewView.style.display = '';
    this.renderCrewList();
  }

  getSettlementName(): string {
    return this.settlementInput.value.trim() || 'Ironhearth';
  }

  isOpen(): boolean {
    return this.el.classList.contains('open');
  }

  show(): void {
    this.showMainView();
    this.el.classList.add('open');
  }

  hide(): void {
    this.el.classList.remove('open');
  }
}
