export interface ContextMenuCallbacks {
  onAction: (actionId: string, tx: number, ty: number) => void;
}

export class ContextMenu {
  readonly el = document.createElement('div');
  private tx = 0;
  private ty = 0;

  constructor(callbacks: ContextMenuCallbacks) {
    this.el.className = 'context-menu';
    this.el.setAttribute('data-testid', 'context-menu');

    const actions: Array<{ id: string; label: string }> = [
      { id: 'inspect', label: '🔍 Inspect Tile' },
      { id: 'prioritize_job', label: '★ Prioritize Job' },
      { id: 'forbid_toggle', label: '⊘ Forbid / Claim' },
      { id: 'cancel_designation', label: '✕ Cancel Designation' },
      { id: 'center_here', label: '⌖ Center Camera' },
    ];

    for (const a of actions) {
      const btn = document.createElement('button');
      btn.textContent = a.label;
      btn.setAttribute('data-testid', `context-${a.id}`);
      btn.addEventListener('click', () => {
        this.hide();
        callbacks.onAction(a.id, this.tx, this.ty);
      });
      this.el.appendChild(btn);
    }
  }

  show(tx: number, ty: number, clientX: number, clientY: number): void {
    this.tx = tx;
    this.ty = ty;
    const left = Math.max(12, Math.min(window.innerWidth - 208, clientX - 96));
    const top = Math.max(56, Math.min(window.innerHeight - 280, clientY - 24));
    this.el.style.left = `${left}px`;
    this.el.style.top = `${top}px`;
    this.el.classList.add('open');
  }

  hide(): void {
    this.el.classList.remove('open');
  }
}
