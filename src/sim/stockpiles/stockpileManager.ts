import {
  ContainerKind,
  ItemKind,
  ItemQuality,
  type ItemQualityValue,
  MAP_HEIGHT,
  MAP_WIDTH,
  OVERLAY_STOCKPILE_BASE,
  SLICE_TILES,
  STOCKPILE_ALL_MASK,
  STOCKPILE_CATEGORY_NAMES,
  SpriteId,
  StockpileCategory,
  type StockpileCategoryValue,
  TileFlag,
  TileShape,
} from '../../shared/constants';
import type { StockpileZoneSummary, TileRect } from '../../shared/types';
import type { ItemRecord, ItemStore } from '../items/itemStore';
import type { RegionGraph } from '../path/regionGraph';
import type { WorldGrid } from '../world/WorldGrid';
import { isWalkable, type MarkDirtyFn } from '../world/geometry';

export interface StockpileZone {
  id: number;
  name: string;
  rect: TileRect;
  z: number;
  categoriesMask: number;
  minQuality: ItemQualityValue;
  maxCasks: number;
  maxCrates: number;
  allowAnywhere: boolean;
  giveWorkshopIds: number[];
  takeFromIds: number[];
  tiles: number[];
}

export function categoriesMaskForSubTool(subTool?: string): number {
  switch (subTool) {
    case 'food':
      return 1 << StockpileCategory.FOOD;
    case 'wood':
      return 1 << StockpileCategory.WOOD;
    case 'stone':
      return 1 << StockpileCategory.STONE;
    case 'ore':
      return (1 << StockpileCategory.STONE) | (1 << StockpileCategory.BARS_BLOCKS);
    case 'goods':
      return (
        (1 << StockpileCategory.FINISHED_GOODS) |
        (1 << StockpileCategory.GEMS) |
        (1 << StockpileCategory.FURNITURE)
      );
    case 'refuse':
      return 1 << StockpileCategory.REFUSE_CORPSES;
    default:
      return STOCKPILE_ALL_MASK;
  }
}

export function primaryCategoryFromMask(mask: number): StockpileCategoryValue {
  for (let c = 0; c < 13; c++) {
    if ((mask & (1 << c)) !== 0) {
      return c as StockpileCategoryValue;
    }
  }
  return StockpileCategory.STONE;
}

export function overlayIdForStockpileMask(mask: number): number {
  if (mask === (1 << StockpileCategory.WOOD)) return SpriteId.STOCKPILE_WOOD;
  if (mask === (1 << StockpileCategory.FOOD)) return SpriteId.STOCKPILE_FOOD;
  if (mask === (1 << StockpileCategory.STONE)) return SpriteId.STOCKPILE_STONE;
  return OVERLAY_STOCKPILE_BASE + primaryCategoryFromMask(mask);
}

export function isHeavyItem(item: ItemRecord): boolean {
  return (
    item.kind === ItemKind.BOULDER ||
    item.kind === ItemKind.LOG ||
    item.kind === ItemKind.ORE
  );
}

export class StockpileManager {
  private nextZoneId = 1;
  private zones = new Map<number, StockpileZone>();
  private tileToZone = new Map<number, number>();
  private miasmaMap = new Map<number, number>();
  private reservedSlots = new Map<number, number>(); // tileIdx -> jobId

  clear(): void {
    this.nextZoneId = 1;
    this.zones.clear();
    this.tileToZone.clear();
    this.miasmaMap.clear();
    this.reservedSlots.clear();
  }

  getZones(): StockpileZone[] {
    return Array.from(this.zones.values());
  }

  getZone(zoneId: number): StockpileZone | undefined {
    return this.zones.get(zoneId);
  }

  getZoneAt(x: number, y: number, z: number): StockpileZone | undefined {
    const idx = z * SLICE_TILES + y * MAP_WIDTH + x;
    const zId = this.tileToZone.get(idx);
    return zId !== undefined ? this.zones.get(zId) : undefined;
  }

  getMiasmaLevel(x: number, y: number, z: number): number {
    const idx = z * SLICE_TILES + y * MAP_WIDTH + x;
    return this.miasmaMap.get(idx) ?? 0;
  }

  getMiasmaTileCount(): number {
    return this.miasmaMap.size;
  }

