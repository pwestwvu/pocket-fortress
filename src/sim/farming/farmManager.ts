import {
  CROP_META,
  type CropId,
  DAYS_PER_MONTH,
  ItemKind,
  MAP_HEIGHT,
  MAP_WIDTH,
  MaterialId,
  OVERLAY_CROP_BASE,
  OVERLAY_ZONE_BASE,
  SEASON_NAMES,
  SOIL_MATERIALS,
  type SeasonName,
  SkillId,
  StockpileCategory,
  TICKS_PER_DAY,
  TileFlag,
  ZONE_KINDS,
} from '../../shared/constants';
import type { FarmPlotSummary, TileRect, UiAlert } from '../../shared/types';
import type { ItemRecord, ItemStore } from '../items/itemStore';
import type { LaborManager } from '../labors/laborManager';
import { awardSkillXp } from '../workshops/skillQuality';
import { type MarkDirtyFn, isWalkable as isTileWalkable } from '../world/geometry';
import type { WorldGrid } from '../world/WorldGrid';

export function getSeasonForTick(tick: number): SeasonName {
  const totalDays = Math.floor(tick / TICKS_PER_DAY);
  const dayOfYear = totalDays % (DAYS_PER_MONTH * 12);
  const monthIdx = Math.floor(dayOfYear / DAYS_PER_MONTH);
  return SEASON_NAMES[Math.floor(monthIdx / 3)];
}

export interface FarmTileState {
  tileIdx: number;
  x: number;
  y: number;
  light: 'subterranean' | 'surface';
  state: 'empty' | 'growing' | 'mature';
  cropId?: CropId;
  growthTicks: number;
  assignedWorkerId?: number;
  workProgress: number;
}

export interface FarmPlot {
  id: number;
  rect: TileRect;
  z: number;
  seasonCrop: Record<SeasonName, CropId | 'fallow'>;
  mixedLightWarning: boolean;
  tiles: FarmTileState[];
}

export class FarmManager {
  private nextPlotId = 1;
  private plots = new Map<number, FarmPlot>();
  private lastSeason: SeasonName = 'Spring';

  clear(): void {
    this.nextPlotId = 1;
    this.plots.clear();
    this.lastSeason = 'Spring';
  }

  getPlots(): FarmPlot[] {
    return Array.from(this.plots.values());
  }

  getPlot(id: number): FarmPlot | undefined {
    return this.plots.get(id);
  }

  getPlotAt(x: number, y: number, z: number): FarmPlot | undefined {
    const idx = z * MAP_WIDTH * MAP_HEIGHT + y * MAP_WIDTH + x;
    for (const plot of this.plots.values()) {
      if (plot.z === z && plot.tiles.some((t) => t.tileIdx === idx)) {
        return plot;
      }
    }
    return undefined;
  }

  createPlot(
    grid: WorldGrid,
    rect: TileRect,
    z: number,
    markDirty?: MarkDirtyFn,
    alerts?: UiAlert[],
    tick = 0
  ): FarmPlot | null {
    const rawX0 = Math.max(0, Math.min(MAP_WIDTH - 1, Math.min(rect.x0, rect.x1)));
    const rawY0 = Math.max(0, Math.min(MAP_HEIGHT - 1, Math.min(rect.y0, rect.y1)));
    const x1 = Math.min(MAP_WIDTH - 1, Math.max(rect.x0, rect.x1), rawX0 + 7);
    const y1 = Math.min(MAP_HEIGHT - 1, Math.max(rect.y0, rect.y1), rawY0 + 7);

    const tiles: FarmTileState[] = [];
    let hasSurface = false;
    let hasSub = false;

    for (let y = rawY0; y <= y1; y++) {
      for (let x = rawX0; x <= x1; x++) {
        if (!isTileWalkable(grid, x, y, z)) continue;
        const idx = grid.index(x, y, z);
        const mat = grid.materialId[idx];
        if (!(SOIL_MATERIALS as readonly number[]).includes(mat)) continue;
        const isSurface = (grid.flags[idx] & TileFlag.LIGHT_ABOVE_GROUND) !== 0;
        if (isSurface) hasSurface = true;
        else hasSub = true;

        tiles.push({
          tileIdx: idx,
          x,
          y,
          light: isSurface ? 'surface' : 'subterranean',
          state: 'empty',
          growthTicks: 0,
          workProgress: 0,
        });
      }
    }

    if (tiles.length === 0) {
      alerts?.unshift({
        id: `farm-fail-${tick}-${rawX0}-${rawY0}`,
        tick,
        severity: 'warn',
        text: 'Farm Plot requires natural Soil tiles',
        x: rawX0,
        y: rawY0,
        z,
      });
      return null;
    }

    const defaultCrop: CropId = hasSub && !hasSurface ? 'glowcap' : 'crimsonberry';
    const farmZoneIdx = ZONE_KINDS.indexOf('farm_plot');
    const farmOverlay = OVERLAY_ZONE_BASE + (farmZoneIdx >= 0 ? farmZoneIdx : 9);

    for (const t of tiles) {
      if (grid.overlay[t.tileIdx] === 0) {
        grid.overlay[t.tileIdx] = farmOverlay;
      }
      markDirty?.(t.x, t.y, z);
    }

    const plot: FarmPlot = {
      id: this.nextPlotId++,
      rect: { x0: rawX0, y0: rawY0, x1, y1 },
      z,
      seasonCrop: {
        Spring: defaultCrop,
        Summer: defaultCrop,
        Autumn: defaultCrop,
        Winter: defaultCrop,
      },
      mixedLightWarning: hasSurface && hasSub,
      tiles,
    };
    this.plots.set(plot.id, plot);
    return plot;
  }

