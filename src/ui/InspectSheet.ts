import type { InspectedTarget } from '../shared/types';

export interface InspectSheetCallbacks {
  onClose: () => void;
  onCenter: (x: number, y: number) => void;
}

export class InspectSheet {
  readonly el = document.createElement('section');
  private titleEl = document.createElement('div');
  private closeBtn = document.createElement('button');
  private metaEl = document.createElement('div');
  private barsEl = document.createElement('div');
  private actionsEl = document.createElement('div');
  private centerBtn = document.createElement('button');
  private lastTarget: { x: number; y: number } | null = null;

  constructor(callbacks: InspectSheetCallbacks) {
    this.el.className = 'inspect-sheet';
    this.el.setAttribute('data-testid', 'inspect-sheet');

    const header = document.createElement('div');
    header.className = 'inspect-header';

    this.titleEl.className = 'inspect-title';
    this.titleEl.setAttribute('data-testid', 'inspect-title');

    this.closeBtn.textContent = '✕';
    this.closeBtn.setAttribute('data-testid', 'inspect-close');
    this.closeBtn.setAttribute('aria-label', 'Close Inspect Panel');
    this.closeBtn.addEventListener('click', callbacks.onClose);

    header.append(this.titleEl, this.closeBtn);

    this.metaEl.className = 'inspect-meta';
    this.metaEl.setAttribute('data-testid', 'inspect-meta');

    this.barsEl.className = 'inspect-bars';

    this.actionsEl.className = 'top-cluster';
    this.centerBtn.textContent = '⌖ Center';
    this.centerBtn.addEventListener('click', () => {
      if (this.lastTarget) {
        callbacks.onCenter(this.lastTarget.x, this.lastTarget.y);
      }
    });
    this.actionsEl.append(this.centerBtn);

    this.el.append(header, this.metaEl, this.barsEl, this.actionsEl);
  }

  update(target: InspectedTarget | null, surfaceZ: number): boolean {
    if (!target) {
      this.el.classList.remove('open');
      this.lastTarget = null;
      return false;
    }

    const displayZ = target.z - surfaceZ;
    const zText = displayZ > 0 ? `Z +${displayZ}` : `Z ${displayZ}`;
    this.lastTarget = { x: target.x, y: target.y };

    if (target.kind === 'entity') {
      this.titleEl.textContent = `${target.name} · ${target.role}`;
      this.metaEl.textContent = `Task: ${target.task} (${target.x}, ${target.y}, ${zText}) · Mood: ${target.moodLabel}`;
      this.barsEl.innerHTML = `
        <div class="need-bar">HP <strong>${target.hpPct}%</strong></div>
        <div class="need-bar">Drink <strong>${target.thirstPct}%</strong></div>
        <div class="need-bar">Food <strong>${target.hungerPct}%</strong></div>
      `;
      this.barsEl.style.display = 'grid';
    } else {
      this.titleEl.textContent = `${target.materialName}`;
      this.metaEl.textContent = `${target.shapeName} · (${target.x}, ${target.y}, ${zText}) · ${target.flagsLabel} · Desig: ${target.designationLabel}`;
      this.barsEl.style.display = 'none';
    }

    this.el.classList.add('open');
    return true;
  }
}
