import {
  BUILDING_META,
  FURNITURE_KINDS,
  FURNITURE_META,
  TRAP_KINDS,
  TRAP_META,
  WORKSHOP_KINDS,
  WORKSHOP_META,
  ZONE_KINDS,
  ZONE_LABELS,
} from '../shared/constants';
import type { DesignationPriority, ToolMode } from '../shared/types';

export interface SubToolDef {
  id: string;
  label: string;
}

const BUILD_SUBTOOLS: SubToolDef[] = [
  { id: 'wall', label: 'Wall' },
  { id: 'floor', label: 'Floor' },
  { id: 'door', label: 'Door' },
  ...WORKSHOP_KINDS.map((k) => ({ id: k, label: WORKSHOP_META[k].label })),
  { id: 'trade_post', label: BUILDING_META.trade_post.label },
  ...FURNITURE_KINDS.map((k) => ({ id: k, label: FURNITURE_META[k].label })),
  ...TRAP_KINDS.map((k) => ({ id: k, label: TRAP_META[k].label })),
];

const ZONE_SUBTOOLS: SubToolDef[] = [
  ...ZONE_KINDS.map((k) => ({ id: k, label: ZONE_LABELS[k] })),
  { id: 'manage_zones', label: '⚙ Manage' },
];

const SUBTOOLS_BY_MODE: Record<Exclude<ToolMode, 'look'>, SubToolDef[]> = {
  dig: [
    { id: 'mine', label: 'Mine' },
    { id: 'channel', label: 'Channel' },
    { id: 'ramp', label: 'Ramp' },
    { id: 'stair_up', label: 'Stair ▲' },
    { id: 'stair_down', label: 'Stair ▼' },
    { id: 'stair_up_down', label: 'Stair ↕' },
    { id: 'chop', label: 'Chop' },
    { id: 'gather', label: 'Gather' },
    { id: 'smooth', label: 'Smooth' },
    { id: 'engrave', label: 'Engrave' },
    { id: 'carve_slit', label: 'Slit' },
    { id: 'forbid', label: 'Forbid' },
    { id: 'cancel', label: 'Cancel' },
  ],
  build: BUILD_SUBTOOLS,
  zone: ZONE_SUBTOOLS,
  stockpile: [
    { id: 'food', label: 'Food' },
    { id: 'wood', label: 'Wood' },
    { id: 'stone', label: 'Stone' },
    { id: 'ore', label: 'Ore' },
    { id: 'goods', label: 'Goods' },
    { id: 'refuse', label: 'Refuse' },
    { id: 'custom', label: 'Custom' },
    { id: 'delete', label: 'Delete' },
  ],
  orders: [
    { id: 'workshops', label: 'Workshops' },
    { id: 'standing', label: 'Standing' },
    { id: 'kitchen', label: 'Kitchen' },
    { id: 'labors', label: 'Labors' },
    { id: 'society', label: 'Society' },
  ],
  military: [
    { id: 'squads', label: 'Squads' },
    { id: 'station', label: 'Station' },
    { id: 'patrol', label: 'Patrol' },
    { id: 'recall', label: 'Recall' },
    { id: 'combat_log', label: 'Combat Log' },
  ],
};

export class SubToolFlyout {
  readonly el = document.createElement('div');
  private currentMode: ToolMode = 'look';
  private open = false;
  private digPriority: DesignationPriority = 4;
  private selectedByMode = new Map<ToolMode, string>();
  private onSelectSubTool: (mode: ToolMode, subTool: string) => void;

  constructor(onSelectSubTool: (mode: ToolMode, subTool: string) => void) {
    this.onSelectSubTool = onSelectSubTool;
    this.el.className = 'subtool-flyout';
    this.el.setAttribute('data-testid', 'subtool-flyout');
    this.el.setAttribute('role', 'toolbar');
    this.el.setAttribute('aria-label', 'Sub-Tools');

    for (const [mode, list] of Object.entries(SUBTOOLS_BY_MODE)) {
      this.selectedByMode.set(mode as ToolMode, list[0].id);
    }
  }

  getSubTool(mode: ToolMode): string | undefined {
    return this.selectedByMode.get(mode);
  }

  getDigPriority(): DesignationPriority {
    return this.digPriority;
  }

  isOpen(): boolean {
    return this.open;
  }

  setMode(mode: ToolMode, toggleIfSame = false): void {
    if (mode === 'look') {
      this.currentMode = 'look';
      this.hide();
      return;
    }

    if (toggleIfSame && mode === this.currentMode) {
      if (this.open) {
        this.hide();
      } else {
        this.showForMode(mode);
      }
      return;
    }

    this.currentMode = mode;
    this.showForMode(mode);
  }

  hide(): void {
    this.open = false;
    this.el.classList.remove('open');
  }

  private showForMode(mode: Exclude<ToolMode, 'look'>): void {
    const items = SUBTOOLS_BY_MODE[mode];
    const activeId = this.selectedByMode.get(mode) ?? items[0].id;
    this.el.innerHTML = '';

    if (mode === 'dig') {
      const prioBtn = document.createElement('button');
      prioBtn.className = 'subtool-pill dig-priority-pill';
      prioBtn.textContent = `P${this.digPriority}`;
      prioBtn.setAttribute('data-testid', 'dig-priority-btn');
      prioBtn.setAttribute('aria-label', `Dig Priority ${this.digPriority}`);
      prioBtn.addEventListener('click', () => {
        this.digPriority = ((this.digPriority % 7) + 1) as DesignationPriority;
        prioBtn.textContent = `P${this.digPriority}`;
        prioBtn.setAttribute('aria-label', `Dig Priority ${this.digPriority}`);
      });
      this.el.appendChild(prioBtn);
    }

    for (const item of items) {
      const btn = document.createElement('button');
      btn.className = 'subtool-pill';
      if (item.id === activeId) btn.classList.add('active');
      btn.textContent = item.label;
      btn.setAttribute('data-testid', `subtool-${item.id}`);
      btn.setAttribute('aria-pressed', item.id === activeId ? 'true' : 'false');
      btn.addEventListener('click', () => {
        this.selectedByMode.set(mode, item.id);
        this.showForMode(mode);
        this.onSelectSubTool(mode, item.id);
      });
      this.el.appendChild(btn);
    }

    this.open = true;
    this.el.classList.add('open');
  }
}