  deletePlot(grid: WorldGrid, plotId: number, markDirty?: MarkDirtyFn): boolean {
    const plot = this.plots.get(plotId);
    if (!plot) return false;
    this.plots.delete(plotId);
    for (const t of plot.tiles) {
      grid.overlay[t.tileIdx] = 0;
      markDirty?.(t.x, t.y, plot.z);
    }
    return true;
  }

  setFarmCrop(plotId: number, season: SeasonName, cropId: CropId | 'fallow'): boolean {
    const plot = this.plots.get(plotId);
    if (!plot) return false;
    plot.seasonCrop[season] = cropId;
    return true;
  }

  stepFarmingTick(
    grid: WorldGrid,
    tick: number,
    markDirty?: MarkDirtyFn
  ): void {
    const season = getSeasonForTick(tick);
    const seasonChanged = season !== this.lastSeason;
    this.lastSeason = season;

    for (const plot of this.plots.values()) {
      for (const t of plot.tiles) {
        if (t.state === 'growing' && t.cropId) {
          const meta = CROP_META[t.cropId];
          if (seasonChanged && !meta.seasons.includes(season)) {
            // Incompatible crop withers on Day 1 of new season
            t.state = 'empty';
            t.cropId = undefined;
            t.growthTicks = 0;
            grid.overlay[t.tileIdx] = OVERLAY_ZONE_BASE + 9;
            markDirty?.(t.x, t.y, plot.z);
            continue;
          }
          t.growthTicks += 1;
          if (t.growthTicks >= meta.growTicks) {
            t.state = 'mature';
            grid.overlay[t.tileIdx] = OVERLAY_CROP_BASE + meta.index;
            markDirty?.(t.x, t.y, plot.z);
          }
        } else if (t.state === 'mature' && t.cropId) {
          const meta = CROP_META[t.cropId];
          if (seasonChanged && !meta.seasons.includes(season)) {
            t.state = 'empty';
            t.cropId = undefined;
            t.growthTicks = 0;
            grid.overlay[t.tileIdx] = OVERLAY_ZONE_BASE + 9;
            markDirty?.(t.x, t.y, plot.z);
          }
        }
      }
    }
  }

  private findSeedForCrop(cropId: CropId, itemStore: ItemStore): ItemRecord | undefined {
    const meta = CROP_META[cropId];
    const seeds = itemStore
      .getAllItems()
      .filter((it) => it.kind === ItemKind.SEED && !it.forbidden && it.reservedByJobId === undefined);

    const exact = seeds.find(
      (s) =>
        s.label.toLowerCase().includes(meta.seedLabel.toLowerCase()) ||
        s.label.toLowerCase().includes(meta.label.toLowerCase())
    );
    if (exact) return exact;

    if (meta.light === 'subterranean') {
      return seeds.find((s) => s.label.toLowerCase().includes('subterranean seed sack'));
    }
    return undefined;
  }

  findFarmTaskForSettler(
    workerId: number,
    tick: number,
    itemStore: ItemStore
  ): { plot: FarmPlot; tile: FarmTileState; action: 'harvest' | 'plant'; cropId: CropId } | null {
    const season = getSeasonForTick(tick);

    for (const plot of this.plots.values()) {
      // Prioritize harvesting mature crops
      for (const t of plot.tiles) {
        if (t.assignedWorkerId !== undefined && t.assignedWorkerId !== workerId) continue;
        if (t.state === 'mature' && t.cropId) {
          return { plot, tile: t, action: 'harvest', cropId: t.cropId };
        }
      }

      const targetCrop = plot.seasonCrop[season];
      if (targetCrop === 'fallow') continue;
      const meta = CROP_META[targetCrop];
      if (!meta.seasons.includes(season)) continue;

      for (const t of plot.tiles) {
        if (t.assignedWorkerId !== undefined && t.assignedWorkerId !== workerId) continue;
        if (t.state !== 'empty') continue;
        if (meta.light !== t.light) continue;
        const seed = this.findSeedForCrop(targetCrop, itemStore);
        if (!seed) continue;
        return { plot, tile: t, action: 'plant', cropId: targetCrop };
      }
    }

    return null;
  }

