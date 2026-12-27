import {
  CROP_IDS,
  CROP_META,
  type CropId,
  FLUX_STONE_MATERIALS,
  ItemKind,
  ItemQuality,
  type LaborIdValue,
  MAP_HEIGHT,
  MAP_WIDTH,
  MaterialId,
  ORE_MATERIALS,
  OVERLAY_WORKSHOP_BASE,
  type SkillIdValue,
  TileFlag,
  TileShape,
  WORKSHOP_KINDS,
  WORKSHOP_META,
  WORKSHOP_RECIPES,
  type WorkshopKind,
  type WorkshopRecipe,
  type WorkshopRecipeInput,
  getMaterialProperties,
} from '../../shared/constants';
import type { Mulberry32 } from '../../shared/rng';
import type {
  KitchenPermission,
  StandingOrderRule,
  UiAlert,
  WorkshopOrderSummary,
  WorkshopSummary,
} from '../../shared/types';
import { getItemMaterialValueMk, type ItemRecord, type ItemStore } from '../items/itemStore';
import type { LaborManager } from '../labors/laborManager';
import type { MarkDirtyFn } from '../world/geometry';
import { isWalkable as isTileWalkable } from '../world/geometry';
import type { WorldGrid } from '../world/WorldGrid';
import { awardSkillXp, rollItemQuality } from './skillQuality';

export function getSmeltedIngotLabel(materialId: number): string {
  switch (materialId) {
    case MaterialId.VERDIGRIS_ORE:
    case MaterialId.MALACHITE_ORE:
      return 'Copper Ingot';
    case MaterialId.TINSTONE_ORE:
      return 'Tin Ingot';
    case MaterialId.RUSTSPIRE_ORE:
    case MaterialId.REDHEMATITE_ORE:
      return 'Iron Ingot';
    case MaterialId.GLIMMERVEIN_ORE:
      return 'Silver Ingot';
    case MaterialId.SUNFLAKE_ORE:
      return 'Gold Ingot';
    case MaterialId.LEADGLANCE_ORE:
      return 'Lead Ingot';
    case MaterialId.ZINCSPAR_ORE:
      return 'Zinc Ingot';
    case MaterialId.NICKELSPAR_ORE:
      return 'Nickel Ingot';
    case MaterialId.STARVEIN_ORE:
      return 'Starvein Ingot';
    default:
      return 'Metal Ingot';
  }
}

export function getSmeltYieldMultiplier(materialId: number): number {
  if (
    materialId === MaterialId.MALACHITE_ORE ||
    materialId === MaterialId.REDHEMATITE_ORE
  ) {
    return 1.25;
  }
  if (materialId === MaterialId.STARVEIN_ORE) {
    return 0.5;
  }
  return 1.0;
}

export function getWoodYieldForMaterial(materialId: number): number {
  const yieldVal = getMaterialProperties(materialId).woodYield;
  return yieldVal > 0 ? yieldVal : 4;
}

export interface WorkshopOrder {
  id: number;
  recipeId: string;
  label: string;
  repeat: boolean;
  suspend: boolean;
  remainingCount: number;
  progressPct: number;
  missingMaterial?: string;
  workTicks: number;
}

export interface WorkshopInstance {
  id: number;
  kind: WorkshopKind;
  label: string;
  x: number;
  y: number;
  z: number;
  orders: WorkshopOrder[];
  claimedByUnitId?: number;
  assignedWorkerId?: number;
}

