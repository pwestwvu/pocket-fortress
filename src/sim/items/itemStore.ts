import {
  ContainerKind,
  type ContainerKindValue,
  ItemKind,
  type ItemKindValue,
  ItemQuality,
  type ItemQualityValue,
  MAP_HEIGHT,
  MAP_WIDTH,
  MaterialId,
  QUALITY_VALUE_MULT,
  SLICE_TILES,
  StockpileCategory,
  type StockpileCategoryValue,
  getMaterialProperties,
} from '../../shared/constants';
import type { ItemSummary, SupplyItem } from '../../shared/types';
import type { WorldGrid } from '../world/WorldGrid';

export function getItemMaterialValueMk(
  item: Pick<ItemRecord, 'kind' | 'materialId' | 'quality' | 'stackCount'>
): number {
  const mat = getMaterialProperties(item.materialId);
  let kindBonus = 0;
  switch (item.kind) {
    case ItemKind.WEAPON:
    case ItemKind.ARMOR:
      kindBonus = 12;
      break;
    case ItemKind.FURNITURE:
    case ItemKind.TOOL:
      kindBonus = 8;
      break;
    case ItemKind.GEM:
      kindBonus = 10;
      break;
    case ItemKind.CONTAINER:
      kindBonus = 5;
      break;
    case ItemKind.AMMO:
      kindBonus = 1;
      break;
    default:
      kindBonus = 0;
      break;
  }
  const baseVal = Math.max(1, mat.valueMk + kindBonus);
  const qualMult = QUALITY_VALUE_MULT[item.quality] ?? 1.0;
  const unitVal = Math.max(1, Math.round(baseVal * qualMult));
  return unitVal * Math.max(1, item.stackCount);
}

export interface ItemRecord {
  id: number;
  kind: ItemKindValue;
  category: StockpileCategoryValue;
  materialId: number;
  label: string;
  x: number;
  y: number;
  z: number;
  stackCount: number;
  quality: ItemQualityValue;
  containerId?: number;
  containerKind?: ContainerKindValue;
  reservedByJobId?: number;
  forbidden: boolean;
  spoilTicks?: number;
  deceasedUnitId?: number;
}

export interface SpawnItemParams {
  kind: ItemKindValue;
  category?: StockpileCategoryValue;
  materialId: number;
  label: string;
  x: number;
  y: number;
  z: number;
  stackCount?: number;
  quality?: ItemQualityValue;
  containerId?: number;
  containerKind?: ContainerKindValue;
  forbidden?: boolean;
  spoilTicks?: number;
  deceasedUnitId?: number;
}

export function defaultCategoryForKind(kind: ItemKindValue): StockpileCategoryValue {
  switch (kind) {
    case ItemKind.FOOD:
    case ItemKind.DRINK:
    case ItemKind.SEED:
      return StockpileCategory.FOOD;
    case ItemKind.LOG:
      return StockpileCategory.WOOD;
    case ItemKind.BOULDER:
    case ItemKind.ORE:
      return StockpileCategory.STONE;
    case ItemKind.FUEL:
      return StockpileCategory.BARS_BLOCKS;
    case ItemKind.GEM:
      return StockpileCategory.GEMS;
    case ItemKind.TOOL:
    case ItemKind.MEDICAL:
      return StockpileCategory.FINISHED_GOODS;
    case ItemKind.FURNITURE:
    case ItemKind.CONTAINER:
      return StockpileCategory.FURNITURE;
    case ItemKind.WEAPON:
      return StockpileCategory.WEAPONS;
    case ItemKind.ARMOR:
      return StockpileCategory.ARMOR;
    case ItemKind.AMMO:
      return StockpileCategory.AMMO;
    case ItemKind.LEATHER:
      return StockpileCategory.LEATHER;
    case ItemKind.CLOTH:
    case ItemKind.THREAD:
      return StockpileCategory.CLOTH_THREAD;
    case ItemKind.REFUSE:
    case ItemKind.CORPSE:
      return StockpileCategory.REFUSE_CORPSES;
  }
}

function tileKey(x: number, y: number, z: number): number {
  return z * SLICE_TILES + y * MAP_WIDTH + x;
}

export class ItemStore {
  private nextId = 1;
  private items = new Map<number, ItemRecord>();
  private byTile = new Map<number, number[]>();

  clear(): void {
    this.nextId = 1;
    this.items.clear();
    this.byTile.clear();
  }

  getAllItems(): ItemRecord[] {
    return Array.from(this.items.values());
  }

  getItemsIterable(): IterableIterator<ItemRecord> {
    return this.items.values();
  }

  forEachItem(cb: (item: ItemRecord) => void): void {
    for (const item of this.items.values()) {
      cb(item);
    }
  }

  getItemsMutable(): ItemRecord[] {
    return Array.from(this.items.values());
  }

  getItem(id: number): ItemRecord | undefined {
    return this.items.get(id);
  }

