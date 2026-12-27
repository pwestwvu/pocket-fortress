import type { ToolMode } from '../shared/types';

const MODES: Array<{ id: ToolMode; label: string; hint: string }> = [
  { id: 'look', label: 'Look', hint: 'Drag to pan · Pinch to zoom · Tap to inspect · Hold for menu' },
  { id: 'dig', label: 'Dig', hint: 'Drag a box on tiles to mark mining, stairs, chopping, or gathering' },
  { id: 'build', label: 'Build', hint: 'Select a structure or workshop, then drag or tap to place' },
  { id: 'zone', label: 'Zone', hint: 'Drag a room or farm plot area, then tap Apply' },
  { id: 'stockpile', label: 'Pile', hint: 'Paint a stockpile area for food, wood, stone, ore, or goods' },
  { id: 'orders', label: 'Orders', hint: 'Manage Workshops, Standing Orders, Kitchen, and Settler Labors' },
  { id: 'military', label: 'Mil', hint: 'Command squads, set patrols, toggle Safe Zone recall, or view combat' },
];

const SUBTOOL_HINTS: Record<string, string> = {
  mine: 'Mine: Drag across rock or soil walls to excavate tunnels',
  channel: 'Channel: Carve downward through floor to expose the slice below',
  ramp: 'Ramp: Carve an upward slope connecting adjacent Z-levels',
  stair_up: 'Stair ▲: Carve upward stairs to the slice above',
  stair_down: 'Stair ▼: Carve downward stairs to the slice below',
  stair_up_down: 'Stair ↕: Carve two-way stairs connecting slices above & below',
  chop: 'Chop: Mark surface trees for timber felling',
  gather: 'Gather: Harvest wild berries and edible shrubs',
  smooth: 'Smooth: Polish rough stone walls and floors to raise room value',
  engrave: 'Engrave: Carve decorative reliefs into smoothed stone',
  carve_slit: 'Slit: Carve defensive arrow slits into stone walls',
  forbid: 'Forbid: Lock or unlock items and tiles from hauling',
  cancel: 'Cancel: Clear pending designations in the selected area',
  wall: 'Wall: Construct solid stone or wood walls',
  floor: 'Floor: Lay paved flooring across open ground or gaps',
  door: 'Door: Place a passable door in a wall opening',
  trade_post: 'Trade Post (5×5): Needs a clear 3×3 wagon path from map edge',
  manage_zones: 'Manage Zones: Assign room owners and seasonal farm crops',
  custom: 'Custom Stockpile: Drag a box or tap an existing pile to customize filters',
  delete: 'Delete Stockpile: Drag across stockpile tiles to remove them',
};

export function getToolHint(mode: ToolMode, subTool?: string): string {
  if (subTool && SUBTOOL_HINTS[subTool]) {
    return SUBTOOL_HINTS[subTool];
  }
  const found = MODES.find((m) => m.id === mode);
  if (!found) return '';
  return subTool ? `${found.label} · ${subTool.replace(/_/g, ' ')}: ${found.hint}` : found.hint;
}

export class BottomToolbar {
  readonly el = document.createElement('nav');
  private buttons = new Map<ToolMode, HTMLButtonElement>();
  private scrollCueBtn = document.createElement('button');
  private activeMode: ToolMode = 'look';

  constructor(onSelectMode: (mode: ToolMode) => void) {
    this.el.className = 'mode-toolbar';
    this.el.setAttribute('aria-label', 'Command Modes');

    for (const m of MODES) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'mode-pill';
      btn.textContent = m.label;
      btn.setAttribute('data-testid', `mode-${m.id}`);
      btn.setAttribute('aria-pressed', m.id === 'look' ? 'true' : 'false');
      if (m.id === 'look') btn.classList.add('active');
      btn.addEventListener('click', () => onSelectMode(m.id));
      this.buttons.set(m.id, btn);
      this.el.appendChild(btn);
    }

    this.scrollCueBtn.type = 'button';
    this.scrollCueBtn.className = 'mode-pill rail-scroll-cue';
    this.scrollCueBtn.setAttribute('data-testid', 'rail-scroll-cue');
    this.scrollCueBtn.setAttribute('aria-label', 'Scroll More Modes');
    this.scrollCueBtn.textContent = '▼ +2';
    this.scrollCueBtn.addEventListener('click', () => {
      const atBottom =
        this.el.scrollTop + this.el.clientHeight >= this.el.scrollHeight - 8;
      this.el.scrollTo({
        top: atBottom ? 0 : this.el.scrollHeight,
        behavior: 'smooth',
      });
    });
    this.el.addEventListener('scroll', () => {
      const atBottom =
        this.el.scrollTop + this.el.clientHeight >= this.el.scrollHeight - 8;
      this.scrollCueBtn.textContent = atBottom ? '▲ Top' : '▼ +2';
    });
    this.el.appendChild(this.scrollCueBtn);
  }

  setMode(mode: ToolMode): void {
    this.activeMode = mode;
    for (const [id, btn] of this.buttons.entries()) {
      const isActive = id === this.activeMode;
      btn.classList.toggle('active', isActive);
      btn.setAttribute('aria-pressed', isActive ? 'true' : 'false');
    }
  }
}