const DEFAULT_STANDING_ORDERS: readonly StandingOrderRule[] = [
  {
    id: 'stand_brew_drink',
    label: 'Brew Drink',
    recipeId: 'brewery_brew_drink',
    workshopKind: 'brewery',
    targetStock: 40,
    threshold: 20,
    enabled: false,
  },
  {
    id: 'stand_cook_ration',
    label: 'Cook Simple Ration',
    recipeId: 'kitchen_simple_ration',
    workshopKind: 'kitchen',
    targetStock: 30,
    threshold: 15,
    enabled: false,
  },
  {
    id: 'stand_dressed_blocks',
    label: 'Dressed Blocks',
    recipeId: 'stonecutter_blocks',
    workshopKind: 'stonecutter',
    targetStock: 20,
    threshold: 8,
    enabled: false,
  },
  {
    id: 'stand_timber_blocks',
    label: 'Timber Blocks',
    recipeId: 'woodwright_blocks',
    workshopKind: 'woodwright',
    targetStock: 20,
    threshold: 8,
    enabled: false,
  },
  {
    id: 'stand_charcoal',
    label: 'Burn Charcoal',
    recipeId: 'smithy_burn_charcoal',
    workshopKind: 'smithy',
    targetStock: 16,
    threshold: 6,
    enabled: false,
  },
  {
    id: 'stand_wooden_bolts',
    label: 'Wooden Bolts',
    recipeId: 'artisan_wooden_bolts',
    workshopKind: 'artisan',
    targetStock: 30,
    threshold: 15,
    enabled: false,
  },
  {
    id: 'stand_cure_hide',
    label: 'Cure Raw Hide',
    recipeId: 'tannery_cure_hide',
    workshopKind: 'tannery',
    targetStock: 10,
    threshold: 4,
    enabled: false,
  },
];

function createDefaultKitchenPermissions(): KitchenPermission[] {
  return CROP_IDS.map((cropId) => {
    const meta = CROP_META[cropId];
    return {
      cropId,
      brewEnabled: meta.brewable,
      cookEnabled: meta.cookableDefault,
    };
  });
}

export function isWorkshopKind(kind: string): kind is WorkshopKind {
  return (WORKSHOP_KINDS as readonly string[]).includes(kind);
}

export class WorkshopManager {
  private nextWorkshopId = 1;
  private nextOrderId = 1;
  private workshops = new Map<number, WorkshopInstance>();
  private standingOrders: StandingOrderRule[] = DEFAULT_STANDING_ORDERS.map((r) => ({ ...r }));
  private kitchenPermissions: KitchenPermission[] = createDefaultKitchenPermissions();
  private createdWealthMk = 0;

  clear(): void {
    this.nextWorkshopId = 1;
    this.nextOrderId = 1;
    this.workshops.clear();
    this.standingOrders = DEFAULT_STANDING_ORDERS.map((r) => ({ ...r }));
    this.kitchenPermissions = createDefaultKitchenPermissions();
    this.createdWealthMk = 0;
  }

  getWorkshops(): WorkshopInstance[] {
    return Array.from(this.workshops.values());
  }

  getWorkshop(id: number): WorkshopInstance | undefined {
    return this.workshops.get(id);
  }

  getWorkshopAt(x: number, y: number, z: number): WorkshopInstance | undefined {
    for (const w of this.workshops.values()) {
      if (w.z !== z) continue;
      if (x >= w.x && x < w.x + 3 && y >= w.y && y < w.y + 3) {
        return w;
      }
    }
    return undefined;
  }

  getCreatedWealthMk(): number {
    return this.createdWealthMk;
  }

  addCreatedWealthMk(delta: number): void {
    this.createdWealthMk += Math.max(0, Math.round(delta));
  }

  isBlockedTile(x: number, y: number, z: number): boolean {
    const w = this.getWorkshopAt(x, y, z);
    if (!w) return false;
    const dx = x - w.x;
    const dy = y - w.y;
    const mask = WORKSHOP_META[w.kind].passableMask;
    return mask[dy * 3 + dx] === false;
  }

  getPassableTileForWorkshop(w: WorkshopInstance): { x: number; y: number; z: number } {
    const mask = WORKSHOP_META[w.kind].passableMask;
    // Prefer center-bottom or any passable tile
    const preferredOrder = [7, 3, 5, 1, 6, 8, 0, 2, 4];
    for (const idx of preferredOrder) {
      if (mask[idx]) {
        const dx = idx % 3;
        const dy = Math.floor(idx / 3);
        return { x: w.x + dx, y: w.y + dy, z: w.z };
      }
    }
    return { x: w.x, y: w.y, z: w.z };
  }