  createOrReplaceZone(
    grid: WorldGrid,
    rect: TileRect,
    z: number,
    subTool?: string,
    markDirty?: MarkDirtyFn
  ): StockpileZone | null {
    const x0 = Math.max(0, Math.min(MAP_WIDTH - 1, Math.min(rect.x0, rect.x1)));
    const x1 = Math.max(0, Math.min(MAP_WIDTH - 1, Math.max(rect.x0, rect.x1)));
    const y0 = Math.max(0, Math.min(MAP_HEIGHT - 1, Math.min(rect.y0, rect.y1)));
    const y1 = Math.max(0, Math.min(MAP_HEIGHT - 1, Math.max(rect.y0, rect.y1)));

    const tiles: number[] = [];
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        if (!isWalkable(grid, x, y, z)) continue;
        tiles.push(grid.index(x, y, z));
      }
    }
    if (tiles.length === 0) return null;

    // Remove overlapping tiles from existing zones
    for (const tIdx of tiles) {
      const prevZoneId = this.tileToZone.get(tIdx);
      if (prevZoneId !== undefined) {
        const prevZone = this.zones.get(prevZoneId);
        if (prevZone) {
          prevZone.tiles = prevZone.tiles.filter((id) => id !== tIdx);
          if (prevZone.tiles.length === 0) {
            this.zones.delete(prevZoneId);
          }
        }
        this.tileToZone.delete(tIdx);
      }
    }

    const mask = categoriesMaskForSubTool(subTool);
    const catName =
      mask === STOCKPILE_ALL_MASK
        ? 'All Goods'
        : STOCKPILE_CATEGORY_NAMES[primaryCategoryFromMask(mask)];
    const id = this.nextZoneId++;
    const zone: StockpileZone = {
      id,
      name: `${catName} Stockpile #${id}`,
      rect: { x0, y0, x1, y1 },
      z,
      categoriesMask: mask,
      minQuality: ItemQuality.PLAIN,
      maxCasks: 4,
      maxCrates: 4,
      allowAnywhere: mask === STOCKPILE_ALL_MASK,
      giveWorkshopIds: [],
      takeFromIds: [],
      tiles,
    };

    this.zones.set(id, zone);
    for (const tIdx of tiles) {
      this.tileToZone.set(tIdx, id);
      const rem = tIdx % SLICE_TILES;
      const ty = Math.floor(rem / MAP_WIDTH);
      const tx = rem % MAP_WIDTH;
      markDirty?.(tx, ty, z);
    }

    return zone;
  }

  deleteZonesInRect(
    rect: TileRect,
    z: number,
    markDirty?: MarkDirtyFn
  ): number {
    const x0 = Math.max(0, Math.min(MAP_WIDTH - 1, Math.min(rect.x0, rect.x1)));
    const x1 = Math.max(0, Math.min(MAP_WIDTH - 1, Math.max(rect.x0, rect.x1)));
    const y0 = Math.max(0, Math.min(MAP_HEIGHT - 1, Math.min(rect.y0, rect.y1)));
    const y1 = Math.max(0, Math.min(MAP_HEIGHT - 1, Math.max(rect.y0, rect.y1)));

    const touched = new Set<number>();
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const idx = z * SLICE_TILES + y * MAP_WIDTH + x;
        const zId = this.tileToZone.get(idx);
        if (zId !== undefined) touched.add(zId);
      }
    }

    let removed = 0;
    for (const zId of touched) {
      if (this.deleteZone(zId, markDirty)) removed++;
    }
    return removed;
  }

  deleteZone(zoneId: number, markDirty?: MarkDirtyFn): boolean {
    const zone = this.zones.get(zoneId);
    if (!zone) return false;
    for (const tIdx of zone.tiles) {
      this.tileToZone.delete(tIdx);
      this.reservedSlots.delete(tIdx);
      const rem = tIdx % SLICE_TILES;
      const ty = Math.floor(rem / MAP_WIDTH);
      const tx = rem % MAP_WIDTH;
      markDirty?.(tx, ty, zone.z);
    }
    this.zones.delete(zoneId);
    return true;
  }

  updateFilter(
    zoneId: number,
    patch: {
      categoriesMask?: number;
      minQuality?: number;
      maxCasks?: number;
      maxCrates?: number;
      allowAnywhere?: boolean;
      giveWorkshopIds?: number[];
      takeFromIds?: number[];
    },
    markDirty?: MarkDirtyFn
  ): boolean {
    const zone = this.zones.get(zoneId);
    if (!zone) return false;
    if (patch.categoriesMask !== undefined) {
      zone.categoriesMask = patch.categoriesMask & STOCKPILE_ALL_MASK;
    }
    if (patch.minQuality !== undefined) {
      zone.minQuality = Math.max(
        ItemQuality.PLAIN,
        Math.min(ItemQuality.RELIC, patch.minQuality)
      ) as ItemQualityValue;
    }
    if (patch.maxCasks !== undefined) {
      zone.maxCasks = Math.max(0, Math.floor(patch.maxCasks));
    }
    if (patch.maxCrates !== undefined) {
      zone.maxCrates = Math.max(0, Math.floor(patch.maxCrates));
    }
    if (patch.allowAnywhere !== undefined) {
      zone.allowAnywhere = patch.allowAnywhere;
    }
    if (patch.giveWorkshopIds !== undefined) {
      zone.giveWorkshopIds = [...patch.giveWorkshopIds];
    }
    if (patch.takeFromIds !== undefined) {
      zone.takeFromIds = [...patch.takeFromIds];
    }

    for (const tIdx of zone.tiles) {
      const rem = tIdx % SLICE_TILES;
      const ty = Math.floor(rem / MAP_WIDTH);
      const tx = rem % MAP_WIDTH;
      markDirty?.(tx, ty, zone.z);
    }
    return true;
  }

  acceptsItem(zone: StockpileZone, item: ItemRecord): boolean {
    if (item.forbidden) return false;
    if ((zone.categoriesMask & (1 << item.category)) === 0) return false;
    if (item.quality < zone.minQuality) return false;
    return true;
  }

  zoneHasHandcart(zone: StockpileZone, itemStore: ItemStore): boolean {
    for (const tIdx of zone.tiles) {
      const rem = tIdx % SLICE_TILES;
      const ty = Math.floor(rem / MAP_WIDTH);
      const tx = rem % MAP_WIDTH;
      const items = itemStore.getItemsAt(tx, ty, zone.z);
      if (items.some((i) => i.containerKind === ContainerKind.HANDCART)) {
        return true;
      }
    }
    return false;
  }

  isItemStoredInMatchingZone(_itemStore: ItemStore, item: ItemRecord): boolean {
    const zone = this.getZoneAt(item.x, item.y, item.z);
    if (!zone) return false;
    return this.acceptsItem(zone, item);
  }

  reserveSlot(tileIdx: number, jobId: number): boolean {
    const existing = this.reservedSlots.get(tileIdx);
    if (existing !== undefined && existing !== jobId) return false;
    this.reservedSlots.set(tileIdx, jobId);
    return true;
  }

  releaseSlotByJob(jobId: number): void {
    for (const [tIdx, jId] of this.reservedSlots.entries()) {
      if (jId === jobId) {
        this.reservedSlots.delete(tIdx);
      }
    }
  }

  private countZoneContainers(
    zone: StockpileZone,
    itemStore: ItemStore
  ): { casks: number; crates: number } {
    let casks = 0;
    let crates = 0;
    for (const tIdx of zone.tiles) {
      const rem = tIdx % SLICE_TILES;
      const ty = Math.floor(rem / MAP_WIDTH);
      const tx = rem % MAP_WIDTH;
      for (const it of itemStore.getItemsAt(tx, ty, zone.z)) {
        if (it.kind === ItemKind.CONTAINER) {
          if (it.containerKind === ContainerKind.CASK || it.containerKind === ContainerKind.VAT) {
            casks++;
          } else if (it.containerKind === ContainerKind.CRATE) {
            crates++;
          }
        }
      }
    }
    return { casks, crates };
  }

  findDestinationForItem(
    grid: WorldGrid,
    itemStore: ItemStore,
    item: ItemRecord,
    regionGraph?: RegionGraph,
    fromCoord?: { x: number; y: number; z: number }
  ): { zoneId: number; x: number; y: number; z: number; tileIdx: number; containerId?: number } | null {
    for (const zone of this.zones.values()) {
      if (!this.acceptsItem(zone, item)) continue;

      // Respect container caps for containers themselves
      if (item.kind === ItemKind.CONTAINER) {
        const counts = this.countZoneContainers(zone, itemStore);
        if (
          (item.containerKind === ContainerKind.CASK || item.containerKind === ContainerKind.VAT) &&
          counts.casks >= zone.maxCasks
        ) {
          continue;
        }
        if (item.containerKind === ContainerKind.CRATE && counts.crates >= zone.maxCrates) {
          continue;
        }
      }

      // First pass: look for a matching container with free capacity in this zone
      for (const tIdx of zone.tiles) {
        if (this.reservedSlots.has(tIdx)) continue;
        const rem = tIdx % SLICE_TILES;
        const ty = Math.floor(rem / MAP_WIDTH);
        const tx = rem % MAP_WIDTH;
        if (fromCoord && regionGraph && !regionGraph.areConnected(grid, fromCoord.x, fromCoord.y, fromCoord.z, tx, ty, zone.z)) {
          continue;
        }
        const atTile = itemStore.getItemsAt(tx, ty, zone.z);
        const container = atTile.find((c) => c.kind === ItemKind.CONTAINER);
        if (container && this.canContainerHold(container, item, atTile)) {
          return {
            zoneId: zone.id,
            x: tx,
            y: ty,
            z: zone.z,
            tileIdx: tIdx,
            containerId: container.id,
          };
        }
      }

      // Second pass: empty tile in zone
      for (const tIdx of zone.tiles) {
        if (this.reservedSlots.has(tIdx)) continue;
        const rem = tIdx % SLICE_TILES;
        const ty = Math.floor(rem / MAP_WIDTH);
        const tx = rem % MAP_WIDTH;
        if (fromCoord && regionGraph && !regionGraph.areConnected(grid, fromCoord.x, fromCoord.y, fromCoord.z, tx, ty, zone.z)) {
          continue;
        }
        const atTile = itemStore.getItemsAt(tx, ty, zone.z);
        if (atTile.length === 0) {
          return { zoneId: zone.id, x: tx, y: ty, z: zone.z, tileIdx: tIdx };
        }
      }
    }
    return null;
  }

  private canContainerHold(
    container: ItemRecord,
    item: ItemRecord,
    tileItems: ItemRecord[]
  ): boolean {
    if (item.kind === ItemKind.CONTAINER || isHeavyItem(item)) return false;
    const contents = tileItems.filter((i) => i.containerId === container.id);

    if (
      container.containerKind === ContainerKind.CASK ||
      container.containerKind === ContainerKind.VAT
    ) {
      if (item.kind === ItemKind.DRINK) {
        return contents.length === 0;
      }
      if (item.kind === ItemKind.FOOD || item.kind === ItemKind.SEED) {
        const units = contents.reduce((acc, c) => acc + c.stackCount, 0);
        return units + item.stackCount <= 60;
      }
      return false;
    }

    if (container.containerKind === ContainerKind.CRATE) {
      if (
        item.category === StockpileCategory.FINISHED_GOODS ||
        item.category === StockpileCategory.GEMS ||
        item.category === StockpileCategory.AMMO ||
        item.category === StockpileCategory.CLOTH_THREAD ||
        item.category === StockpileCategory.LEATHER ||
        item.category === StockpileCategory.WEAPONS ||
        item.category === StockpileCategory.ARMOR
      ) {
        return contents.length < 20;
      }
      return false;
    }

    if (container.containerKind === ContainerKind.SACK) {
      return item.kind === ItemKind.SEED && contents.length < 20;
    }

    return false;
  }

  /**
   * Indoor (OUTSIDE === 0) spoiling refuse/corpses emit miasma (120-tick lifetime,
   * 3-tile spread blocked by closed DOOR_WOOD / WALL / TREE_TRUNK / FORTIFICATION).
   */
  updateMiasma(
    grid: WorldGrid,
    items: readonly ItemRecord[],
    tick: number,
    markDirty?: MarkDirtyFn
  ): void {
    // Decay existing miasma
    for (const [idx, ttl] of Array.from(this.miasmaMap.entries())) {
      if (ttl <= 1) {
        this.miasmaMap.delete(idx);
        const z = Math.floor(idx / SLICE_TILES);
        const rem = idx % SLICE_TILES;
        const y = Math.floor(rem / MAP_WIDTH);
        const x = rem % MAP_WIDTH;
        markDirty?.(x, y, z);
      } else {
        this.miasmaMap.set(idx, ttl - 1);
      }
    }

    // Emit from indoor spoiling refuse/corpses
    for (const item of items) {
      if (item.spoilTicks !== undefined && item.spoilTicks > 0) {
        item.spoilTicks -= 1;
      }
      const isSpoilingRefuse =
        item.kind === ItemKind.REFUSE ||
        item.kind === ItemKind.CORPSE ||
        (item.spoilTicks !== undefined && item.spoilTicks <= 0);

      if (!isSpoilingRefuse) continue;
      if (!grid.inBounds(item.x, item.y, item.z)) continue;

      const originIdx = grid.index(item.x, item.y, item.z);
      if ((grid.flags[originIdx] & TileFlag.OUTSIDE) !== 0) continue;

      if (tick % 10 !== 0 && this.miasmaMap.has(originIdx)) continue;

      // 3-tile BFS spread on same z-level
      const queue: Array<{ x: number; y: number; dist: number }> = [
        { x: item.x, y: item.y, dist: 0 },
      ];
      const visited = new Set<number>([originIdx]);
      let head = 0;

      while (head < queue.length) {
        const cur = queue[head++];
        const curIdx = grid.index(cur.x, cur.y, item.z);
        const prevTtl = this.miasmaMap.get(curIdx) ?? 0;
        if (prevTtl < 120) {
          this.miasmaMap.set(curIdx, 120);
          if (prevTtl === 0) markDirty?.(cur.x, cur.y, item.z);
        }

        if (cur.dist >= 3) continue;

        const dirs: ReadonlyArray<[number, number]> = [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ];
        for (const [dx, dy] of dirs) {
          const nx = cur.x + dx;
          const ny = cur.y + dy;
          if (!grid.inBounds(nx, ny, item.z)) continue;
          const nIdx = grid.index(nx, ny, item.z);
          if (visited.has(nIdx)) continue;
          if ((grid.flags[nIdx] & TileFlag.OUTSIDE) !== 0) continue;

          const shape = grid.shape[nIdx];
          if (
            shape === TileShape.WALL ||
            shape === TileShape.TREE_TRUNK ||
            shape === TileShape.FORTIFICATION ||
            grid.overlay[nIdx] === SpriteId.DOOR_WOOD
          ) {
            continue;
          }

          visited.add(nIdx);
          queue.push({ x: nx, y: ny, dist: cur.dist + 1 });
        }
      }
    }
  }

  toSummaries(itemStore: ItemStore): StockpileZoneSummary[] {
    const out: StockpileZoneSummary[] = [];
    for (const zone of this.zones.values()) {
      let usedTiles = 0;
      let itemCount = 0;
      for (const tIdx of zone.tiles) {
        const rem = tIdx % SLICE_TILES;
        const ty = Math.floor(rem / MAP_WIDTH);
        const tx = rem % MAP_WIDTH;
        const items = itemStore.getItemsAt(tx, ty, zone.z);
        if (items.length > 0) {
          usedTiles++;
          itemCount += items.length;
        }
      }
      out.push({
        id: zone.id,
        name: zone.name,
        rect: { ...zone.rect },
        z: zone.z,
        categoriesMask: zone.categoriesMask,
        minQuality: zone.minQuality,
        maxCasks: zone.maxCasks,
        maxCrates: zone.maxCrates,
        allowAnywhere: zone.allowAnywhere,
        giveWorkshopIds: [...zone.giveWorkshopIds],
        takeFromIds: [...zone.takeFromIds],
        tileCount: zone.tiles.length,
        usedTiles,
        itemCount,
      });
    }
    return out;
  }

  serialize(): {
    nextZoneId: number;
    zones: StockpileZone[];
    miasma: Array<[number, number]>;
  } {
    return {
      nextZoneId: this.nextZoneId,
      zones: Array.from(this.zones.values()).map((z) => ({
        ...z,
        rect: { ...z.rect },
        giveWorkshopIds: [...z.giveWorkshopIds],
        takeFromIds: [...z.takeFromIds],
        tiles: [...z.tiles],
      })),
      miasma: Array.from(this.miasmaMap.entries()),
    };
  }

  restore(data?: {
    nextZoneId?: number;
    zones?: StockpileZone[];
    miasma?: Array<[number, number]>;
  }): void {
    this.clear();
    if (!data) return;
    if (typeof data.nextZoneId === 'number' && data.nextZoneId >= 1) {
      this.nextZoneId = data.nextZoneId;
    }
    if (Array.isArray(data.zones)) {
      for (const z of data.zones) {
        const copy: StockpileZone = {
          ...z,
          rect: { ...z.rect },
          giveWorkshopIds: [...(z.giveWorkshopIds ?? [])],
          takeFromIds: [...(z.takeFromIds ?? [])],
          tiles: [...(z.tiles ?? [])],
        };
        this.zones.set(copy.id, copy);
        for (const tIdx of copy.tiles) {
          this.tileToZone.set(tIdx, copy.id);
        }
        if (copy.id >= this.nextZoneId) {
          this.nextZoneId = copy.id + 1;
        }
      }
    }
    if (Array.isArray(data.miasma)) {
      for (const [idx, ttl] of data.miasma) {
        if (ttl > 0) this.miasmaMap.set(idx, ttl);
      }
    }
  }
}
