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
  private scrollCueBtn = document.createElement('button');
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