  private findBuildMaterials(
    kind: WorkshopKind,
    itemStore: ItemStore
  ): ItemRecord[] | null {
    const meta = WORKSHOP_META[kind];
    const items = itemStore.getAllItems().filter((it) => !it.forbidden && it.reservedByJobId === undefined);
    const chosen: ItemRecord[] = [];
    const usedIds = new Set<number>();

    for (const req of meta.buildCost) {
      let needed = req.count;
      for (const it of items) {
        if (needed <= 0) break;
        if (usedIds.has(it.id)) continue;
        let matches = false;
        if (req.kind === 'log') {
          matches = it.kind === ItemKind.LOG;
        } else if (req.kind === 'boulder') {
          matches = it.kind === ItemKind.BOULDER;
        } else if (req.kind === 'log_or_boulder') {
          matches = it.kind === ItemKind.LOG || it.kind === ItemKind.BOULDER;
        } else if (req.kind === 'anvil') {
          matches =
            (it.kind === ItemKind.FURNITURE || it.kind === ItemKind.TOOL) &&
            it.label.toLowerCase().includes('anvil');
        }
        if (matches) {
          usedIds.add(it.id);
          chosen.push(it);
          needed -= 1;
        }
      }
      if (needed > 0) {
        return null;
      }
    }
    return chosen;
  }

  placeWorkshop(
    grid: WorldGrid,
    itemStore: ItemStore,
    kind: WorkshopKind,
    x: number,
    y: number,
    z: number,
    markDirty?: MarkDirtyFn,
    alerts?: UiAlert[],
    tick = 0
  ): WorkshopInstance | null {
    if (x < 0 || y < 0 || x + 2 >= MAP_WIDTH || y + 2 >= MAP_HEIGHT) return null;
    if (!grid.inBounds(x, y, z)) return null;

    // Check 3x3 footprint walkability & no overlap with existing workshops
    for (let dy = 0; dy < 3; dy++) {
      for (let dx = 0; dx < 3; dx++) {
        const tx = x + dx;
        const ty = y + dy;
        if (!isTileWalkable(grid, tx, ty, z)) return null;
        if (this.getWorkshopAt(tx, ty, z)) return null;
      }
    }

    const materials = this.findBuildMaterials(kind, itemStore);
    if (!materials) {
      if (alerts) {
        const missing =
          kind === 'smithy'
            ? "1 Smith's Anvil + 3 Stone/Logs"
            : kind === 'stonecutter'
              ? '1 Boulder'
              : kind === 'woodwright'
                ? '1 Timber Log'
                : '1 Log or Boulder';
        alerts.unshift({
          id: `ws-fail-${tick}-${x}-${y}`,
          tick,
          severity: 'warn',
          text: `Cannot place ${WORKSHOP_META[kind].label}: requires ${missing}`,
          x,
          y,
          z,
        });
      }
      return null;
    }

    for (const mat of materials) {
      if (mat.stackCount > 1) {
        mat.stackCount -= 1;
      } else {
        itemStore.removeItem(mat.id);
      }
    }

    const meta = WORKSHOP_META[kind];
    const ws: WorkshopInstance = {
      id: this.nextWorkshopId++,
      kind,
      label: meta.label,
      x,
      y,
      z,
      orders: [],
    };
    this.workshops.set(ws.id, ws);

    const overlayId = OVERLAY_WORKSHOP_BASE + meta.index;
    for (let dy = 0; dy < 3; dy++) {
      for (let dx = 0; dx < 3; dx++) {
        const tx = x + dx;
        const ty = y + dy;
        const idx = grid.index(tx, ty, z);
        if (grid.shape[idx] === TileShape.FLOOR) {
          grid.shape[idx] = TileShape.CONSTRUCTED_FLOOR;
        }
        grid.flags[idx] |= TileFlag.CONSTRUCTED;
        grid.overlay[idx] = overlayId;
        markDirty?.(tx, ty, z);
      }
    }

    return ws;
  }

  deconstructWorkshop(
    grid: WorldGrid,
    x: number,
    y: number,
    z: number,
    workshopId?: number,
    markDirty?: MarkDirtyFn
  ): boolean {
    const ws =
      workshopId !== undefined
        ? this.workshops.get(workshopId)
        : this.getWorkshopAt(x, y, z);
    if (!ws) return false;

    this.workshops.delete(ws.id);
    for (let dy = 0; dy < 3; dy++) {
      for (let dx = 0; dx < 3; dx++) {
        const tx = ws.x + dx;
        const ty = ws.y + dy;
        const idx = grid.index(tx, ty, ws.z);
        grid.overlay[idx] = 0;
        markDirty?.(tx, ty, ws.z);
      }
    }
    return true;
  }

