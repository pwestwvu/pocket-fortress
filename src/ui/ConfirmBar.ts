export interface ConfirmBarCallbacks {
  onApply: () => void;
  onResize: () => void;
  onCancel: () => void;
}

export class ConfirmBar {
  readonly el = document.createElement('div');
  private applyBtn = document.createElement('button');
  private resizeBtn = document.createElement('button');
  private cancelBtn = document.createElement('button');

  constructor(callbacks: ConfirmBarCallbacks) {
    this.el.className = 'confirm-bar';
    this.el.setAttribute('data-testid', 'confirm-bar');

    this.applyBtn.className = 'btn-confirm';
    this.applyBtn.setAttribute('data-testid', 'confirm-apply');
    this.applyBtn.textContent = '✓ Apply (0)';
    this.applyBtn.addEventListener('click', callbacks.onApply);

    this.resizeBtn.className = 'btn-resize';
    this.resizeBtn.setAttribute('data-testid', 'confirm-resize');
    this.resizeBtn.textContent = '✎ Resize';
    this.resizeBtn.addEventListener('click', callbacks.onResize);

    this.cancelBtn.className = 'btn-cancel';
    this.cancelBtn.setAttribute('data-testid', 'confirm-cancel');
    this.cancelBtn.setAttribute('aria-label', 'Cancel Selection');
    this.cancelBtn.textContent = '✕';
    this.cancelBtn.addEventListener('click', callbacks.onCancel);

    this.el.append(this.applyBtn, this.resizeBtn, this.cancelBtn);
  }

  show(tileCount: number): void {
    this.applyBtn.textContent = `✓ Apply (${tileCount})`;
    this.el.classList.add('open');
  }

  hide(): void {
    this.el.classList.remove('open');
  }
}
