import {
  CROP_IDS,
  CROP_META,
  type CropId,
  SEASON_NAMES,
  type SeasonName,
} from '../shared/constants';
import type {
  FarmPlotSummary,
  RoomZoneSummary,
  SettlerLaborState,
  UiSnapshot,
} from '../shared/types';

export interface ZoneModalCallbacks {
  onAssignOwner: (zoneId: number, unitId: number | null) => void;
  onSetFarmCrop: (plotId: number, season: SeasonName, cropId: CropId | 'fallow') => void;
  onDeleteZone: (zoneId: number) => void;
  onSetVisitorOpen?: (zoneId: number, open: boolean) => void;
}

export class ZoneModal {
  readonly el = document.createElement('section');
  private callbacks: ZoneModalCallbacks;
  private closeBtn = document.createElement('button');
  private listEl = document.createElement('div');
  private open = false;
  private focusZoneId: number | null = null;
  private lastSnapshot: UiSnapshot | null = null;

  constructor(callbacks: ZoneModalCallbacks) {
    this.callbacks = callbacks;
    this.el.className = 'labor-modal zone-modal';
    this.el.setAttribute('data-testid', 'zone-modal');
    this.el.setAttribute('role', 'dialog');
    this.el.setAttribute('aria-label', 'Zones, Rooms & Farm Plots');

    const header = document.createElement('div');
    header.className = 'labor-header';

    const title = document.createElement('strong');
    title.className = 'labor-title';
    title.textContent = 'Rooms, Zones & Farm Plots';

    this.closeBtn.textContent = '✕ Close';
    this.closeBtn.setAttribute('data-testid', 'zone-close-btn');
    this.closeBtn.addEventListener('click', () => this.hide());

    header.append(title, this.closeBtn);

    this.listEl.className = 'stockpile-body';
    this.listEl.setAttribute('data-testid', 'zone-list');

    this.el.append(header, this.listEl);
  }

  show(snap: UiSnapshot | null, focusZoneId?: number): void {
    this.focusZoneId = focusZoneId ?? null;
    this.open = true;
    this.el.classList.add('open');
    if (snap) {
      this.lastSnapshot = snap;
    }
    this.render();
  }

  hide(): void {
    this.open = false;
    this.el.classList.remove('open');
  }

  update(snap: UiSnapshot): void {
    this.lastSnapshot = snap;
    if (!this.open) return;
    this.render();
  }