  stepFarmTask(
    grid: WorldGrid,
    plot: FarmPlot,
    tile: FarmTileState,
    action: 'harvest' | 'plant',
    cropId: CropId,
    workerId: number,
    workerSkills: Record<number, number>,
    workerSkillXp: Record<number, number>,
    itemStore: ItemStore,
    laborManager: LaborManager,
    markDirty?: MarkDirtyFn
  ): 'working' | 'completed' | 'aborted' {
    tile.assignedWorkerId = workerId;
    tile.workProgress += 1;

    if (tile.workProgress < 5) {
      return 'working';
    }

    tile.workProgress = 0;
    tile.assignedWorkerId = undefined;

    if (action === 'plant') {
      const seed = this.findSeedForCrop(cropId, itemStore);
      if (!seed) return 'aborted';
      if (seed.stackCount > 1) {
        seed.stackCount -= 1;
      } else {
        itemStore.removeItem(seed.id);
      }
      const meta = CROP_META[cropId];
      tile.state = 'growing';
      tile.cropId = cropId;
      tile.growthTicks = 0;
      grid.overlay[tile.tileIdx] = OVERLAY_CROP_BASE + meta.index;
      markDirty?.(tile.x, tile.y, plot.z);
      return 'completed';
    }

    // Harvest
    const meta = CROP_META[cropId];
    const skillRank = workerSkills[SkillId.FARMING] ?? 0;
    const yieldCount = Math.min(5, 1 + Math.floor(skillRank / 3));
    itemStore.spawnItem({
      kind: ItemKind.FOOD,
      category: StockpileCategory.FOOD,
      materialId: MaterialId.CRIMSONBERRY_SHRUB,
      label: meta.label,
      x: tile.x,
      y: tile.y,
      z: plot.z,
      stackCount: yieldCount,
      spoilTicks: 2400,
    });
    awardSkillXp(workerSkills, workerSkillXp, SkillId.FARMING, 30, laborManager, workerId);

    tile.state = 'empty';
    tile.cropId = undefined;
    tile.growthTicks = 0;
    grid.overlay[tile.tileIdx] = OVERLAY_ZONE_BASE + 9;
    markDirty?.(tile.x, tile.y, plot.z);
    return 'completed';
  }

  recoverSeedsForCrop(
    cropId: CropId,
    count: number,
    x: number,
    y: number,
    z: number,
    itemStore: ItemStore
  ): number {
    const meta = CROP_META[cropId];
    let existing = 0;
    for (const it of itemStore.getAllItems()) {
      if (it.kind === ItemKind.SEED && it.label === meta.seedLabel) {
        existing += it.stackCount;
      }
    }
    const room = Math.max(0, 200 - existing);
    const toAdd = Math.min(count, room);
    if (toAdd <= 0) return 0;

    itemStore.spawnItem({
      kind: ItemKind.SEED,
      category: StockpileCategory.FOOD,
      materialId: MaterialId.GOLDSTALK_SHRUB,
      label: meta.seedLabel,
      x,
      y,
      z,
      stackCount: toAdd,
    });
    return toAdd;
  }

  toSummaries(): FarmPlotSummary[] {
    return Array.from(this.plots.values()).map((p) => {
      let plantedTiles = 0;
      let matureTiles = 0;
      for (const t of p.tiles) {
        if (t.state === 'growing') plantedTiles++;
        else if (t.state === 'mature') {
          plantedTiles++;
          matureTiles++;
        }
      }
      return {
        id: p.id,
        rect: { ...p.rect },
        z: p.z,
        seasonCrop: { ...p.seasonCrop },
        mixedLightWarning: p.mixedLightWarning,
        plantedTiles,
        matureTiles,
      };
    });
  }

  serialize(): { nextPlotId: number; plots: FarmPlot[]; lastSeason: SeasonName } {
    return {
      nextPlotId: this.nextPlotId,
      lastSeason: this.lastSeason,
      plots: Array.from(this.plots.values()).map((p) => ({
        ...p,
        rect: { ...p.rect },
        seasonCrop: { ...p.seasonCrop },
        tiles: p.tiles.map((t) => ({ ...t })),
      })),
    };
  }

  restore(data?: { nextPlotId?: number; plots?: FarmPlot[]; lastSeason?: SeasonName }): void {
    this.clear();
    if (!data) return;
    if (typeof data.nextPlotId === 'number') this.nextPlotId = data.nextPlotId;
    if (data.lastSeason) this.lastSeason = data.lastSeason;
    if (Array.isArray(data.plots)) {
      for (const p of data.plots) {
        this.plots.set(p.id, {
          ...p,
          rect: { ...p.rect },
          seasonCrop: { ...p.seasonCrop },
          tiles: p.tiles.map((t) => ({ ...t })),
        });
      }
    }
  }
}