  getItemsAt(x: number, y: number, z: number): ItemRecord[] {
    const ids = this.byTile.get(tileKey(x, y, z));
    if (!ids || ids.length === 0) return [];
    const out: ItemRecord[] = [];
    for (const id of ids) {
      const rec = this.items.get(id);
      if (rec) out.push(rec);
    }
    return out;
  }

  hasItemAt(x: number, y: number, z: number): boolean {
    const ids = this.byTile.get(tileKey(x, y, z));
    return ids !== undefined && ids.length > 0;
  }

  private indexAdd(rec: ItemRecord): void {
    const key = tileKey(rec.x, rec.y, rec.z);
    let list = this.byTile.get(key);
    if (!list) {
      list = [];
      this.byTile.set(key, list);
    }
    if (!list.includes(rec.id)) {
      list.push(rec.id);
    }
  }

  private indexRemove(rec: ItemRecord): void {
    const key = tileKey(rec.x, rec.y, rec.z);
    const list = this.byTile.get(key);
    if (!list) return;
    const i = list.indexOf(rec.id);
    if (i >= 0) list.splice(i, 1);
    if (list.length === 0) this.byTile.delete(key);
  }

  spawnItem(params: SpawnItemParams): ItemRecord {
    const rec: ItemRecord = {
      id: this.nextId++,
      kind: params.kind,
      category: params.category ?? defaultCategoryForKind(params.kind),
      materialId: params.materialId,
      label: params.label,
      x: Math.max(0, Math.min(MAP_WIDTH - 1, params.x)),
      y: Math.max(0, Math.min(MAP_HEIGHT - 1, params.y)),
      z: params.z,
      stackCount: Math.max(1, params.stackCount ?? 1),
      quality: params.quality ?? ItemQuality.PLAIN,
      containerId: params.containerId,
      containerKind: params.containerKind,
      forbidden: params.forbidden ?? false,
      spoilTicks: params.spoilTicks,
      deceasedUnitId: params.deceasedUnitId,
    };
    this.items.set(rec.id, rec);
    this.indexAdd(rec);
    return rec;
  }

  removeItem(id: number): boolean {
    const rec = this.items.get(id);
    if (!rec) return false;
    this.indexRemove(rec);
    this.items.delete(id);
    return true;
  }

  moveItem(id: number, nx: number, ny: number, nz: number): boolean {
    const rec = this.items.get(id);
    if (!rec) return false;
    this.indexRemove(rec);
    rec.x = nx;
    rec.y = ny;
    rec.z = nz;
    this.indexAdd(rec);
    return true;
  }

  rebuildSpatialIndex(): void {
    this.byTile.clear();
    for (const rec of this.items.values()) {
      this.indexAdd(rec);
    }
  }

  syncPositionsFromArray(arr: ItemRecord[], grid?: WorldGrid): void {
    const keepIds = new Set(arr.map((i) => i.id));
    for (const id of Array.from(this.items.keys())) {
      if (!keepIds.has(id)) {
        this.removeItem(id);
      }
    }
    for (const item of arr) {
      if (grid && !grid.inBounds(item.x, item.y, item.z)) continue;
      const existing = this.items.get(item.id);
      if (existing && (existing.x !== item.x || existing.y !== item.y || existing.z !== item.z)) {
        this.moveItem(item.id, item.x, item.y, item.z);
      }
    }
  }

  reserveItem(id: number, jobId: number): boolean {
    const rec = this.items.get(id);
    if (!rec || rec.forbidden) return false;
    if (rec.reservedByJobId !== undefined && rec.reservedByJobId !== jobId) {
      return false;
    }
    rec.reservedByJobId = jobId;
    return true;
  }

  releaseItem(id: number, jobId?: number): void {
    const rec = this.items.get(id);
    if (!rec) return;
    if (jobId === undefined || rec.reservedByJobId === jobId) {
      rec.reservedByJobId = undefined;
    }
  }

  releaseAllByJob(jobId: number): void {
    for (const rec of this.items.values()) {
      if (rec.reservedByJobId === jobId) {
        rec.reservedByJobId = undefined;
      }
    }
  }

  setForbiddenAt(x: number, y: number, z: number, forbidden: boolean): number {
    const list = this.getItemsAt(x, y, z);
    for (const rec of list) {
      rec.forbidden = forbidden;
      if (forbidden) rec.reservedByJobId = undefined;
    }
    return list.length;
  }