  private render(): void {
    this.listEl.innerHTML = '';
    const zones: RoomZoneSummary[] = this.lastSnapshot?.zones ?? [];
    const farms: FarmPlotSummary[] = this.lastSnapshot?.farmPlots ?? [];
    const settlers: SettlerLaborState[] = this.lastSnapshot?.settlers ?? [];
    const currentSeason: SeasonName = this.lastSnapshot?.currentSeason ?? 'Spring';

    if (zones.length === 0 && farms.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'docs-card';
      empty.textContent =
        'No rooms, zones, or farm plots designated yet. Use the Zone tool to mark one.';
      this.listEl.appendChild(empty);
      return;
    }

    for (const farm of farms) {
      const card = document.createElement('div');
      card.className = 'docs-card workshop-card';
      if (this.focusZoneId === farm.id) {
        card.classList.add('workshop-card-focused');
      }
      card.setAttribute('data-testid', `zone-card-${farm.id}`);

      const head = document.createElement('div');
      head.className = 'stockpile-stepper-row';

      const info = document.createElement('div');
      const warnBadge = farm.mixedLightWarning ? ' · ⚠ Mixed Light' : '';
      info.innerHTML = `<strong>Farm Plot #${farm.id}</strong><div class="inspect-meta">Z ${farm.z} · Planted ${farm.plantedTiles} · Mature ${farm.matureTiles}${warnBadge}</div>`;

      const delBtn = document.createElement('button');
      delBtn.className = 'btn-muted stockpile-delete-btn';
      delBtn.textContent = '🗑 Delete';
      delBtn.setAttribute('data-testid', 'zone-delete-btn');
      delBtn.addEventListener('click', () => {
        this.callbacks.onDeleteZone(farm.id);
      });

      head.append(info, delBtn);
      card.appendChild(head);

      for (const season of SEASON_NAMES) {
        const row = document.createElement('div');
        row.className = 'stockpile-stepper-row';
        const label = document.createElement('span');
        label.textContent = season === currentSeason ? `${season} (Now)` : season;

        const select = document.createElement('select');
        select.className = 'stockpile-select';
        if (season === currentSeason) {
          select.setAttribute('data-testid', 'zone-farm-crop-select');
        } else {
          select.setAttribute('data-testid', `zone-farm-crop-${season.toLowerCase()}`);
        }

        const fallowOpt = document.createElement('option');
        fallowOpt.value = 'fallow';
        fallowOpt.textContent = 'Fallow (Unplanted)';
        select.appendChild(fallowOpt);

        for (const cropId of CROP_IDS) {
          const meta = CROP_META[cropId];
          const opt = document.createElement('option');
          opt.value = cropId;
          const inSeason = meta.seasons.includes(season);
          opt.textContent = `${meta.label} (${meta.light}${inSeason ? '' : ' · Off-season'})`;
          select.appendChild(opt);
        }

        select.value = farm.seasonCrop[season] ?? 'fallow';
        select.addEventListener('change', () => {
          this.callbacks.onSetFarmCrop(
            farm.id,
            season,
            select.value as CropId | 'fallow'
          );
        });

        row.append(label, select);
        card.appendChild(row);
      }

      this.listEl.appendChild(card);
    }

    for (const zone of zones) {
      if (zone.kind === 'farm_plot') continue;
      const card = document.createElement('div');
      card.className = 'docs-card workshop-card';
      if (this.focusZoneId === zone.id) {
        card.classList.add('workshop-card-focused');
      }
      card.setAttribute('data-testid', `zone-card-${zone.id}`);

      const head = document.createElement('div');
      head.className = 'stockpile-stepper-row';

      const info = document.createElement('div');
      const enclosedText = zone.enclosed ? 'Enclosed' : 'Open';
      const overlapText = zone.overlapped ? ' · Overlap (-75%)' : '';
      info.innerHTML = `<strong>${zone.label} (#${zone.id})</strong><div class="inspect-meta">${zone.tileCount} tiles · ${enclosedText}${overlapText} · ${zone.grade} (${zone.score})</div>`;

      const delBtn = document.createElement('button');
      delBtn.className = 'btn-muted stockpile-delete-btn';
      delBtn.textContent = '🗑 Delete';
      delBtn.setAttribute('data-testid', 'zone-delete-btn');
      delBtn.addEventListener('click', () => {
        this.callbacks.onDeleteZone(zone.id);
      });

      head.append(info, delBtn);
      card.appendChild(head);

      const ownerRow = document.createElement('div');
      ownerRow.className = 'stockpile-stepper-row';
      const ownerLabel = document.createElement('span');
      ownerLabel.textContent = 'Owner';

      const ownerSelect = document.createElement('select');
      ownerSelect.className = 'stockpile-select';
      ownerSelect.setAttribute('data-testid', 'zone-owner-select');

      const publicOpt = document.createElement('option');
      publicOpt.value = '';
      publicOpt.textContent = 'Public / Shared';
      ownerSelect.appendChild(publicOpt);

      for (const s of settlers) {
        const opt = document.createElement('option');
        opt.value = String(s.unitId);
        opt.textContent = `${s.name} (${s.role})`;
        ownerSelect.appendChild(opt);
      }

      ownerSelect.value = zone.ownerUnitId !== undefined ? String(zone.ownerUnitId) : '';
      ownerSelect.addEventListener('change', () => {
        const val = ownerSelect.value;
        this.callbacks.onAssignOwner(zone.id, val ? Number(val) : null);
      });

      ownerRow.append(ownerLabel, ownerSelect);
      card.appendChild(ownerRow);

      const hasChecklist =
        zone.kind === 'tavern' ||
        zone.kind === 'temple' ||
        zone.kind === 'guildhall' ||
        zone.kind === 'office' ||
        zone.kind === 'guardroom';
      if (hasChecklist) {
        const missing = zone.missingFurniture ?? [];
        const furnRow = document.createElement('div');
        furnRow.className = 'inspect-meta';
        furnRow.setAttribute('data-testid', `zone-checklist-${zone.id}`);
        furnRow.textContent =
          missing.length > 0
            ? `Missing furniture: ${missing.join(', ')}`
            : '✓ Required furniture installed';
        card.appendChild(furnRow);
      }

      const isCommunity =
        zone.kind === 'tavern' || zone.kind === 'temple' || zone.kind === 'guildhall';
      if (isCommunity && this.callbacks.onSetVisitorOpen) {
        const visRow = document.createElement('div');
        visRow.className = 'stockpile-stepper-row';
        const visLabel = document.createElement('span');
        visLabel.textContent = 'Open to Visitors';
        const visBtn = document.createElement('button');
        const isOpen = Boolean(zone.openToVisitors);
        visBtn.className = isOpen ? 'btn-confirm' : 'btn-muted';
        visBtn.textContent = isOpen ? '✓ Open' : 'Closed';
        visBtn.setAttribute('data-testid', `zone-visitor-toggle-${zone.id}`);
        visBtn.setAttribute('aria-pressed', isOpen ? 'true' : 'false');
        visBtn.addEventListener('click', () => {
          this.callbacks.onSetVisitorOpen?.(zone.id, !isOpen);
        });
        visRow.append(visLabel, visBtn);
        card.appendChild(visRow);
      }

      this.listEl.appendChild(card);
    }
  }
}
