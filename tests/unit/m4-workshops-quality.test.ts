import { describe, expect, it } from 'vitest';
import {
  ItemKind,
  ItemQuality,
  MaterialId,
  OVERLAY_WORKSHOP_BASE,
  SKILL_RANK_NAMES,
  SkillId,
  StockpileCategory,
  WORKSHOP_KINDS,
  WORKSHOP_META,
  xpForNextSkillRank,
} from '../../src/shared/constants';
import { Mulberry32 } from '../../src/shared/rng';
import { SimEngine } from '../../src/sim/engine';
import {
  awardSkillXp,
  getItemCombatMultiplier,
  getItemValueMk,
  getSkillRankName,
  rollItemQuality,
} from '../../src/sim/workshops/skillQuality';

describe('F22: 8 Core 3x3 Workshops, Order Queues, Standing Orders & Clutter', () => {
  it('places all 8 workshops with 3x3 footprint, passableMask, and OVERLAY_WORKSHOP_BASE, and deconstructs cleanly', () => {
    const engine = new SimEngine(1337);
    engine.initWorld(1337, 'fortress');
    const z = engine.getSurfaceZ();

    // Spawn ample logs, boulders, and an anvil on surface
    for (let i = 0; i < 12; i++) {
      engine.itemStore.spawnItem({
        kind: ItemKind.LOG,
        category: StockpileCategory.WOOD,
        materialId: MaterialId.IRONBARK_OAK,
        label: 'Timber Log',
        x: 48,
        y: 48,
        z,
      });
      engine.itemStore.spawnItem({
        kind: ItemKind.BOULDER,
        category: StockpileCategory.STONE,
        materialId: MaterialId.SPECKLE_GRANITE,
        label: 'Granite Boulder',
        x: 48,
        y: 48,
        z,
      });
    }
    engine.itemStore.spawnItem({
      kind: ItemKind.FURNITURE,
      category: StockpileCategory.FURNITURE,
      materialId: MaterialId.RUSTSPIRE_ORE,
      label: "Smith's Anvil",
      x: 48,
      y: 48,
      z,
    });

    // Place all 8 workshops on flat clearing/meadow tiles
    WORKSHOP_KINDS.forEach((kind, idx) => {
      const wx = 38 + (idx % 4) * 4;
      const wy = 40 + Math.floor(idx / 4) * 4;
      // Ensure 3x3 is walkable floor for placement test
      for (let dy = 0; dy < 3; dy++) {
        for (let dx = 0; dx < 3; dx++) {
          const tIdx = engine.grid.index(wx + dx, wy + dy, z);
          engine.grid.shape[tIdx] = 1; // FLOOR
        }
      }
      engine.handleCommand({
        type: 'PLACE_BUILDING',
        kind,
        category: 'workshop',
        x: wx,
        y: wy,
        z,
      });
    });

    const snap = engine.flushFrameDelta(true).snapshot;
    expect(snap?.workshops).toHaveLength(8);

    // Verify OVERLAY_WORKSHOP_BASE and passableMask
    WORKSHOP_KINDS.forEach((kind, idx) => {
      const ws = snap?.workshops?.find((w) => w.kind === kind);
      expect(ws).toBeDefined();
      if (!ws) return;
      const ov = engine.grid.overlay[engine.grid.index(ws.x, ws.y, z)] & 0x01ff;
      expect(ov).toBe(OVERLAY_WORKSHOP_BASE + WORKSHOP_META[kind].index);

      // Center [4] is blocked in all 8 workshops
      expect(engine.workshopManager.isBlockedTile(ws.x + 1, ws.y + 1, z)).toBe(true);
      // Bottom-center [7] is passable in all 8 workshops
      expect(engine.workshopManager.isBlockedTile(ws.x + 1, ws.y + 2, z)).toBe(false);

      if (idx === 0) {
        // Inspect tile reports workshopId
        engine.handleCommand({ type: 'INSPECT_AT', x: ws.x, y: ws.y, z });
        const insp = engine.flushFrameDelta(true).snapshot?.inspected;
        expect(insp?.kind).toBe('tile');
        if (insp?.kind === 'tile') {
          expect(insp.workshopId).toBe(ws.id);
        }
      }
    });

    // Deconstruct first workshop and verify 3x3 overlay cleared
    const first = snap!.workshops![0];
    engine.handleCommand({
      type: 'DECONSTRUCT_BUILDING',
      workshopId: first.id,
      x: first.x,
      y: first.y,
      z,
    });
    const afterDeconstruct = engine.flushFrameDelta(true).snapshot;
    expect(afterDeconstruct?.workshops).toHaveLength(7);
    expect(engine.grid.overlay[engine.grid.index(first.x, first.y, z)]).toBe(0);
  });

  it('supports order queue operations, standing orders, clutter penalties, and crafting completion', () => {
    const engine = new SimEngine(2026);
    engine.initWorld(2026, 'fortress');
    const z = engine.getSurfaceZ();

    // Clear floor at (44..46, 44..46)
    for (let dy = 0; dy < 3; dy++) {
      for (let dx = 0; dx < 3; dx++) {
        engine.grid.shape[engine.grid.index(44 + dx, 44 + dy, z)] = 1;
      }
    }
    engine.itemStore.spawnItem({
      kind: ItemKind.LOG,
      category: StockpileCategory.WOOD,
      materialId: MaterialId.IRONBARK_OAK,
      label: 'Timber Log',
      x: 45,
      y: 45,
      z,
      stackCount: 5,
    });

    engine.handleCommand({
      type: 'PLACE_BUILDING',
      kind: 'woodwright',
      category: 'workshop',
      x: 44,
      y: 44,
      z,
    });
    const ws = engine.workshopManager.getWorkshops()[0];
    expect(ws).toBeDefined();

    // Queue 2 orders, test toggle_repeat, toggle_suspend, move_down, remove
    engine.handleCommand({
      type: 'QUEUE_WORKSHOP_ORDER',
      workshopId: ws.id,
      recipeId: 'woodwright_bunk',
      action: 'add',
    });
    engine.handleCommand({
      type: 'QUEUE_WORKSHOP_ORDER',
      workshopId: ws.id,
      recipeId: 'woodwright_table',
      action: 'add',
    });
    expect(ws.orders).toHaveLength(2);
    const firstOrderId = ws.orders[0].id;
    const secondOrderId = ws.orders[1].id;

    engine.handleCommand({
      type: 'QUEUE_WORKSHOP_ORDER',
      workshopId: ws.id,
      recipeId: 'woodwright_bunk',
      action: 'toggle_repeat',
      orderId: firstOrderId,
    });
    expect(ws.orders[0].repeat).toBe(true);

    engine.handleCommand({
      type: 'QUEUE_WORKSHOP_ORDER',
      workshopId: ws.id,
      recipeId: 'woodwright_bunk',
      action: 'toggle_suspend',
      orderId: firstOrderId,
    });
    expect(ws.orders[0].suspend).toBe(true);

    engine.handleCommand({
      type: 'QUEUE_WORKSHOP_ORDER',
      workshopId: ws.id,
      recipeId: 'woodwright_bunk',
      action: 'move_down',
      orderId: firstOrderId,
    });
    expect(ws.orders[1].id).toBe(firstOrderId);
    expect(ws.orders[0].id).toBe(secondOrderId);

    engine.handleCommand({
      type: 'QUEUE_WORKSHOP_ORDER',
      workshopId: ws.id,
      recipeId: 'woodwright_bunk',
      action: 'remove',
      orderId: firstOrderId,
    });
    expect(ws.orders).toHaveLength(1);

    // Clutter penalty when >10 items pile on workshop tiles
    for (let i = 0; i < 13; i++) {
      engine.itemStore.spawnItem({
        kind: ItemKind.BOULDER,
        category: StockpileCategory.STONE,
        materialId: MaterialId.SILT_SHALE,
        label: 'Clutter Stone',
        x: 44,
        y: 44,
        z,
      });
    }
    const clutterSnap = engine.flushFrameDelta(true).snapshot;
    expect(clutterSnap?.workshops?.[0].clutterCount).toBeGreaterThan(10);
    expect(clutterSnap?.workshops?.[0].clutterPenalty).toBeGreaterThan(0);

    // Step ticks until settler crafts the Dining Table
    engine.handleCommand({ type: 'STEP_TICKS', count: 160 });
    const craftedTable = engine.itemStore
      .getAllItems()
      .find((it) => it.kind === ItemKind.FURNITURE && it.label === 'Dining Table');
    expect(craftedTable).toBeDefined();

    // Enable standing order for Timber Blocks (threshold 8, stock 0) -> auto-queues
    engine.handleCommand({
      type: 'SET_STANDING_ORDER',
      ruleId: 'stand_timber_blocks',
      enabled: true,
      targetStock: 20,
      threshold: 8,
    });
    const afterStand = engine.flushFrameDelta(true).snapshot;
    const queuedStand = afterStand?.workshops?.[0].orders.some(
      (o) => o.recipeId === 'woodwright_blocks'
    );
    expect(queuedStand).toBe(true);
  });
});

