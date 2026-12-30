import {
  BOUGHKIN_TABOO_KINDS,
  BOUGHKIN_TABOO_MATERIALS,
  BUILDING_META,
  FactionId,
  type FactionIdValue,
  ItemKind,
  ItemQuality,
  MAP_HEIGHT,
  MAP_WIDTH,
  MAX_SETTLERS_CAP,
  MaterialId,
  type MerchantMood,
  OVERLAY_TRADE_POST,
  type SeasonName,
  SpriteId,
  StockpileCategory,
} from '../../shared/constants';
import type { Mulberry32 } from '../../shared/rng';
import type {
  AutoPauseModalInfo,
  TradeOfferItem,
  TradeStateSummary,
  UiAlert,
} from '../../shared/types';
import { getSeasonForTick } from '../farming/farmManager';
import type { ItemRecord, ItemStore } from '../items/itemStore';
import type { RoomManager } from '../rooms/roomManager';
import { getItemValueMk } from '../workshops/skillQuality';
import type { WorldGrid } from '../world/WorldGrid';
import { type MarkDirtyFn, isWalkable as isTileWalkable } from '../world/geometry';

export interface TradePostInstance {
  x: number;
  y: number;
  z: number;
}

export interface TraderEntity {
  id: number;
  name: string;
  isPackBeast: boolean;
  sprite: number;
  x: number;
  y: number;
  z: number;
  xFp: number;
  yFp: number;
  facing: number;
  hpPct: number;
}

export interface ActiveCaravan {
  factionId: FactionIdValue;
  factionName: string;
  isPackBeast: boolean;
  mood: MerchantMood;
  patiencePct: number;
  minProfitRatio: number;
  arrivalTick: number;
  departureTick: number;
  goods: TradeOfferItem[];
  stagedOfferIds: number[];
  requestedIds: number[];
}

const MOOD_MIN_PROFIT: Record<MerchantMood, number> = {
  ecstatic: 0.15,
  pleased: 0.25,
  willing: 0.35,
  impatient: 0.55,
  departed: 99,
};

const FACTION_NAMES: Record<number, string> = {
  [FactionId.CRAGHOLD_LEAGUE]: 'Craghold League',
  [FactionId.BOUGHKIN_CONCLAVE]: 'Boughkin Conclave',
  [FactionId.SUNREACH_FREEHOLDS]: 'Sunreach Freeholds',
};

export function isItemTabooForBoughkin(item: Pick<ItemRecord, 'kind' | 'label'>): boolean {
  if ((BOUGHKIN_TABOO_KINDS as readonly number[]).includes(item.kind)) {
    return true;
  }
  const lower = item.label.toLowerCase();
  return BOUGHKIN_TABOO_MATERIALS.some((mat) => lower.includes(mat));
}

export function estimateItemValueMk(item: ItemRecord): number {
  const base =
    item.kind === ItemKind.WEAPON || item.kind === ItemKind.ARMOR
      ? 30
      : item.kind === ItemKind.TOOL
        ? 25
        : item.kind === ItemKind.GEM
          ? 40
          : item.kind === ItemKind.FURNITURE
            ? 20
            : item.kind === ItemKind.SEED
              ? 12
              : 8;
  return getItemValueMk(base, item.quality) * Math.max(1, item.stackCount);
}

export class TradeManager {
  private tradePost: TradePostInstance | null = null;
  private activeCaravan: ActiveCaravan | null = null;
  private traders: TraderEntity[] = [];
  private nextTraderId = 30000;
  private nextCaravanItemId = 90000;
  private pendingRemovedIds: number[] = [];
  private lastCaravanSeasonKey = '';
  private lastMigrantSeasonKey = '';
  private cragholdReportedWealthMk = 0;
  private factionHostile = new Set<FactionIdValue>();

  clear(): void {
    this.tradePost = null;
    this.activeCaravan = null;
    this.traders = [];
    this.nextTraderId = 30000;
    this.nextCaravanItemId = 90000;
    this.pendingRemovedIds = [];
    this.lastCaravanSeasonKey = '';
    this.lastMigrantSeasonKey = '';
    this.cragholdReportedWealthMk = 0;
    this.factionHostile.clear();
  }

  hasTradePost(): boolean {
    return this.tradePost !== null;
  }