  handleOrderCommand(
    workshopId: number,
    recipeId: string,
    options: {
      action?: 'add' | 'toggle_repeat' | 'toggle_suspend' | 'move_up' | 'move_down' | 'remove';
      orderId?: number;
      repeat?: boolean;
      suspend?: boolean;
    } = {}
  ): boolean {
    const ws = this.workshops.get(workshopId);
    if (!ws) return false;
    const action = options.action ?? 'add';

    if (action === 'add') {
      if (ws.orders.length >= 10) return false;
      const recipe = WORKSHOP_RECIPES.find((r) => r.id === recipeId);
      if (!recipe || recipe.workshopKind !== ws.kind) return false;
      ws.orders.push({
        id: this.nextOrderId++,
        recipeId: recipe.id,
        label: recipe.label,
        repeat: options.repeat ?? false,
        suspend: options.suspend ?? false,
        remainingCount: 1,
        progressPct: 0,
        workTicks: 0,
      });
      return true;
    }

    const idx = ws.orders.findIndex((o) =>
      options.orderId !== undefined ? o.id === options.orderId : o.recipeId === recipeId
    );
    if (idx < 0) return false;
    const order = ws.orders[idx];

    switch (action) {
      case 'toggle_repeat':
        order.repeat = !order.repeat;
        return true;
      case 'toggle_suspend':
        order.suspend = !order.suspend;
        return true;
      case 'move_up':
        if (idx > 0) {
          ws.orders[idx] = ws.orders[idx - 1];
          ws.orders[idx - 1] = order;
        }
        return true;
      case 'move_down':
        if (idx < ws.orders.length - 1) {
          ws.orders[idx] = ws.orders[idx + 1];
          ws.orders[idx + 1] = order;
        }
        return true;
      case 'remove':
        ws.orders.splice(idx, 1);
        return true;
    }
  }

  setStandingOrder(
    ruleId: string,
    patch: { enabled?: boolean; targetStock?: number; threshold?: number }
  ): boolean {
    const rule = this.standingOrders.find((r) => r.id === ruleId);
    if (!rule) return false;
    if (patch.enabled !== undefined) rule.enabled = patch.enabled;
    if (patch.targetStock !== undefined) rule.targetStock = Math.max(0, Math.round(patch.targetStock));
    if (patch.threshold !== undefined) rule.threshold = Math.max(0, Math.round(patch.threshold));
    return true;
  }

  setKitchenPermission(
    cropId: CropId,
    patch: { brewEnabled?: boolean; cookEnabled?: boolean }
  ): boolean {
    const perm = this.kitchenPermissions.find((p) => p.cropId === cropId);
    if (!perm) return false;
    if (patch.brewEnabled !== undefined) perm.brewEnabled = patch.brewEnabled;
    if (patch.cookEnabled !== undefined) perm.cookEnabled = patch.cookEnabled;
    return true;
  }

  getKitchenPermissions(): KitchenPermission[] {
    return this.kitchenPermissions.map((p) => ({ ...p }));
  }

  getStandingOrders(): StandingOrderRule[] {
    return this.standingOrders.map((r) => ({ ...r }));
  }

  isCropAllowedFor(cropId: CropId, mode: 'brew' | 'cook'): boolean {
    const perm = this.kitchenPermissions.find((p) => p.cropId === cropId);
    if (!perm) return true;
    return mode === 'brew' ? perm.brewEnabled : perm.cookEnabled;
  }

  private countStockForRecipe(recipe: WorkshopRecipe, itemStore: ItemStore): number {
    const primaryOut = recipe.outputs[0];
    if (!primaryOut) return 0;
    let total = 0;
    for (const it of itemStore.getItemsIterable()) {
      if (it.forbidden) continue;
      if (
        it.kind === primaryOut.itemKind &&
        (it.label.toLowerCase().includes(primaryOut.label.toLowerCase()) ||
          primaryOut.label.toLowerCase().includes(it.label.toLowerCase()))
      ) {
        total += it.stackCount;
      }
    }
    return total;
  }