describe('F23: Skill Progression (400+100*L) & 7-Tier Quality Formula', () => {
  it('advances through 16 skill ranks (Dabbling..Legendary) using 400 + 100*nextRank curve', () => {
    expect(SKILL_RANK_NAMES).toHaveLength(16);
    expect(getSkillRankName(0)).toBe('Dabbling');
    expect(getSkillRankName(5)).toBe('Proficient');
    expect(getSkillRankName(15)).toBe('Legendary');
    expect(xpForNextSkillRank(1)).toBe(500);
    expect(xpForNextSkillRank(15)).toBe(1900);

    const skills: Record<number, number> = {};
    const xp: Record<number, number> = {};

    // Cumulative XP to reach Rank 15 Legendary = sum_{L=1..15} (400 + 100*L) = 18,000
    const res = awardSkillXp(skills, xp, SkillId.CARPENTRY, 18000);
    expect(res.rankedUp).toBe(true);
    expect(res.rank).toBe(15);
    expect(getSkillRankName(res.rank)).toBe('Legendary');
  });

  it('rolls deterministic quality tiers scaled by skill rank and computes Relic multipliers', () => {
    const rngLow = new Mulberry32(77);
    const rngHigh = new Mulberry32(77);

    const qLow = rollItemQuality(0, rngLow);
    const qHigh = rollItemQuality(15, rngHigh);
    expect(qLow).toBe(ItemQuality.PLAIN);
    expect(qHigh).toBeGreaterThanOrEqual(ItemQuality.EXQUISITE);

    expect(getItemCombatMultiplier(ItemQuality.PLAIN)).toBe(1.0);
    expect(getItemCombatMultiplier(ItemQuality.MASTERCRAFT)).toBe(2.0);
    expect(getItemCombatMultiplier(ItemQuality.RELIC)).toBe(3.0);
    expect(getItemValueMk(100, ItemQuality.RELIC)).toBe(1200);
  });
});