  getTradePost(): TradePostInstance | null {
    return this.tradePost ? { ...this.tradePost } : null;
  }

  getTraders(): TraderEntity[] {
    return this.traders;
  }

  getActiveCaravan(): ActiveCaravan | null {
    return this.activeCaravan;
  }

  getActiveCaravanFactionId(): FactionIdValue | undefined {
    return this.activeCaravan?.factionId;
  }

  isFactionHostile(factionId: FactionIdValue): boolean {
    return this.factionHostile.has(factionId);
  }

  drainRemovedIds(): number[] {
    if (this.pendingRemovedIds.length === 0) return [];
    const out = [...this.pendingRemovedIds];
    this.pendingRemovedIds.length = 0;
    return out;
  }

  placeTradePost(
    grid: WorldGrid,
    itemStore: ItemStore,
    x: number,
    y: number,
    z: number,
    markDirty?: MarkDirtyFn,
    alerts?: UiAlert[],
    tick = 0
  ): TradePostInstance | null {
    if (this.tradePost) return null;
    if (x < 0 || y < 0 || x + 4 >= MAP_WIDTH || y + 4 >= MAP_HEIGHT) return null;

    for (let dy = 0; dy < 5; dy++) {
      for (let dx = 0; dx < 5; dx++) {
        if (!isTileWalkable(grid, x + dx, y + dy, z)) {
          return null;
        }
      }
    }

    const meta = BUILDING_META.trade_post;
    const items = itemStore
      .getAllItems()
      .filter((it) => !it.forbidden && it.reservedByJobId === undefined);
    const chosen: Array<{ item: ItemRecord; take: number }> = [];
    let needed = meta.buildCost[0]?.count ?? 3;
    for (const it of items) {
      if (needed <= 0) break;
      if (it.kind === ItemKind.LOG || it.kind === ItemKind.BOULDER) {
        const take = Math.min(needed, it.stackCount);
        chosen.push({ item: it, take });
        needed -= take;
      }
    }
    if (needed > 0) {
      alerts?.unshift({
        id: `tp-fail-${tick}`,
        tick,
        severity: 'warn',
        text: 'Cannot place Trade Post: requires 3 Timber Logs or Stone Boulders',
        x,
        y,
        z,
      });
      return null;
    }

    for (const { item: it, take } of chosen) {
      if (it.stackCount > take) it.stackCount -= take;
      else itemStore.removeItem(it.id);
    }

    this.tradePost = { x, y, z };
    for (let dy = 0; dy < 5; dy++) {
      for (let dx = 0; dx < 5; dx++) {
        grid.overlay[grid.index(x + dx, y + dy, z)] = OVERLAY_TRADE_POST;
        markDirty?.(x + dx, y + dy, z);
      }
    }
    alerts?.unshift({
      id: `tp-ok-${tick}`,
      tick,
      severity: 'info',
      text: 'Trade Post (5×5) constructed!',
      x: x + 2,
      y: y + 2,
      z,
    });
    return { ...this.tradePost };
  }