  evaluateStandingOrders(itemStore: ItemStore): void {
    for (const rule of this.standingOrders) {
      if (!rule.enabled) continue;
      const recipe = WORKSHOP_RECIPES.find((r) => r.id === rule.recipeId);
      if (!recipe) continue;

      const stock = this.countStockForRecipe(recipe, itemStore);
      if (stock >= rule.threshold) continue;

      // Find a matching workshop that doesn't already have this recipe queued
      const matching = Array.from(this.workshops.values()).filter(
        (w) => w.kind === rule.workshopKind && w.orders.length < 10
      );
      if (matching.length === 0) continue;

      const alreadyQueued = matching.some((w) =>
        w.orders.some((o) => o.recipeId === rule.recipeId && !o.suspend)
      );
      if (alreadyQueued) continue;

      const targetWs = matching.sort((a, b) => a.orders.length - b.orders.length)[0];
      this.handleOrderCommand(targetWs.id, rule.recipeId, { action: 'add' });
    }
  }

  getDemandByLabor(): Partial<Record<LaborIdValue, number>> {
    const demand: Partial<Record<LaborIdValue, number>> = {};
    for (const ws of this.workshops.values()) {
      const activeOrders = ws.orders.filter((o) => !o.suspend && !o.missingMaterial).length;
      if (activeOrders > 0) {
        const laborId = WORKSHOP_META[ws.kind].laborId;
        demand[laborId] = (demand[laborId] ?? 0) + activeOrders;
      }
    }
    return demand;
  }

  getClutterInfo(ws: WorkshopInstance, itemStore: ItemStore): { count: number; penalty: number } {
    let count = 0;
    for (let dy = 0; dy < 3; dy++) {
      for (let dx = 0; dx < 3; dx++) {
        const items = itemStore.getItemsAt(ws.x + dx, ws.y + dy, ws.z);
        count += items.length;
      }
    }
    const penalty = count > 10 ? Math.min(0.75, Number(((count - 10) * 0.05).toFixed(2))) : 0;
    return { count, penalty };
  }

