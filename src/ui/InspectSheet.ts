import {
  ITEM_QUALITY_NAMES,
  PERSONALITY_TRAITS,
  SKILL_RANK_NAMES,
  STRANGE_MOOD_LABELS,
} from '../shared/constants';
import type { InspectedTarget } from '../shared/types';

export interface InspectSheetCallbacks {
  onClose: () => void;
  onCenter: (x: number, y: number) => void;
  onOpenLabors?: (unitId: number) => void;
  onOpenStockpile?: (zoneId: number) => void;
  onOpenWorkshop?: (workshopId: number) => void;
  onOpenZone?: (zoneId: number) => void;
  onOpenTrade?: () => void;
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
  private workshopBtn = document.createElement('button');
  private zoneBtn = document.createElement('button');
  private openTradeBtn = document.createElement('button');
  private lastTarget: { x: number; y: number } | null = null;
  private lastEntityId: number | null = null;
  private lastStockpileId: number | null = null;
  private lastWorkshopId: number | null = null;
  private lastZoneId: number | null = null;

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

    this.workshopBtn.textContent = 'Open Workshop';
    this.workshopBtn.className = 'btn-accent';
    this.workshopBtn.setAttribute('data-testid', 'inspect-workshop-btn');
    this.workshopBtn.style.display = 'none';
    this.workshopBtn.addEventListener('click', () => {
      if (this.lastWorkshopId !== null) {
        callbacks.onOpenWorkshop?.(this.lastWorkshopId);
      }
    });

    this.zoneBtn.textContent = 'Manage Zone';
    this.zoneBtn.className = 'btn-accent';
    this.zoneBtn.setAttribute('data-testid', 'inspect-zone-btn');
    this.zoneBtn.style.display = 'none';
    this.zoneBtn.addEventListener('click', () => {
      if (this.lastZoneId !== null) {
        callbacks.onOpenZone?.(this.lastZoneId);
      }
    });

    this.openTradeBtn.textContent = '⚖ Open Trade Post';
    this.openTradeBtn.className = 'btn-confirm';
    this.openTradeBtn.setAttribute('data-testid', 'inspect-open-trade-btn');
    this.openTradeBtn.style.display = 'none';
    this.openTradeBtn.addEventListener('click', () => {
      callbacks.onOpenTrade?.();
    });

    this.actionsEl.append(
      this.centerBtn,
      this.laborsBtn,
      this.stockpileBtn,
      this.workshopBtn,
      this.zoneBtn,
      this.openTradeBtn
    );