  /**
   * Checks if a 3x3 wagon path (or 1-tile pack beast path) exists from any map edge to Trade Post.
   */
  checkWagonPath(grid: WorldGrid, isPackBeast = false): boolean {
    if (!this.tradePost) return false;
    const tp = this.tradePost;
    const goalX = tp.x + 2;
    const goalY = tp.y + 2;
    const z = tp.z;

    const isClear = (cx: number, cy: number): boolean => {
      if (!isPackBeast) {
        if (cx < 1 || cy < 1 || cx >= MAP_WIDTH - 1 || cy >= MAP_HEIGHT - 1) return false;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            if (!isTileWalkable(grid, cx + dx, cy + dy, z)) return false;
          }
        }
        return true;
      }
      return cx >= 0 && cy >= 0 && cx < MAP_WIDTH && cy < MAP_HEIGHT && isTileWalkable(grid, cx, cy, z);
    };

    const visited = new Uint8Array(MAP_WIDTH * MAP_HEIGHT);
    const queue: number[] = [];

    // Seed from map edges (offset 1 for 3x3 wagon)
    const minCoord = isPackBeast ? 0 : 1;
    const maxX = isPackBeast ? MAP_WIDTH - 1 : MAP_WIDTH - 2;
    const maxY = isPackBeast ? MAP_HEIGHT - 1 : MAP_HEIGHT - 2;

    for (let x = minCoord; x <= maxX; x++) {
      for (const y of [minCoord, maxY]) {
        if (isClear(x, y)) {
          const k = y * MAP_WIDTH + x;
          visited[k] = 1;
          queue.push(k);
        }
      }
    }
    for (let y = minCoord + 1; y < maxY; y++) {
      for (const x of [minCoord, maxX]) {
        if (isClear(x, y)) {
          const k = y * MAP_WIDTH + x;
          visited[k] = 1;
          queue.push(k);
        }
      }
    }

    let head = 0;
    const dirs = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ];
    while (head < queue.length) {
      const curr = queue[head++];
      const cx = curr % MAP_WIDTH;
      const cy = Math.floor(curr / MAP_WIDTH);
      if (Math.abs(cx - goalX) <= 2 && Math.abs(cy - goalY) <= 2) {
        return true;
      }
      for (const [dx, dy] of dirs) {
        const nx = cx + dx;
        const ny = cy + dy;
        if (nx < minCoord || nx > maxX || ny < minCoord || ny > maxY) continue;
        const nk = ny * MAP_WIDTH + nx;
        if (visited[nk]) continue;
        if (!isClear(nx, ny)) continue;
        visited[nk] = 1;
        queue.push(nk);
      }
    }
    return false;
  }

  triggerCaravan(
    factionId: FactionIdValue,
    grid: WorldGrid,
    tick: number,
    rng: Mulberry32,
    alerts: UiAlert[],
    onAutoPause?: (modal: AutoPauseModalInfo, reason: string) => void,
    diplomacyModifier = 0
  ): ActiveCaravan | null {
    if (!this.tradePost) return null;
    if (this.factionHostile.has(factionId)) return null;

    const isPackBeast = factionId === FactionId.BOUGHKIN_CONCLAVE;
    if (!this.checkWagonPath(grid, isPackBeast)) {
      alerts.unshift({
        id: `tp-blocked-${tick}`,
        tick,
        severity: 'warn',
        text: `${FACTION_NAMES[factionId] ?? 'Caravan'} could not reach Trade Post (${isPackBeast ? '1-tile' : '3×3'} path blocked)`,
        x: this.tradePost.x + 2,
        y: this.tradePost.y + 2,
        z: this.tradePost.z,
      });
      return null;
    }

    const mod = Math.max(-0.15, Math.min(0.15, diplomacyModifier));
    const goods = this.generateCaravanGoods(factionId, rng);
    const caravan: ActiveCaravan = {
      factionId,
      factionName: FACTION_NAMES[factionId] ?? 'Merchant Caravan',
      isPackBeast,
      mood: 'willing',
      patiencePct: 100,
      minProfitRatio: MOOD_MIN_PROFIT.willing,
      arrivalTick: tick,
      departureTick: tick + Math.round(2400 * (1 + mod)),
      goods,
      stagedOfferIds: [],
      requestedIds: [],
    };
    this.activeCaravan = caravan;

    // Spawn Trader & Pack Beast entities near Trade Post
    this.dismissTradersOnly();
    const tp = this.tradePost;
    this.traders.push({
      id: this.nextTraderId++,
      name: `${caravan.factionName} Merchant`,
      isPackBeast: false,
      sprite: SpriteId.SETTLER_WOODWRIGHT,
      x: tp.x + 2,
      y: tp.y + 2,
      z: tp.z,
      xFp: (tp.x + 2) * 256,
      yFp: (tp.y + 2) * 256,
      facing: 2,
      hpPct: 100,
    });
    if (isPackBeast) {
      this.traders.push({
        id: this.nextTraderId++,
        name: 'Boughkin Pack Beast',
        isPackBeast: true,
        sprite: SpriteId.SETTLER_STONECUTTER,
        x: tp.x + 1,
        y: tp.y + 2,
        z: tp.z,
        xFp: (tp.x + 1) * 256,
        yFp: (tp.y + 2) * 256,
        facing: 2,
        hpPct: 100,
      });
    }

    alerts.unshift({
      id: `caravan-${tick}`,
      tick,
      severity: 'info',
      text: `${caravan.factionName} caravan arrived at Trade Post!`,
      x: tp.x + 2,
      y: tp.y + 2,
      z: tp.z,
    });
    onAutoPause?.(
      {
        hook: 'CARAVAN_ARRIVED',
        title: `${caravan.factionName} Arrived`,
        detail: `${caravan.factionName} ${isPackBeast ? 'pack-beast envoy' : 'wagons'} reached your Trade Post.`,
        x: tp.x + 2,
        y: tp.y + 2,
        z: tp.z,
      },
      'Caravan Arrived'
    );
    return caravan;
  }

  private generateCaravanGoods(factionId: FactionIdValue, rng: Mulberry32): TradeOfferItem[] {
    const mkItem = (
      label: string,
      kind: TradeOfferItem['kind'],
      valueMk: number,
      stackCount: number
    ): TradeOfferItem => ({
      id: this.nextCaravanItemId++,
      label,
      kind,
      valueMk,
      stackCount,
      tabooForBoughkin: false,
    });

    if (factionId === FactionId.BOUGHKIN_CONCLAVE) {
      return [
        mkItem('Sunplum Fruit', ItemKind.FOOD, 10, rng.nextInt(4, 8)),
        mkItem('Crimsonberry Seeds', ItemKind.SEED, 15, 3),
        mkItem('Woven Cloth', ItemKind.CLOTH, 18, 4),
        mkItem('Azure Plant Dye', ItemKind.CLOTH, 22, 2),
        mkItem('Living-Bark Trinket', ItemKind.GEM, 45, 1),
      ];
    }
    if (factionId === FactionId.SUNREACH_FREEHOLDS) {
      return [
        mkItem('Tanned Hide', ItemKind.LEATHER, 16, 4),
        mkItem('Woven Cloth', ItemKind.CLOTH, 14, 4),
        mkItem('Cured Meat', ItemKind.FOOD, 12, 6),
        mkItem('Copper Ingot', ItemKind.BOULDER, 24, 3),
        mkItem('Bronze Broadaxe', ItemKind.WEAPON, 55, 1),
      ];
    }
    // Craghold League
    return [
      mkItem('Iron Mining Pick', ItemKind.TOOL, 50, 1),
      mkItem('Steel Shortsword', ItemKind.WEAPON, 85, 1),
      mkItem('Iron Plate Cuirass', ItemKind.ARMOR, 90, 1),
      mkItem("Forged Iron Smith's Anvil", ItemKind.TOOL, 120, 1),
      mkItem('Glowcap Ale', ItemKind.DRINK, 8, 10),
      mkItem('Glowcap Spores', ItemKind.SEED, 15, 4),
    ];
  }

  private dismissTradersOnly(): void {
    for (const t of this.traders) {
      this.pendingRemovedIds.push(t.id);
    }
    this.traders = [];
  }

  dismissCaravan(): void {
    this.activeCaravan = null;
    this.dismissTradersOnly();
  }

  handleAction(
    action: string,
    offerItemIds: number[] | undefined,
    requestItemIds: number[] | undefined,
    itemStore: ItemStore,
    alerts: UiAlert[],
    tick: number,
    onWealthGain?: (deltaMk: number) => void,
    diplomacyModifier = 0
  ): void {
    const c = this.activeCaravan;
    if (!c) return;

    switch (action) {
      case 'stage_goods': {
        for (const id of offerItemIds ?? []) {
          if (!c.stagedOfferIds.includes(id) && itemStore.getItem(id)) {
            c.stagedOfferIds.push(id);
          }
        }
        break;
      }

      case 'unstage_goods': {
        const removeSet = new Set(offerItemIds ?? []);
        c.stagedOfferIds = c.stagedOfferIds.filter((id) => !removeSet.has(id));
        break;
      }

      case 'toggle_request': {
        for (const id of requestItemIds ?? []) {
          const idx = c.requestedIds.indexOf(id);
          if (idx >= 0) c.requestedIds.splice(idx, 1);
          else if (c.goods.some((g) => g.id === id)) c.requestedIds.push(id);
        }
        break;
      }

      case 'propose': {
        // Check Boughkin taboo
        if (c.factionId === FactionId.BOUGHKIN_CONCLAVE) {
          const hasTaboo = c.stagedOfferIds.some((id) => {
            const it = itemStore.getItem(id);
            return it ? isItemTabooForBoughkin(it) : false;
          });
          if (hasTaboo) {
            c.mood = 'departed';
            c.patiencePct = 0;
            alerts.unshift({
              id: `boughkin-taboo-${tick}`,
              tick,
              severity: 'critical',
              text: 'Boughkin Conclave offended by wood/bone/charcoal/leather offer and departed!',
            });
            this.dismissCaravan();
            return;
          }
        }

        const { offeredMk, requestedMk, profitRatio } = this.computeOfferTotals(
          c,
          itemStore,
          diplomacyModifier
        );
        if (requestedMk <= 0 || c.requestedIds.length === 0) return;

        if (profitRatio >= c.minProfitRatio && offeredMk >= requestedMk) {
          // Trade accepted!
          const tp = this.tradePost ?? { x: 48, y: 48, z: 3 };
          for (const id of c.stagedOfferIds) {
            itemStore.removeItem(id);
          }
          for (const reqId of c.requestedIds) {
            const good = c.goods.find((g) => g.id === reqId);
            if (!good) continue;
            itemStore.spawnItem({
              kind: good.kind,
              materialId: MaterialId.TIMBER_PLANK,
              label: good.label,
              x: tp.x + 2,
              y: tp.y + 2,
              z: tp.z,
              stackCount: good.stackCount,
              quality: ItemQuality.FINE,
            });
          }
          c.goods = c.goods.filter((g) => !c.requestedIds.includes(g.id));
          c.stagedOfferIds = [];
          c.requestedIds = [];
          c.patiencePct = Math.min(100, c.patiencePct + 15);
          c.mood = profitRatio >= 0.5 ? 'ecstatic' : 'pleased';
          c.minProfitRatio = MOOD_MIN_PROFIT[c.mood];
          onWealthGain?.(offeredMk);
          alerts.unshift({
            id: `trade-ok-${tick}`,
            tick,
            severity: 'info',
            text: `Trade accepted by ${c.factionName}!`,
          });
        } else {
          // Rejected: lower patience & mood
          c.patiencePct = Math.max(0, c.patiencePct - 30);
          if (c.patiencePct <= 0) {
            c.mood = 'departed';
            alerts.unshift({
              id: `trade-leave-${tick}`,
              tick,
              severity: 'warn',
              text: `${c.factionName} lost patience and departed.`,
            });
            this.dismissCaravan();
            return;
          }
          c.mood = c.patiencePct < 40 ? 'impatient' : 'willing';
          c.minProfitRatio = MOOD_MIN_PROFIT[c.mood];
        }
        break;
      }

      case 'gift': {
        if (c.stagedOfferIds.length === 0) return;
        if (c.factionId === FactionId.BOUGHKIN_CONCLAVE) {
          const hasTaboo = c.stagedOfferIds.some((id) => {
            const it = itemStore.getItem(id);
            return it ? isItemTabooForBoughkin(it) : false;
          });
          if (hasTaboo) {
            c.mood = 'departed';
            alerts.unshift({
              id: `boughkin-gift-taboo-${tick}`,
              tick,
              severity: 'critical',
              text: 'Boughkin Conclave rejected taboo gift and departed!',
            });
            this.dismissCaravan();
            return;
          }
        }
        for (const id of c.stagedOfferIds) {
          itemStore.removeItem(id);
        }
        c.stagedOfferIds = [];
        c.patiencePct = Math.min(100, c.patiencePct + 30);
        c.mood = 'ecstatic';
        c.minProfitRatio = MOOD_MIN_PROFIT.ecstatic;
        alerts.unshift({
          id: `gift-ok-${tick}`,
          tick,
          severity: 'info',
          text: `${c.factionName} is ecstatic about your generous gift!`,
        });
        break;
      }

      case 'seize': {
        const tp = this.tradePost ?? { x: 48, y: 48, z: 3 };
        for (const good of c.goods) {
          itemStore.spawnItem({
            kind: good.kind,
            category: StockpileCategory.FINISHED_GOODS,
            materialId: MaterialId.TIMBER_PLANK,
            label: good.label,
            x: tp.x + 2,
            y: tp.y + 2,
            z: tp.z,
            stackCount: good.stackCount,
            quality: ItemQuality.PLAIN,
          });
        }
        this.factionHostile.add(c.factionId);
        alerts.unshift({
          id: `seize-${tick}`,
          tick,
          severity: 'critical',
          text: `Seized goods from ${c.factionName}! Trust destroyed.`,
        });
        this.dismissCaravan();
        break;
      }

      case 'dismiss': {
        this.dismissCaravan();
        break;
      }
    }
  }

  private computeOfferTotals(
    c: ActiveCaravan,
    itemStore: ItemStore,
    diplomacyModifier = 0
  ): { offeredMk: number; requestedMk: number; profitRatio: number } {
    let offeredMk = 0;
    for (const id of c.stagedOfferIds) {
      const it = itemStore.getItem(id);
      if (it) offeredMk += estimateItemValueMk(it);
    }
    let rawRequestedMk = 0;
    for (const id of c.requestedIds) {
      const g = c.goods.find((item) => item.id === id);
      if (g) rawRequestedMk += g.valueMk * g.stackCount;
    }
    const mod = Math.max(-0.15, Math.min(0.15, diplomacyModifier));
    const requestedMk =
      rawRequestedMk > 0 ? Math.max(1, Math.round(rawRequestedMk * (1 - mod))) : 0;
    const profitRatio =
      requestedMk > 0 ? Number(((offeredMk - requestedMk) / requestedMk).toFixed(2)) : 0;
    return { offeredMk, requestedMk, profitRatio };
  }

  stepTick(
    grid: WorldGrid,
    tick: number,
    rng: Mulberry32,
    hasActiveSiege: boolean,
    createdWealthMk: number,
    currentPop: number,
    roomManager: RoomManager,
    alerts: UiAlert[],
    onAutoPause: (modal: AutoPauseModalInfo, reason: string) => void,
    onSpawnMigrants: (count: number) => void,
    diplomacyModifier = 0
  ): void {
    // 1. Depart caravan when timer expires
    if (this.activeCaravan && tick >= this.activeCaravan.departureTick) {
      if (this.activeCaravan.factionId === FactionId.CRAGHOLD_LEAGUE) {
        this.cragholdReportedWealthMk = Math.max(this.cragholdReportedWealthMk, createdWealthMk);
      }
      alerts.unshift({
        id: `caravan-dep-${tick}`,
        tick,
        severity: 'info',
        text: `${this.activeCaravan.factionName} caravan departed.`,
      });
      this.dismissCaravan();
    }

    // 2. Seasonal caravan arrival check
    const season: SeasonName = getSeasonForTick(tick);
    const year = Math.floor(tick / (120 * 28 * 12)) + 1;
    const seasonKey = `${year}:${season}`;
    const mod = Math.max(-0.15, Math.min(0.15, diplomacyModifier));

    if (
      this.tradePost &&
      !this.activeCaravan &&
      !hasActiveSiege &&
      seasonKey !== this.lastCaravanSeasonKey &&
      tick % 120 === 1
    ) {
      const faction: FactionIdValue | null =
        season === 'Spring'
          ? FactionId.BOUGHKIN_CONCLAVE
          : season === 'Summer'
            ? FactionId.SUNREACH_FREEHOLDS
            : season === 'Autumn'
              ? FactionId.CRAGHOLD_LEAGUE
              : mod >= 0.08
                ? FactionId.SUNREACH_FREEHOLDS
                : null;
      if (faction !== null) {
        this.lastCaravanSeasonKey = seasonKey;
        this.triggerCaravan(faction, grid, tick, rng, alerts, onAutoPause, mod);
      }
    }

    // 3. Winter/Spring wealth & housing-driven migrant waves
    if (
      (season === 'Winter' || season === 'Spring') &&
      year >= 1 &&
      tick > 120 &&
      !hasActiveSiege &&
      seasonKey !== this.lastMigrantSeasonKey &&
      tick % 120 === 5
    ) {
      this.lastMigrantSeasonKey = seasonKey;
      const effectiveWealth = Math.max(createdWealthMk, this.cragholdReportedWealthMk);
      const bunks = roomManager.getFurniture().filter((f) => f.kind === 'bunk' && f.installed).length;
      const wealthBonus = Math.min(6, Math.floor(effectiveWealth / 2000));
      const housingBonus = Math.min(4, Math.floor(bunks / 3));
      const rawCount = Math.max(2, Math.min(10, 2 + wealthBonus + housingBonus));
      const roomLeft = Math.max(0, MAX_SETTLERS_CAP - currentPop);
      const count = Math.min(rawCount, roomLeft);
      if (count > 0) {
        onSpawnMigrants(count);
      }
    }
  }

  toSummary(
    grid: WorldGrid,
    itemStore: ItemStore,
    hasAppraiser: boolean,
    diplomacyModifier = 0
  ): TradeStateSummary {
    const hasTp = this.tradePost !== null;
    const isPackBeast = this.activeCaravan?.isPackBeast ?? false;
    const wagonPathClear = hasTp ? this.checkWagonPath(grid, isPackBeast) : false;

    if (!this.activeCaravan) {
      return {
        hasTradePost: hasTp,
        wagonPathClear,
        activeCaravan: null,
      };
    }

    const c = this.activeCaravan;
    const { offeredMk, requestedMk, profitRatio } = this.computeOfferTotals(
      c,
      itemStore,
      diplomacyModifier
    );
    return {
      hasTradePost: hasTp,
      wagonPathClear,
      activeCaravan: {
        factionId: c.factionId,
        factionName: c.factionName,
        isPackBeast: c.isPackBeast,
        mood: c.mood,
        patiencePct: c.patiencePct,
        minProfitRatio: c.minProfitRatio,
        arrivalTick: c.arrivalTick,
        departureTick: c.departureTick,
        goods: c.goods.map((g) => ({ ...g })),
        stagedOfferIds: [...c.stagedOfferIds],
        requestedIds: [...c.requestedIds],
        offeredMk: hasAppraiser ? offeredMk : Math.round(offeredMk / 10) * 10,
        requestedMk: hasAppraiser ? requestedMk : Math.round(requestedMk / 10) * 10,
        profitRatio,
        appraisesExact: hasAppraiser,
      },
    };
  }

  serialize(): {
    tradePost: TradePostInstance | null;
    activeCaravan: ActiveCaravan | null;
    traders: TraderEntity[];
    nextTraderId: number;
    nextCaravanItemId: number;
    lastCaravanSeasonKey: string;
    lastMigrantSeasonKey: string;
    cragholdReportedWealthMk: number;
    factionHostile: FactionIdValue[];
  } {
    return {
      tradePost: this.tradePost ? { ...this.tradePost } : null,
      activeCaravan: this.activeCaravan
        ? {
            ...this.activeCaravan,
            goods: this.activeCaravan.goods.map((g) => ({ ...g })),
            stagedOfferIds: [...this.activeCaravan.stagedOfferIds],
            requestedIds: [...this.activeCaravan.requestedIds],
          }
        : null,
      traders: this.traders.map((t) => ({ ...t })),
      nextTraderId: this.nextTraderId,
      nextCaravanItemId: this.nextCaravanItemId,
      lastCaravanSeasonKey: this.lastCaravanSeasonKey,
      lastMigrantSeasonKey: this.lastMigrantSeasonKey,
      cragholdReportedWealthMk: this.cragholdReportedWealthMk,
      factionHostile: Array.from(this.factionHostile),
    };
  }

  restore(data?: {
    tradePost?: TradePostInstance | null;
    activeCaravan?: ActiveCaravan | null;
    traders?: TraderEntity[];
    nextTraderId?: number;
    nextCaravanItemId?: number;
    lastCaravanSeasonKey?: string;
    lastMigrantSeasonKey?: string;
    cragholdReportedWealthMk?: number;
    factionHostile?: FactionIdValue[];
  }): void {
    this.clear();
    if (!data) return;
    this.tradePost = data.tradePost ? { ...data.tradePost } : null;
    this.activeCaravan = data.activeCaravan
      ? {
          ...data.activeCaravan,
          goods: (data.activeCaravan.goods ?? []).map((g) => ({ ...g })),
          stagedOfferIds: [...(data.activeCaravan.stagedOfferIds ?? [])],
          requestedIds: [...(data.activeCaravan.requestedIds ?? [])],
        }
      : null;
    this.traders = (data.traders ?? []).map((t) => ({ ...t }));
    this.nextTraderId = data.nextTraderId ?? 30000;
    this.nextCaravanItemId = data.nextCaravanItemId ?? 90000;
    this.lastCaravanSeasonKey = data.lastCaravanSeasonKey ?? '';
    this.lastMigrantSeasonKey = data.lastMigrantSeasonKey ?? '';
    this.cragholdReportedWealthMk = data.cragholdReportedWealthMk ?? 0;
    this.factionHostile = new Set(data.factionHostile ?? []);
  }
}