  private itemMatchesInput(
    it: ItemRecord,
    inp: WorkshopRecipeInput,
    recipe: WorkshopRecipe
  ): boolean {
    if (it.forbidden || it.reservedByJobId !== undefined) return false;
    if (inp.itemKind !== undefined && it.kind !== inp.itemKind) return false;

    const lowerLabel = it.label.toLowerCase();

    if (inp.materialTag) {
      switch (inp.materialTag) {
        case 'craft_raw':
          return it.kind === ItemKind.LOG || it.kind === ItemKind.BOULDER;
        case 'bone':
          return lowerLabel.includes('bone');
        case 'fiber_crop':
          return lowerLabel.includes('spindlewort') || lowerLabel.includes('flaxreed');
        case 'dye':
          return lowerLabel.includes('dye');
        case 'finished_good':
          return it.kind === ItemKind.TOOL && !lowerLabel.includes('anvil');
        case 'brewable_crop': {
          if (it.kind !== ItemKind.FOOD) return false;
          const crop = CROP_IDS.find((cid) => lowerLabel.includes(CROP_META[cid].label.toLowerCase()));
          if (crop) {
            return CROP_META[crop].brewable && this.isCropAllowedFor(crop, 'brew');
          }
          return true;
        }
        case 'millable_crop':
          return (
            lowerLabel.includes('rye') ||
            lowerLabel.includes('goldstalk') ||
            lowerLabel.includes('honeybulb') ||
            lowerLabel.includes('indigocap') ||
            lowerLabel.includes('saffron')
          );
        case 'prep_crop':
          return lowerLabel.includes('stonefern') || lowerLabel.includes('honeybulb');
        case 'raw_hide':
          return it.kind === ItemKind.LEATHER && lowerLabel.includes('raw');
        case 'raw_coal':
          return (
            it.kind === ItemKind.FUEL &&
            (it.materialId === MaterialId.BLACKSEAM_COAL ||
              it.materialId === MaterialId.BROWN_LIGNITE ||
              lowerLabel.includes('coal') ||
              lowerLabel.includes('lignite'))
          );
        case 'copper_ore':
          return (
            it.kind === ItemKind.ORE &&
            (it.materialId === MaterialId.VERDIGRIS_ORE ||
              it.materialId === MaterialId.MALACHITE_ORE ||
              lowerLabel.includes('verdigris') ||
              lowerLabel.includes('copper') ||
              lowerLabel.includes('malachite'))
          );
        case 'tin_ore':
          return (
            it.kind === ItemKind.ORE &&
            (it.materialId === MaterialId.TINSTONE_ORE || lowerLabel.includes('tin'))
          );
        case 'iron_ingot':
          return (
            it.kind === ItemKind.BOULDER &&
            (it.materialId === MaterialId.RUSTSPIRE_ORE ||
              it.materialId === MaterialId.REDHEMATITE_ORE ||
              lowerLabel.includes('iron'))
          );
        case 'flux_stone':
          return (
            it.kind === ItemKind.BOULDER &&
            ((FLUX_STONE_MATERIALS as readonly number[]).includes(it.materialId) ||
              lowerLabel.includes('flux'))
          );
        case 'metal_ingot':
          return (
            it.kind === ItemKind.BOULDER &&
            (lowerLabel.includes('ingot') ||
              (ORE_MATERIALS as readonly number[]).includes(it.materialId))
          );
      }
    }

    // Check kitchen cook permissions on FOOD inputs if cooking destroys seeds
    if (recipe.workshopKind === 'kitchen' && recipe.destroysSeeds && it.kind === ItemKind.FOOD) {
      const crop = CROP_IDS.find((cid) => lowerLabel.includes(CROP_META[cid].label.toLowerCase()));
      if (crop && !this.isCropAllowedFor(crop, 'cook')) {
        return false;
      }
    }

    if (inp.itemKind === ItemKind.CONTAINER) {
      return it.kind === ItemKind.CONTAINER && it.containerKind !== undefined;
    }

    if (inp.itemKind === ItemKind.LEATHER && inp.label.toLowerCase().includes('tanned')) {
      return it.kind === ItemKind.LEATHER && lowerLabel.includes('tanned');
    }

    return true;
  }

  private findInputsForRecipe(
    recipe: WorkshopRecipe,
    itemStore: ItemStore
  ): { items: Array<{ item: ItemRecord; count: number }>; missing?: string } {
    const chosen: Array<{ item: ItemRecord; count: number }> = [];
    const consumedCounts = new Map<number, number>();

    for (const inp of recipe.inputs) {
      let remaining = inp.count;
      for (const it of itemStore.getItemsIterable()) {
        if (remaining <= 0) break;
        const alreadyTaken = consumedCounts.get(it.id) ?? 0;
        const available = it.stackCount - alreadyTaken;
        if (available <= 0) continue;
        if (!this.itemMatchesInput(it, inp, recipe)) continue;

        const take = Math.min(remaining, available);
        chosen.push({ item: it, count: take });
        consumedCounts.set(it.id, alreadyTaken + take);
        remaining -= take;
      }
      if (remaining > 0) {
        return { items: [], missing: inp.label };
      }
    }
    return { items: chosen };
  }

  refreshOrderAvailability(itemStore: ItemStore): void {
    for (const ws of this.workshops.values()) {
      for (const order of ws.orders) {
        if (order.suspend) continue;
        const recipe = WORKSHOP_RECIPES.find((r) => r.id === order.recipeId);
        if (!recipe) continue;
        const check = this.findInputsForRecipe(recipe, itemStore);
        order.missingMaterial = check.missing;
      }
    }
  }

  findWorkableOrderForSettler(
    unitId: number,
    laborManager: LaborManager,
    itemStore: ItemStore
  ): { workshop: WorkshopInstance; order: WorkshopOrder; recipe: WorkshopRecipe } | null {
    for (const ws of this.workshops.values()) {
      if (ws.claimedByUnitId !== undefined && ws.claimedByUnitId !== unitId) continue;
      if (ws.assignedWorkerId !== undefined && ws.assignedWorkerId !== unitId) continue;
      const laborId = WORKSHOP_META[ws.kind].laborId;
      if (!laborManager.isLaborEnabled(unitId, laborId)) continue;

      for (const order of ws.orders) {
        if (order.suspend) continue;
        const recipe = WORKSHOP_RECIPES.find((r) => r.id === order.recipeId);
        if (!recipe) continue;
        const check = this.findInputsForRecipe(recipe, itemStore);
        order.missingMaterial = check.missing;
        if (check.missing) continue;
        return { workshop: ws, order, recipe };
      }
    }
    return null;
  }

