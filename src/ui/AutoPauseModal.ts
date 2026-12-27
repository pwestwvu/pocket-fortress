import type { AutoPauseModalInfo, SimSpeed } from '../shared/types';

export interface AutoPauseModalCallbacks {
  onJumpTo: (x: number, y: number, z: number) => void;
  onDismiss: (resumeSpeed?: SimSpeed) => void;
}

export class AutoPauseModal {
  readonly el = document.createElement('section');
  private callbacks: AutoPauseModalCallbacks;
  private titleEl = document.createElement('strong');
  private detailEl = document.createElement('p');
  private jumpBtn = document.createElement('button');
  private dismissBtn = document.createElement('button');
  private currentInfo: AutoPauseModalInfo | null = null;
  private open = false;

  constructor(callbacks: AutoPauseModalCallbacks) {
    this.callbacks = callbacks;
    this.el.className = 'autopause-modal';
    this.el.setAttribute('data-testid', 'autopause-modal');
    this.el.setAttribute('role', 'alertdialog');
    this.el.setAttribute('aria-label', 'Colony Event Auto-Pause');

    const card = document.createElement('div');
    card.className = 'autopause-card';

    const badge = document.createElement('div');
    badge.className = 'home-badge';
    badge.textContent = 'COLONY EVENT · PAUSED';

    this.titleEl.className = 'autopause-title';
    this.detailEl.className = 'autopause-detail';

    const actions = document.createElement('div');
    actions.className = 'save-slot-actions';

    this.jumpBtn.className = 'btn-accent';
    this.jumpBtn.textContent = '⌖ Jump to Event';
    this.jumpBtn.setAttribute('data-testid', 'autopause-jump-btn');
    this.jumpBtn.addEventListener('click', () => {
      if (
        this.currentInfo &&
        this.currentInfo.x !== undefined &&
        this.currentInfo.y !== undefined &&
        this.currentInfo.z !== undefined
      ) {
        this.callbacks.onJumpTo(
          this.currentInfo.x,
          this.currentInfo.y,
          this.currentInfo.z
        );
      }
      this.hide();
      this.callbacks.onDismiss();
    });

    this.dismissBtn.className = 'btn-confirm';
    this.dismissBtn.textContent = '✓ Dismiss';
    this.dismissBtn.setAttribute('data-testid', 'autopause-dismiss-btn');
    this.dismissBtn.addEventListener('click', () => {
      this.hide();
      this.callbacks.onDismiss(1);
    });

    actions.append(this.jumpBtn, this.dismissBtn);
    card.append(badge, this.titleEl, this.detailEl, actions);
    this.el.appendChild(card);
  }

  update(info: AutoPauseModalInfo | null | undefined): void {
    if (!info) {
      if (this.open) {
        this.hide();
      }
      return;
    }
    this.currentInfo = info;
    this.titleEl.textContent = info.title;
    this.detailEl.textContent = info.detail;
    const hasCoords =
      info.x !== undefined && info.y !== undefined && info.z !== undefined;
    this.jumpBtn.style.display = hasCoords ? 'inline-flex' : 'none';
    this.open = true;
    this.el.classList.add('open');
  }

  hide(): void {
    this.open = false;
    this.currentInfo = null;
    this.el.classList.remove('open');
  }
}