  spawnStarterSupplies(
    supplies: readonly SupplyItem[],
    cx: number,
    cy: number,
    cz: number
  ): void {
    const offsets: ReadonlyArray<[number, number]> = [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
      [0, -1],
      [0, 1],
      [-1, 0],
      [1, 0],
    ];
    let slot = 0;

    // Spawn 2 empty Casks and 1 Crate near cart
    this.spawnItem({
      kind: ItemKind.CONTAINER,
      category: StockpileCategory.FURNITURE,
      materialId: MaterialId.IRONBARK_OAK,
      label: 'Storage Cask',
      x: cx - 1,
      y: cy,
      z: cz,
      stackCount: 1,
      containerKind: ContainerKind.CASK,
    });
    this.spawnItem({
      kind: ItemKind.CONTAINER,
      category: StockpileCategory.FURNITURE,
      materialId: MaterialId.IRONBARK_OAK,
      label: 'Goods Crate',
      x: cx + 1,
      y: cy,
      z: cz,
      stackCount: 1,
      containerKind: ContainerKind.CRATE,
    });

    for (const sup of supplies) {
      if (sup.quantity <= 0) continue;
      const [ox, oy] = offsets[slot % offsets.length];
      slot++;
      const sx = cx + ox;
      const sy = cy + oy;

      if (sup.category === 'food') {
        this.spawnItem({
          kind: ItemKind.FOOD,
          category: StockpileCategory.FOOD,
          materialId: MaterialId.CRIMSONBERRY_SHRUB,
          label: sup.label,
          x: sx,
          y: sy,
          z: cz,
          stackCount: sup.quantity,
          spoilTicks: 1800,
        });
      } else if (sup.category === 'drink') {
        this.spawnItem({
          kind: ItemKind.DRINK,
          category: StockpileCategory.FOOD,
          materialId: MaterialId.TIMBER_PLANK,
          label: sup.label,
          x: sx,
          y: sy,
          z: cz,
          stackCount: sup.quantity,
          containerKind: ContainerKind.CASK,
        });
      } else if (sup.category === 'seed') {
        this.spawnItem({
          kind: ItemKind.SEED,
          category: StockpileCategory.FOOD,
          materialId: MaterialId.GOLDSTALK_SHRUB,
          label: sup.label,
          x: sx,
          y: sy,
          z: cz,
          stackCount: sup.quantity,
          containerKind: ContainerKind.SACK,
        });
      } else if (sup.category === 'tool') {
        this.spawnItem({
          kind: ItemKind.TOOL,
          category: StockpileCategory.FINISHED_GOODS,
          materialId: MaterialId.RUSTSPIRE_ORE,
          label: sup.label,
          x: sx,
          y: sy,
          z: cz,
          stackCount: sup.quantity,
        });
      } else if (sup.category === 'ammo') {
        this.spawnItem({
          kind: ItemKind.AMMO,
          category: StockpileCategory.AMMO,
          materialId: MaterialId.IRONBARK_OAK,
          label: sup.label,
          x: sx,
          y: sy,
          z: cz,
          stackCount: sup.quantity,
        });
      } else if (sup.category === 'medical') {
        this.spawnItem({
          kind: ItemKind.MEDICAL,
          category: StockpileCategory.FINISHED_GOODS,
          materialId: MaterialId.FLAXREED_SHRUB,
          label: sup.label,
          x: sx,
          y: sy,
          z: cz,
          stackCount: sup.quantity,
        });
      } else {
        this.spawnItem({
          kind: ItemKind.CLOTH,
          category: StockpileCategory.CLOTH_THREAD,
          materialId: MaterialId.FLAXREED_SHRUB,
          label: sup.label,
          x: sx,
          y: sy,
          z: cz,
          stackCount: sup.quantity,
        });
      }
    }
  }

  spawnDismantledCartLogs(cx: number, cy: number, cz: number): ItemRecord[] {
    const out: ItemRecord[] = [];
    for (let i = 0; i < 3; i++) {
      out.push(
        this.spawnItem({
          kind: ItemKind.LOG,
          category: StockpileCategory.WOOD,
          materialId: MaterialId.IRONBARK_OAK,
          label: 'Timber Log',
          x: cx + (i - 1),
          y: cy,
          z: cz,
          stackCount: 1,
        })
      );
    }
    return out;
  }

  toSummariesAt(x: number, y: number, z: number): ItemSummary[] {
    return this.getItemsAt(x, y, z).map((it) => ({
      id: it.id,
      kind: it.kind,
      category: it.category,
      label: it.label,
      stackCount: it.stackCount,
      quality: it.quality,
      forbidden: it.forbidden,
      containerKind: it.containerKind,
    }));
  }

  serialize(): { nextId: number; items: ItemRecord[] } {
    return {
      nextId: this.nextId,
      items: this.getAllItems().map((i) => ({ ...i })),
    };
  }

  restore(data?: { nextId?: number; items?: ItemRecord[] }): void {
    this.clear();
    if (!data) return;
    if (typeof data.nextId === 'number' && data.nextId >= 1) {
      this.nextId = data.nextId;
    }
    if (Array.isArray(data.items)) {
      for (const item of data.items) {
        const copy: ItemRecord = { ...item };
        this.items.set(copy.id, copy);
        this.indexAdd(copy);
        if (copy.id >= this.nextId) {
          this.nextId = copy.id + 1;
        }
      }
    }
  }
}