  stepWorkshopWork(
    ws: WorkshopInstance,
    order: WorkshopOrder,
    recipe: WorkshopRecipe,
    workerId: number,
    workerName: string,
    workerSkills: Record<number, number>,
    workerSkillXp: Record<number, number>,
    speedMultiplier: number,
    itemStore: ItemStore,
    laborManager: LaborManager,
    rng: Mulberry32,
    alerts: UiAlert[],
    tick: number,
    onSeedRecover?: (cropId: CropId, count: number, x: number, y: number, z: number) => void
  ): 'working' | 'completed' | 'aborted' {
    const check = this.findInputsForRecipe(recipe, itemStore);
    order.missingMaterial = check.missing;
    if (check.missing) {
      ws.assignedWorkerId = undefined;
      return 'aborted';
    }

    ws.assignedWorkerId = workerId;
    const skillRank = workerSkills[recipe.skillId] ?? 0;
    const { penalty } = this.getClutterInfo(ws, itemStore);
    const skillSpeed = 1 + skillRank * 0.1;
    const rate = Math.max(0.15, skillSpeed * (1 - penalty) * speedMultiplier);

    order.workTicks += rate;
    order.progressPct = Math.min(100, Math.round((order.workTicks / recipe.baseTicks) * 100));

    if (order.workTicks < recipe.baseTicks) {
      return 'working';
    }

    // Complete order: consume inputs
    const recoveredCrops: Array<{ cropId: CropId; count: number }> = [];
    for (const { item, count } of check.items) {
      if (!recipe.destroysSeeds && item.kind === ItemKind.FOOD) {
        const lower = item.label.toLowerCase();
        const crop = CROP_IDS.find((cid) => lower.includes(CROP_META[cid].label.toLowerCase()));
        if (crop) {
          recoveredCrops.push({ cropId: crop, count });
        }
      }
      if (item.stackCount > count) {
        item.stackCount -= count;
      } else {
        itemStore.removeItem(item.id);
      }
    }

    const dropTile = this.getPassableTileForWorkshop(ws);
    if (onSeedRecover) {
      for (const rec of recoveredCrops) {
        onSeedRecover(rec.cropId, rec.count, dropTile.x, dropTile.y, dropTile.z);
      }
    }

    const quality = rollItemQuality(skillRank, rng, 0);
    const primaryInput = check.items[0]?.item;
    const primaryInputMat = primaryInput?.materialId ?? MaterialId.TIMBER_PLANK;

    for (const out of recipe.outputs) {
      let outMaterialId = primaryInputMat;
      let outLabel = out.label;
      let outCount = out.count;

      if (recipe.id === 'smithy_burn_charcoal' || recipe.id === 'smithy_refine_coke') {
        outMaterialId = MaterialId.BLACKSEAM_COAL;
      }
      if (recipe.id === 'smithy_smelt_ore') {
        outLabel = getSmeltedIngotLabel(primaryInputMat);
        outCount = Math.max(1, Math.round(out.count * getSmeltYieldMultiplier(primaryInputMat)));
      } else if (
        primaryInput?.kind === ItemKind.LOG &&
        (recipe.id === 'woodwright_blocks' ||
          recipe.id === 'smithy_burn_charcoal' ||
          recipe.id === 'artisan_wooden_bolts')
      ) {
        const woodYield = getWoodYieldForMaterial(primaryInputMat);
        outCount = Math.max(1, Math.round(out.count * (woodYield / 5)));
      }

      itemStore.spawnItem({
        kind: out.itemKind,
        category: out.category,
        materialId: outMaterialId,
        label: outLabel,
        x: dropTile.x,
        y: dropTile.y,
        z: dropTile.z,
        stackCount: outCount,
        quality,
        containerKind: out.containerKind,
      });
      this.createdWealthMk += getItemMaterialValueMk({
        kind: out.itemKind,
        materialId: outMaterialId,
        quality,
        stackCount: outCount,
      });
    }

    if (recipe.id === 'butcher_carcass') {
      itemStore.spawnItem({
        kind: ItemKind.REFUSE,
        materialId: MaterialId.SPECKLE_GRANITE,
        label: 'Bone',
        x: dropTile.x,
        y: dropTile.y,
        z: dropTile.z,
        stackCount: 2,
        quality,
      });
    }

    awardSkillXp(workerSkills, workerSkillXp, recipe.skillId as SkillIdValue, 45, laborManager, workerId);

    if (quality === ItemQuality.MASTERCRAFT) {
      alerts.unshift({
        id: `master-${tick}-${ws.id}`,
        tick,
        severity: 'info',
        text: `${workerName} crafted a Mastercraft ${recipe.outputs[0]?.label ?? recipe.label}!`,
        x: ws.x,
        y: ws.y,
        z: ws.z,
      });
    }

    ws.assignedWorkerId = undefined;
    if (order.repeat) {
      order.workTicks = 0;
      order.progressPct = 0;
    } else {
      const idx = ws.orders.findIndex((o) => o.id === order.id);
      if (idx >= 0) ws.orders.splice(idx, 1);
    }

    return 'completed';
  }

