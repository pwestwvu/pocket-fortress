import { ITEM_QUALITY_NAMES } from '../shared/constants';
import type { InspectedTarget } from '../shared/types';

export interface InspectSheetCallbacks {
  onClose: () => void;
  onCenter: (x: number, y: number) => void;
  onOpenLabors?: (unitId: number) => void;
  onOpenStockpile?: (zoneId: number) => void;
}

export class InspectSheet {
  readonly el = document.createElement('section');
  private titleEl = document.createElement('div');
  private closeBtn = document.createElement('button');
  private metaEl = document.createElement('div');
  private detailsEl = document.createElement('div');
  private barsEl = document.createElement('div');
  private actionsEl = document.createElement('div');
  private centerBtn = document.createElement('button');
  private laborsBtn = document.createElement('button');
  private stockpileBtn = document.createElement('button');
  private lastTarget: { x: number; y: number } | null = null;
  private lastEntityId: number | null = null;
  private lastStockpileId: number | null = null;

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

    this.detailsEl.className = 'inspect-details';
    this.detailsEl.setAttribute('data-testid', 'inspect-details');

    this.barsEl.className = 'inspect-bars';

    this.actionsEl.className = 'top-cluster';
    this.centerBtn.textContent = '⌖ Center';
    this.centerBtn.addEventListener('click', () => {
      if (this.lastTarget) {
        callbacks.onCenter(this.lastTarget.x, this.lastTarget.y);
      }
    });

    this.laborsBtn.textContent = 'Labors';
    this.laborsBtn.className = 'btn-accent';
    this.laborsBtn.setAttribute('data-testid', 'inspect-labors-btn');
    this.laborsBtn.style.display = 'none';
    this.laborsBtn.addEventListener('click', () => {
      if (this.lastEntityId !== null) {
        callbacks.onOpenLabors?.(this.lastEntityId);
      }
    });

    this.stockpileBtn.textContent = 'Edit Stockpile';
    this.stockpileBtn.className = 'btn-accent';
    this.stockpileBtn.setAttribute('data-testid', 'inspect-stockpile-btn');
    this.stockpileBtn.style.display = 'none';
    this.stockpileBtn.addEventListener('click', () => {
      if (this.lastStockpileId !== null) {
        callbacks.onOpenStockpile?.(this.lastStockpileId);
      }
    });

    this.actionsEl.append(this.centerBtn, this.laborsBtn, this.stockpileBtn);

    this.el.append(header, this.metaEl, this.detailsEl, this.barsEl, this.actionsEl);
  }

  update(target: InspectedTarget | null, surfaceZ: number): boolean {
    if (!target) {
      this.el.classList.remove('open');
      this.lastTarget = null;
      this.lastEntityId = null;
      this.lastStockpileId = null;
      return false;
    }

    const displayZ = target.z - surfaceZ;
    const zText = displayZ > 0 ? `Z +${displayZ}` : `Z ${displayZ}`;
    this.lastTarget = { x: target.x, y: target.y };

    if (target.kind === 'entity') {
      this.lastEntityId = target.id;
      this.lastStockpileId = null;
      this.titleEl.textContent = `${target.name} · ${target.role}`;
      this.metaEl.textContent = `Task: ${target.task} (${target.x}, ${target.y}, ${zText}) · Mood: ${target.moodLabel}`;
      const toolStr = target.equippedTool ?? 'None';
      const carryStr = target.carriedItem ?? 'Nothing';
      const laborStr =
        target.assignedLabors && target.assignedLabors.length > 0
          ? target.assignedLabors.join(', ')
          : 'Auto';
      this.detailsEl.textContent = `Tool: ${toolStr} · Carrying: ${carryStr} · Labors: ${laborStr}`;
      this.detailsEl.style.display = 'block';
      this.barsEl.innerHTML = `
        <div class="need-bar">HP <strong>${target.hpPct}%</strong></div>
        <div class="need-bar">Drink <strong>${target.thirstPct}%</strong></div>
        <div class="need-bar">Food <strong>${target.hungerPct}%</strong></div>
      `;
      this.barsEl.style.display = 'grid';
      this.laborsBtn.style.display = 'inline-flex';
      this.stockpileBtn.style.display = 'none';
    } else {
      this.lastEntityId = null;
      this.lastStockpileId = target.stockpileId ?? null;
      this.titleEl.textContent = `${target.materialName}`;
      this.metaEl.textContent = `${target.shapeName} · (${target.x}, ${target.y}, ${zText}) · ${target.flagsLabel} · Desig: ${target.designationLabel}`;

      const parts: string[] = [];
      if (target.regionId !== undefined) {
        parts.push(`Region #${target.regionId}`);
      }
      if (target.miasmaLevel && target.miasmaLevel > 0) {
        parts.push(`Miasma: ${target.miasmaLevel}`);
      }
      if (target.items && target.items.length > 0) {
        const itemLabels = target.items
          .slice(0, 4)
          .map((it) => {
            const q = ITEM_QUALITY_NAMES[it.quality] ?? 'Plain';
            const qty = it.stackCount > 1 ? `×${it.stackCount}` : '';
            const forb = it.forbidden ? ' [Forbidden]' : '';
            return `${it.label}${qty} (${q})${forb}`;
          })
          .join(', ');
        const extra = target.items.length > 4 ? ` +${target.items.length - 4} more` : '';
        parts.push(`Items: ${itemLabels}${extra}`);
      }
      if (parts.length > 0) {
        this.detailsEl.textContent = parts.join(' · ');
        this.detailsEl.style.display = 'block';
      } else {
        this.detailsEl.textContent = '';
        this.detailsEl.style.display = 'none';
      }

      this.barsEl.style.display = 'none';
      this.laborsBtn.style.display = 'none';
      this.stockpileBtn.style.display =
        this.lastStockpileId !== null ? 'inline-flex' : 'none';
    }

    this.el.classList.add('open');
    return true;
  }
}
