import {
  FURNITURE_KINDS,
  FURNITURE_META,
  type FurnitureKind,
  ItemKind,
  ItemQuality,
  type ItemQualityValue,
  MAP_HEIGHT,
  MAP_WIDTH,
  MaterialId,
  OVERLAY_FURNITURE_BASE,
  OVERLAY_ZONE_BASE,
  OVERLAY_ZONE_V2_BASE,
  type RoomGradeName,
  SpriteId,
  StockpileCategory,
  TileFlag,
  TileShape,
  ZONE_KINDS,
  ZONE_LABELS,
  type ZoneKind,
  getRoomGrade,
} from '../../shared/constants';
import type { RoomZoneSummary, TileRect } from '../../shared/types';
import type { ItemRecord, ItemStore } from '../items/itemStore';
import { getItemValueMk } from '../workshops/skillQuality';
import {
  type MarkDirtyFn,
  isSolidBlockingShape,
  isWalkable as isTileWalkable,
} from '../world/geometry';
import type { WorldGrid } from '../world/WorldGrid';

export interface FurnitureInstance {
  id: number;
  kind: FurnitureKind;
  x: number;
  y: number;
  z: number;
  installed: boolean;
  reservedItemId?: number;
  assignedWorkerId?: number;
  installProgress: number;
  quality: ItemQualityValue;
  valueMk: number;
  blocksMovement: boolean;
}

export interface RoomZone {
  id: number;
  kind: ZoneKind;
  label: string;
  rect: TileRect;
  z: number;
  tiles: number[];
  enclosed: boolean;
  overlapped: boolean;
  score: number;
  grade: RoomGradeName;
  ownerUnitId?: number;
  ownerName?: string;
  openToVisitors?: boolean;
  missingFurniture?: string[];
}

const NON_ENCLOSED_ZONES = new Set<ZoneKind>(['gather_zone', 'safe_zone', 'farm_plot']);
const COMMUNITY_VISITOR_ZONES = new Set<ZoneKind>(['tavern', 'temple', 'guildhall']);

const ZONE_REQUIRED_FURNITURE: Partial<Record<ZoneKind, readonly FurnitureKind[]>> = {
  tavern: ['table', 'seat'],
  temple: ['altar'],
  guildhall: ['table', 'seat'],
  office: ['table', 'seat'],
  guardroom: ['cell_cage'],
};

export function isFurnitureKind(kind: string): kind is FurnitureKind {
  return (FURNITURE_KINDS as readonly string[]).includes(kind);
}

export class RoomManager {
  private nextFurnitureId = 1;
  private nextZoneId = 1;
  private furniture = new Map<number, FurnitureInstance>();
  private zones = new Map<number, RoomZone>();

  clear(): void {
    this.nextFurnitureId = 1;
    this.nextZoneId = 1;
    this.furniture.clear();
    this.zones.clear();
  }

  getFurniture(): FurnitureInstance[] {
    return Array.from(this.furniture.values());
  }

  getFurnitureAt(x: number, y: number, z: number): FurnitureInstance | undefined {
    for (const f of this.furniture.values()) {
      if (f.x === x && f.y === y && f.z === z) return f;
    }
    return undefined;
  }

  isBlockedTile(x: number, y: number, z: number): boolean {
    const f = this.getFurnitureAt(x, y, z);
    return f !== undefined && f.installed && f.blocksMovement;
  }

  placeFurnitureBlueprint(
    grid: WorldGrid,
    kind: FurnitureKind,
    x: number,
    y: number,
    z: number,
    markDirty?: MarkDirtyFn
  ): FurnitureInstance | null {
    if (!grid.inBounds(x, y, z)) return null;
    if (!isTileWalkable(grid, x, y, z)) return null;
    if (this.getFurnitureAt(x, y, z)) return null;

    const meta = FURNITURE_META[kind];
    const inst: FurnitureInstance = {
      id: this.nextFurnitureId++,
      kind,
      x,
      y,
      z,
      installed: false,
      installProgress: 0,
      quality: ItemQuality.PLAIN,
      valueMk: meta.baseValue,
      blocksMovement: meta.blocksMovement,
    };
    this.furniture.set(inst.id, inst);

    const idx = grid.index(x, y, z);
    grid.overlay[idx] = OVERLAY_FURNITURE_BASE + meta.index;
    markDirty?.(x, y, z);

    return inst;
  }