  toSummaries(itemStore: ItemStore): WorkshopSummary[] {
    return Array.from(this.workshops.values()).map((ws) => {
      const clutter = this.getClutterInfo(ws, itemStore);
      const orders: WorkshopOrderSummary[] = ws.orders.map((o) => ({
        id: o.id,
        recipeId: o.recipeId,
        label: o.label,
        repeat: o.repeat,
        suspend: o.suspend,
        remainingCount: o.remainingCount,
        progressPct: o.progressPct,
        missingMaterial: o.missingMaterial,
      }));
      return {
        id: ws.id,
        kind: ws.kind,
        label: ws.label,
        x: ws.x,
        y: ws.y,
        z: ws.z,
        clutterCount: clutter.count,
        clutterPenalty: clutter.penalty,
        orders,
        claimedByUnitId: ws.claimedByUnitId,
      };
    });
  }

  serialize(): {
    nextWorkshopId: number;
    nextOrderId: number;
    workshops: WorkshopInstance[];
    standingOrders: StandingOrderRule[];
    kitchenPermissions: KitchenPermission[];
    createdWealthMk: number;
  } {
    return {
      nextWorkshopId: this.nextWorkshopId,
      nextOrderId: this.nextOrderId,
      workshops: Array.from(this.workshops.values()).map((w) => ({
        ...w,
        orders: w.orders.map((o) => ({ ...o })),
      })),
      standingOrders: this.standingOrders.map((r) => ({ ...r })),
      kitchenPermissions: this.kitchenPermissions.map((p) => ({ ...p })),
      createdWealthMk: this.createdWealthMk,
    };
  }

  restore(data?: {
    nextWorkshopId?: number;
    nextOrderId?: number;
    workshops?: WorkshopInstance[];
    standingOrders?: StandingOrderRule[];
    kitchenPermissions?: KitchenPermission[];
    createdWealthMk?: number;
  }): void {
    this.clear();
    if (!data) return;
    if (typeof data.nextWorkshopId === 'number') this.nextWorkshopId = data.nextWorkshopId;
    if (typeof data.nextOrderId === 'number') this.nextOrderId = data.nextOrderId;
    if (typeof data.createdWealthMk === 'number') this.createdWealthMk = data.createdWealthMk;
    if (Array.isArray(data.standingOrders)) {
      this.standingOrders = data.standingOrders.map((r) => ({ ...r }));
    }
    if (Array.isArray(data.kitchenPermissions)) {
      this.kitchenPermissions = data.kitchenPermissions.map((p) => ({ ...p }));
    }
    if (Array.isArray(data.workshops)) {
      for (const w of data.workshops) {
        this.workshops.set(w.id, {
          ...w,
          orders: w.orders.map((o) => ({ ...o })),
        });
      }
    }
  }
}
