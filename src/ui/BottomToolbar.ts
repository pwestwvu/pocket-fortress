import type { ToolMode } from '../shared/types';

const MODES: Array<{ id: ToolMode; label: string }> = [
  { id: 'look', label: 'Look' },
  { id: 'dig', label: 'Dig' },
  { id: 'build', label: 'Build' },
  { id: 'zone', label: 'Zone' },
  { id: 'stockpile', label: 'Pile' },
  { id: 'orders', label: 'Orders' },
  { id: 'military', label: 'Mil' },
];

export class BottomToolbar {
  readonly el = document.createElement('nav');
  private buttons = new Map<ToolMode, HTMLButtonElement>();
  private activeMode: ToolMode = 'look';

  constructor(onSelectMode: (mode: ToolMode) => void) {
    this.el.className = 'mode-toolbar';
    this.el.setAttribute('aria-label', 'Command Modes');

    for (const m of MODES) {
      const btn = document.createElement('button');
      btn.className = 'mode-pill';
      btn.textContent = m.label;
      btn.setAttribute('data-testid', `mode-${m.id}`);
      btn.setAttribute('aria-pressed', m.id === 'look' ? 'true' : 'false');
      if (m.id === 'look') btn.classList.add('active');
      btn.addEventListener('click', () => onSelectMode(m.id));
      this.buttons.set(m.id, btn);
      this.el.appendChild(btn);
    }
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