    this.el.append(header, this.metaEl, this.detailsEl, this.barsEl, this.actionsEl);
  }

  update(target: InspectedTarget | null, surfaceZ: number): boolean {
    if (!target) {
      this.el.classList.remove('open');
      this.lastTarget = null;
      this.lastEntityId = null;
      this.lastStockpileId = null;
      this.lastWorkshopId = null;
      this.lastZoneId = null;
      return false;
    }

    const displayZ = target.z - surfaceZ;
    const zText = displayZ > 0 ? `Z +${displayZ}` : `Z ${displayZ}`;
    this.lastTarget = { x: target.x, y: target.y };

    if (target.kind === 'entity') {
      this.lastEntityId = target.id;
      this.lastStockpileId = null;
      this.lastWorkshopId = null;
      this.lastZoneId = null;
      const kindLabel = target.entityKind
        ? ` · ${target.entityKind.charAt(0).toUpperCase()}${target.entityKind.slice(1)}`
        : '';
      const squadLabel = target.squadName ? ` · [${target.squadName}]` : '';
      this.titleEl.textContent = `${target.name} · ${target.role}${kindLabel}${squadLabel}`;
      const tempStr = target.temperament ? ` · ${target.temperament}` : '';
      const breakStr =
        target.breakdown && target.breakdown !== 'none'
          ? ` · [${target.breakdown.toUpperCase()}]`
          : '';
      this.metaEl.textContent = `Task: ${target.task} (${target.x}, ${target.y}, ${zText}) · Mood: ${target.moodLabel}${tempStr}${breakStr}`;

      const detailParts: string[] = [];
      if (target.officeLabel) {
        detailParts.push(`Office: ${target.officeLabel}`);
      }
      if (target.residencyStatus && target.residencyStatus !== 'settler') {
        detailParts.push(
          `Status: ${target.residencyStatus.charAt(0).toUpperCase()}${target.residencyStatus.slice(1)}`
        );
      }
      const toolStr = target.equippedTool ?? 'None';
      const carryStr = target.carriedItem ?? 'Nothing';
      const laborStr =
        target.assignedLabors && target.assignedLabors.length > 0
          ? target.assignedLabors.join(', ')
          : 'Auto';
      detailParts.push(`Tool: ${toolStr} · Carrying: ${carryStr} · Labors: ${laborStr}`);

      if (target.traits && target.traits.length > 0) {
        const traitLabels = target.traits
          .slice(0, 3)
          .map((id) => PERSONALITY_TRAITS[id]?.label ?? id)
          .join(', ');
        detailParts.push(`Traits: ${traitLabels}`);
      }
      if (target.relationships && target.relationships.length > 0) {
        const bondText = target.relationships
          .slice(0, 2)
          .map((r) => `${r.targetName} (${r.kind.replace('_', ' ')})`)
          .join(', ');
        detailParts.push(`Bonds: ${bondText}`);
      }

      if (target.wounds && target.wounds.length > 0) {
        const woundText = target.wounds
          .slice(0, 4)
          .map((w) => `${w.zone} ${w.kind}${w.treated ? ' (treated)' : ''}`)
          .join(', ');
        const extraW = target.wounds.length > 4 ? ` +${target.wounds.length - 4} more` : '';
        detailParts.push(`Wounds: ${woundText}${extraW}`);
      }
      if (target.stress !== undefined) {
        detailParts.push(`Stress: ${target.stress}`);
      }
      if (target.strangeMood) {
        const moodName =
          STRANGE_MOOD_LABELS[target.strangeMood.kind] ?? target.strangeMood.kind;
        const demands =
          target.strangeMood.demands.length > 0
            ? target.strangeMood.demands.join(', ')
            : 'Workshop';
        detailParts.push(`Strange Mood: ${moodName} (Needs: ${demands})`);
      }
      if (target.topSkills && target.topSkills.length > 0) {
        const skillText = target.topSkills
          .slice(0, 3)
          .map((s) => `${s.name} (${SKILL_RANK_NAMES[s.rank] ?? `R${s.rank}`})`)
          .join(', ');
        detailParts.push(`Skills: ${skillText}`);
      }
      if (target.recentThoughts && target.recentThoughts.length > 0) {
        const thoughtsText = target.recentThoughts
          .slice(0, 2)
          .map((th) => `${th.label} (${th.delta >= 0 ? '+' : ''}${th.delta})`)
          .join('; ');
        detailParts.push(`Thoughts: ${thoughtsText}`);
      }

      this.detailsEl.textContent = detailParts.join(' · ');
      this.detailsEl.style.display = 'block';
      const bloodHtml =
        target.bloodPct !== undefined
          ? `<div class="need-bar">Blood <strong>${target.bloodPct}%</strong></div>`
          : '';
      this.barsEl.innerHTML = `
        <div class="need-bar">HP <strong>${target.hpPct}%</strong></div>
        ${bloodHtml}
        <div class="need-bar">Drink <strong>${target.thirstPct}%</strong></div>
        <div class="need-bar">Food <strong>${target.hungerPct}%</strong></div>
        <div class="need-bar">Rest <strong>${target.restPct}%</strong></div>
      `;
      this.barsEl.style.display = 'grid';
      const isSettler = !target.entityKind || target.entityKind === 'settler';
      this.laborsBtn.style.display = isSettler ? 'inline-flex' : 'none';
      this.stockpileBtn.style.display = 'none';
      this.workshopBtn.style.display = 'none';
      this.zoneBtn.style.display = 'none';
      this.openTradeBtn.style.display = 'none';
    } else {
      this.lastEntityId = null;
      this.lastStockpileId = target.stockpileId ?? null;
      this.lastWorkshopId = target.workshopId ?? null;
      this.lastZoneId = target.roomZoneId ?? target.farmPlotId ?? null;
      this.titleEl.textContent = `${target.materialName}`;
      this.metaEl.textContent = `${target.shapeName} · (${target.x}, ${target.y}, ${zText}) · ${target.flagsLabel} · Desig: ${target.designationLabel}`;

      const parts: string[] = [];
      if (target.overlayLabel && target.overlayLabel !== 'None') {
        parts.push(`Overlay: ${target.overlayLabel}`);
      }
      if (target.regionId !== undefined) {
        parts.push(`Region #${target.regionId}`);
      }
      if (target.miasmaLevel && target.miasmaLevel > 0) {
        parts.push(`Miasma: ${target.miasmaLevel}`);
      }
      if (target.workshopId !== undefined && target.workshopId !== null) {
        parts.push(`Workshop #${target.workshopId}`);
      }
      if (target.roomZoneId !== undefined && target.roomZoneId !== null) {
        parts.push(`Zone #${target.roomZoneId}`);
      }
      if (target.farmPlotId !== undefined && target.farmPlotId !== null) {
        parts.push(`Farm Plot #${target.farmPlotId}`);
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
      this.workshopBtn.style.display =
        this.lastWorkshopId !== null ? 'inline-flex' : 'none';
      this.zoneBtn.style.display = this.lastZoneId !== null ? 'inline-flex' : 'none';
      const isTradePost = Boolean(
        target.overlayLabel && target.overlayLabel.toLowerCase().includes('trade post')
      );
      this.openTradeBtn.style.display = isTradePost ? 'inline-flex' : 'none';
    }

    this.el.classList.add('open');
    return true;
  }
}