  deconstructFurnitureAt(
    grid: WorldGrid,
    itemStore: ItemStore,
    x: number,
    y: number,
    z: number,
    markDirty?: MarkDirtyFn
  ): boolean {
    const f = this.getFurnitureAt(x, y, z);
    if (!f) return false;

    if (f.reservedItemId !== undefined) {
      itemStore.releaseItem(f.reservedItemId);
    }

    if (f.installed) {
      const meta = FURNITURE_META[f.kind];
      itemStore.spawnItem({
        kind: ItemKind.FURNITURE,
        category: StockpileCategory.FURNITURE,
        materialId: MaterialId.TIMBER_PLANK,
        label: meta.label,
        x,
        y,
        z,
        stackCount: 1,
        quality: f.quality,
      });
    }

    this.furniture.delete(f.id);
    const idx = grid.index(x, y, z);
    grid.overlay[idx] = 0;
    markDirty?.(x, y, z);
    this.recomputeAllZones(grid);
    return true;
  }

  findPendingFurnitureInstall(
    itemStore: ItemStore,
    workerId: number
  ): { furniture: FurnitureInstance; item: ItemRecord } | null {
    for (const f of this.furniture.values()) {
      if (f.installed) continue;
      if (f.assignedWorkerId !== undefined && f.assignedWorkerId !== workerId) continue;

      if (f.reservedItemId !== undefined) {
        const reserved = itemStore.getItem(f.reservedItemId);
        if (reserved && !reserved.forbidden) {
          return { furniture: f, item: reserved };
        }
        f.reservedItemId = undefined;
      }

      const meta = FURNITURE_META[f.kind];
      const match = itemStore.getAllItems().find((it) => {
        if (it.forbidden || it.reservedByJobId !== undefined) return false;
        if (it.kind !== ItemKind.FURNITURE && !(f.kind === 'anvil' && it.kind === ItemKind.TOOL)) {
          return false;
        }
        const lower = it.label.toLowerCase();
        return (
          lower.includes(meta.label.toLowerCase()) ||
          lower.includes(f.kind.replace('_', ' '))
        );
      });

      if (match) {
        return { furniture: f, item: match };
      }
    }
    return null;
  }

  stepFurnitureInstall(
    grid: WorldGrid,
    f: FurnitureInstance,
    item: ItemRecord,
    workerId: number,
    itemStore: ItemStore
  ): 'working' | 'completed' {
    f.assignedWorkerId = workerId;
    f.reservedItemId = item.id;
    f.installProgress += 1;

    if (f.installProgress < 10) {
      return 'working';
    }

    const meta = FURNITURE_META[f.kind];
    f.installed = true;
    f.quality = item.quality;
    f.valueMk = getItemValueMk(meta.baseValue, item.quality);
    f.assignedWorkerId = undefined;
    f.reservedItemId = undefined;

    if (item.stackCount > 1) {
      item.stackCount -= 1;
    } else {
      itemStore.removeItem(item.id);
    }

    this.recomputeAllZones(grid);
    return 'completed';
  }

  getZones(): RoomZone[] {
    return Array.from(this.zones.values());
  }

  getZone(id: number): RoomZone | undefined {
    return this.zones.get(id);
  }

  getZoneAt(x: number, y: number, z: number): RoomZone | undefined {
    const idx = z * MAP_WIDTH * MAP_HEIGHT + y * MAP_WIDTH + x;
    for (const zone of this.zones.values()) {
      if (zone.z === z && zone.tiles.includes(idx)) {
        return zone;
      }
    }
    return undefined;
  }

  createZone(
    grid: WorldGrid,
    kind: ZoneKind,
    rect: TileRect,
    z: number,
    markDirty?: MarkDirtyFn
  ): RoomZone | null {
    const x0 = Math.max(0, Math.min(MAP_WIDTH - 1, Math.min(rect.x0, rect.x1)));
    const x1 = Math.max(0, Math.min(MAP_WIDTH - 1, Math.max(rect.x0, rect.x1)));
    const y0 = Math.max(0, Math.min(MAP_HEIGHT - 1, Math.min(rect.y0, rect.y1)));
    const y1 = Math.max(0, Math.min(MAP_HEIGHT - 1, Math.max(rect.y0, rect.y1)));

    const tiles: number[] = [];
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        if (isTileWalkable(grid, x, y, z) || NON_ENCLOSED_ZONES.has(kind)) {
          tiles.push(grid.index(x, y, z));
        }
      }
    }

    if (tiles.length === 0) return null;

    const kindIdx = ZONE_KINDS.indexOf(kind);
    const zoneOverlay =
      kindIdx >= 10
        ? OVERLAY_ZONE_V2_BASE + (kindIdx - 10)
        : OVERLAY_ZONE_BASE + (kindIdx >= 0 ? kindIdx : 0);

    for (const tIdx of tiles) {
      if (grid.overlay[tIdx] === 0) {
        grid.overlay[tIdx] = zoneOverlay;
      }
      const lx = tIdx % MAP_WIDTH;
      const ly = Math.floor((tIdx % (MAP_WIDTH * MAP_HEIGHT)) / MAP_WIDTH);
      markDirty?.(lx, ly, z);
    }

    const zone: RoomZone = {
      id: this.nextZoneId++,
      kind,
      label: ZONE_LABELS[kind] ?? kind,
      rect: { x0, y0, x1, y1 },
      z,
      tiles,
      enclosed: false,
      overlapped: false,
      score: 0,
      grade: 'Sparse',
      openToVisitors: false,
      missingFurniture: [],
    };
    this.zones.set(zone.id, zone);
    this.recomputeAllZones(grid, z);
    return zone;
  }

  deleteZone(
    grid: WorldGrid,
    zoneId: number,
    markDirty?: MarkDirtyFn
  ): boolean {
    const zone = this.zones.get(zoneId);
    if (!zone) return false;
    this.zones.delete(zoneId);

    for (const tIdx of zone.tiles) {
      const base = grid.overlay[tIdx] & 0x01ff;
      if (
        (base >= OVERLAY_ZONE_BASE && base < OVERLAY_ZONE_BASE + 10) ||
        (base >= OVERLAY_ZONE_V2_BASE && base < OVERLAY_ZONE_V2_BASE + 10)
      ) {
        grid.overlay[tIdx] = 0;
        const lx = tIdx % MAP_WIDTH;
        const ly = Math.floor((tIdx % (MAP_WIDTH * MAP_HEIGHT)) / MAP_WIDTH);
        markDirty?.(lx, ly, zone.z);
      }
    }
    this.recomputeAllZones(grid, zone.z);
    return true;
  }

  assignOwner(zoneId: number, unitId: number | null, ownerName?: string): boolean {
    const zone = this.zones.get(zoneId);
    if (!zone) return false;
    if (unitId === null) {
      zone.ownerUnitId = undefined;
      zone.ownerName = undefined;
    } else {
      zone.ownerUnitId = unitId;
      zone.ownerName = ownerName;
    }
    return true;
  }

  setZoneVisitorOpen(zoneId: number, open: boolean): boolean {
    const zone = this.zones.get(zoneId);
    if (!zone || !COMMUNITY_VISITOR_ZONES.has(zone.kind)) return false;
    zone.openToVisitors = open;
    return true;
  }

  getMissingFurnitureForZone(zone: RoomZone): string[] {
    const required = ZONE_REQUIRED_FURNITURE[zone.kind];
    if (!required || required.length === 0) return [];
    const tileSet = new Set(zone.tiles);
    const installedKinds = new Set<FurnitureKind>();
    for (const f of this.furniture.values()) {
      if (!f.installed || f.z !== zone.z) continue;
      const fIdx = f.z * MAP_WIDTH * MAP_HEIGHT + f.y * MAP_WIDTH + f.x;
      if (tileSet.has(fIdx)) {
        installedKinds.add(f.kind);
      }
    }
    const missing: string[] = [];
    for (const kind of required) {
      if (!installedKinds.has(kind)) {
        missing.push(FURNITURE_META[kind].label);
      }
    }
    return missing;
  }

  findPreferredSocialZone(
    purpose: 'drink' | 'socialize' | 'pray' | 'study' = 'socialize'
  ): RoomZone | undefined {
    const all = Array.from(this.zones.values());
    const pickBest = (kind: ZoneKind): RoomZone | undefined => {
      const matching = all.filter((z) => z.kind === kind && z.tiles.length > 0);
      if (matching.length === 0) return undefined;
      matching.sort((a, b) => b.score - a.score || a.id - b.id);
      return matching[0];
    };

    if (purpose === 'pray') {
      return pickBest('temple');
    }
    if (purpose === 'study') {
      return pickBest('guildhall') ?? pickBest('meeting_hall');
    }
    if (purpose === 'drink') {
      return pickBest('tavern') ?? pickBest('dining_hall') ?? pickBest('meeting_hall');
    }
    // 'socialize': prefer tavern over meeting_hall
    return pickBest('tavern') ?? pickBest('meeting_hall') ?? pickBest('dining_hall');
  }

  private isRoomBoundaryTile(grid: WorldGrid, x: number, y: number, z: number): boolean {
    if (!grid.inBounds(x, y, z)) return true;
    const idx = grid.index(x, y, z);
    const shape = grid.shape[idx];
    if (isSolidBlockingShape(shape)) return true;
    const baseOverlay = grid.overlay[idx] & 0x01ff;
    if (baseOverlay === SpriteId.DOOR_WOOD) return true;
    const furn = this.getFurnitureAt(x, y, z);
    if (furn && furn.kind === 'doorway') return true;
    return false;
  }

  /**
   * Bounded flood fill from zone tiles on `zone.z`.
   * Walls, trees, fortifications, and doorways act as boundaries.
   */
  checkEnclosed(grid: WorldGrid, zone: RoomZone): boolean {
    if (NON_ENCLOSED_ZONES.has(zone.kind)) return false;
    if (zone.tiles.length === 0) return false;

    const visited = new Set<number>();
    const queue: number[] = [];

    for (const tIdx of zone.tiles) {
      const lx = tIdx % MAP_WIDTH;
      const ly = Math.floor((tIdx % (MAP_WIDTH * MAP_HEIGHT)) / MAP_WIDTH);
      if (!this.isRoomBoundaryTile(grid, lx, ly, zone.z)) {
        visited.add(tIdx);
        queue.push(tIdx);
      }
    }

    if (queue.length === 0) return false;

    const MAX_FILL = 512;
    const dirs: ReadonlyArray<[number, number]> = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ];

    let head = 0;
    while (head < queue.length) {
      if (visited.size > MAX_FILL) return false;
      const cur = queue[head++];
      const cx = cur % MAP_WIDTH;
      const cy = Math.floor((cur % (MAP_WIDTH * MAP_HEIGHT)) / MAP_WIDTH);

      if (cx === 0 || cy === 0 || cx === MAP_WIDTH - 1 || cy === MAP_HEIGHT - 1) {
        return false;
      }

      for (const [dx, dy] of dirs) {
        const nx = cx + dx;
        const ny = cy + dy;
        if (!grid.inBounds(nx, ny, zone.z)) return false;
        if (this.isRoomBoundaryTile(grid, nx, ny, zone.z)) continue;
        const nIdx = grid.index(nx, ny, zone.z);
        if (!isTileWalkable(grid, nx, ny, zone.z)) continue;
        if (!visited.has(nIdx)) {
          visited.add(nIdx);
          queue.push(nIdx);
          if (visited.size > MAX_FILL) return false;
        }
      }
    }

    return true;
  }

  recomputeAllZones(grid: WorldGrid, onlyZ?: number): void {
    const tileCounts = new Map<number, number>();
    for (const z of this.zones.values()) {
      for (const tIdx of z.tiles) {
        tileCounts.set(tIdx, (tileCounts.get(tIdx) ?? 0) + 1);
      }
    }

    for (const zone of this.zones.values()) {
      if (onlyZ !== undefined && zone.z !== onlyZ) continue;

      zone.overlapped = zone.tiles.some((tIdx) => (tileCounts.get(tIdx) ?? 0) > 1);
      zone.enclosed = this.checkEnclosed(grid, zone);

      let floorValue = 0;
      const perimeterWalls = new Set<number>();
      for (const tIdx of zone.tiles) {
        const flags = grid.flags[tIdx];
        const shape = grid.shape[tIdx];
        let tileVal = shape === TileShape.CONSTRUCTED_FLOOR ? 3 : 1;
        if (flags & TileFlag.SMOOTHED) tileVal += 2;
        if (flags & TileFlag.ENGRAVED) tileVal += 4;
        floorValue += tileVal;

        const cx = tIdx % MAP_WIDTH;
        const cy = Math.floor((tIdx % (MAP_WIDTH * MAP_HEIGHT)) / MAP_WIDTH);
        for (const [dx, dy] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ] as const) {
          const nx = cx + dx;
          const ny = cy + dy;
          if (!grid.inBounds(nx, ny, zone.z)) continue;
          const nIdx = grid.index(nx, ny, zone.z);
          if (grid.shape[nIdx] === TileShape.WALL) {
            perimeterWalls.add(nIdx);
          }
        }
      }

      let enclosingWallValue = 0;
      for (const wIdx of perimeterWalls) {
        const wFlags = grid.flags[wIdx];
        let wVal = 2;
        if (wFlags & TileFlag.SMOOTHED) wVal += 2;
        if (wFlags & TileFlag.ENGRAVED) wVal += 4;
        enclosingWallValue += wVal;
      }

      let furnitureValue = 0;
      for (const f of this.furniture.values()) {
        if (!f.installed || f.z !== zone.z) continue;
        const fIdx = grid.index(f.x, f.y, f.z);
        if (zone.tiles.includes(fIdx)) {
          furnitureValue += f.valueMk;
        }
      }

      let rawScore = floorValue + enclosingWallValue + furnitureValue;
      if (zone.overlapped) {
        rawScore *= 0.25; // -75% overlap penalty
      }
      if (!NON_ENCLOSED_ZONES.has(zone.kind) && !zone.enclosed) {
        rawScore *= 0.5; // -50% unenclosed penalty
      }

      zone.score = Math.round(rawScore);
      zone.grade = getRoomGrade(zone.score);
      zone.missingFurniture = this.getMissingFurnitureForZone(zone);
    }
  }

  toZoneSummaries(): RoomZoneSummary[] {
    return Array.from(this.zones.values()).map((z) => ({
      id: z.id,
      kind: z.kind,
      label: z.label,
      rect: { ...z.rect },
      z: z.z,
      tileCount: z.tiles.length,
      enclosed: z.enclosed,
      overlapped: z.overlapped,
      score: z.score,
      grade: z.grade,
      ownerUnitId: z.ownerUnitId,
      ownerName: z.ownerName,
      openToVisitors: Boolean(z.openToVisitors),
      missingFurniture: z.missingFurniture ?? this.getMissingFurnitureForZone(z),
    }));
  }

  serialize(): {
    nextFurnitureId: number;
    nextZoneId: number;
    furniture: FurnitureInstance[];
    zones: RoomZone[];
  } {
    return {
      nextFurnitureId: this.nextFurnitureId,
      nextZoneId: this.nextZoneId,
      furniture: Array.from(this.furniture.values()).map((f) => ({ ...f })),
      zones: Array.from(this.zones.values()).map((z) => ({
        ...z,
        rect: { ...z.rect },
        tiles: [...z.tiles],
      })),
    };
  }

  restore(data?: {
    nextFurnitureId?: number;
    nextZoneId?: number;
    furniture?: FurnitureInstance[];
    zones?: RoomZone[];
  }): void {
    this.clear();
    if (!data) return;
    if (typeof data.nextFurnitureId === 'number') this.nextFurnitureId = data.nextFurnitureId;
    if (typeof data.nextZoneId === 'number') this.nextZoneId = data.nextZoneId;
    if (Array.isArray(data.furniture)) {
      for (const f of data.furniture) {
        this.furniture.set(f.id, { ...f });
      }
    }
    if (Array.isArray(data.zones)) {
      for (const z of data.zones) {
        this.zones.set(z.id, {
          ...z,
          rect: { ...z.rect },
          tiles: [...z.tiles],
        });
      }
    }
  }
}
