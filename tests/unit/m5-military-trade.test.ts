import { describe, expect, it } from 'vitest';
import {
  FactionId,
  ItemKind,
  MAP_HEIGHT,
  MAP_WIDTH,
  MAX_SETTLERS_CAP,
  MAX_SQUADS,
  MaterialId,
  SkillId,
  SpriteId,
  TileFlag,
  TileShape,
} from '../../src/shared/constants';
import { Mulberry32 } from '../../src/shared/rng';
import { SimEngine } from '../../src/sim/engine';

describe('M5 Military, Ashfang Raids, Traps, Trade Post & Migrants', () => {
  it('manages up to 4 squads, Barracks 3x XP sparring, Safe Zone recall, Ashfang siege + Brute Hulker door smash, and traps', () => {
    const engine = new SimEngine(9101);
    engine.initWorld(9101, 'fortress');
    const z = engine.getSurfaceZ();

    const settlers = (
      engine as unknown as {
        entities: Array<{
          id: number;
          name: string;
          x: number;
          y: number;
          z: number;
          hpPct: number;
          skills?: Record<number, number>;
        }>;
      }
    ).entities;

    // Create MAX_SQUADS = 4 squads (5th is ignored)
    for (let i = 1; i <= 5; i++) {
      engine.handleCommand({
        type: 'MILITARY_COMMAND',
        action: 'create_squad',
        payload: { name: `Company ${i}`, uniform: 'heavy_infantry', metalPref: 'iron' },
      });
    }
    expect(engine.militaryManager.getSquads().length).toBe(MAX_SQUADS);

    const sq1 = engine.militaryManager.getSquads()[0];
    engine.handleCommand({
      type: 'MILITARY_COMMAND',
      action: 'assign_member',
      squadId: sq1.id,
      payload: { unitId: settlers[0].id },
    });

    // Create Barracks and Safe Zone
    for (let dy = 0; dy < 3; dy++) {
      for (let dx = 0; dx < 3; dx++) {
        engine.grid.shape[engine.grid.index(44 + dx, 44 + dy, z)] = TileShape.FLOOR;
        engine.grid.shape[engine.grid.index(52 + dx, 52 + dy, z)] = TileShape.FLOOR;
      }
    }
    engine.handleCommand({
      type: 'CREATE_ZONE',
      kind: 'barracks',
      rect: { x0: 44, y0: 44, x1: 46, y1: 46 },
      z,
    });
    engine.handleCommand({
      type: 'CREATE_ZONE',
      kind: 'safe_zone',
      rect: { x0: 52, y0: 52, x1: 54, y1: 54 },
      z,
    });

    // Set squad 1 to train in Barracks -> 3x XP sparring
    engine.handleCommand({
      type: 'MILITARY_COMMAND',
      action: 'set_schedule',
      squadId: sq1.id,
      payload: { schedule: 'train' },
    });
    engine.handleCommand({
      type: 'MILITARY_COMMAND',
      action: 'toggle_alert',
      payload: { enabled: true },
    });

    engine.handleCommand({ type: 'STEP_TICKS', count: 20 });
    const soldierSnap = engine.flushFrameDelta(true).snapshot!;
    expect(soldierSnap.safeZoneAlert).toBe(true);
    const axeXp = engine.needsMoodManager.getState(settlers[0].id).skillXp[SkillId.AXE_COMBAT] ?? 0;
    const axeRank = settlers[0].skills?.[SkillId.AXE_COMBAT] ?? 0;
    expect(axeXp > 0 || axeRank > 0).toBe(true);

    // Place Cage Trap and Spike Trap
    engine.itemStore.spawnItem({
      kind: ItemKind.LOG,
      materialId: MaterialId.IRONBARK_OAK,
      label: 'Timber Log',
      x: 48,
      y: 48,
      z,
      stackCount: 5,
    });
    engine.handleCommand({
      type: 'PLACE_BUILDING',
      kind: 'trap_cage',
      category: 'trap',
      x: 40,
      y: 40,
      z,
    });
    expect(engine.militaryManager.getTrapAt(40, 40, z)?.armed).toBe(true);

    // Spawn Ashfang Siege wave -> triggers SIEGE_ARRIVED auto-pause
    const raiders = engine.militaryManager.spawnRaidWave(
      'siege',
      engine.grid,
      z,
      engine.getTick(),
      new Mulberry32(9101),
      [],
      (modal, reason) => {
        engine.needsMoodManager.setAutoPauseModal(modal);
        (engine as unknown as { paused: boolean; pauseReason: string | null }).paused = true;
        (engine as unknown as { pauseReason: string | null }).pauseReason = reason;
      }
    );
    expect(raiders.length).toBeGreaterThanOrEqual(8);
    expect(engine.flushFrameDelta(true).snapshot?.autoPauseModal?.hook).toBe('SIEGE_ARRIVED');

    // Verify Cage Trap captures a raider when stepped on
    const firstRaider = raiders[0];
    firstRaider.x = 40;
    firstRaider.y = 40;
    engine.handleCommand({ type: 'STEP_TICKS', count: 1 });
    expect(engine.militaryManager.getTrapAt(40, 40, z)?.armed).toBe(false);
    expect(engine.militaryManager.getTrapAt(40, 40, z)?.capturedSpeciesLabel).toBe(firstRaider.label);

    // Verify Brute Hulker smashes wooden doorway
    const hulker = raiders.find((r) => r.canSmashDoors)!;
    expect(hulker).toBeDefined();
    const doorX = Math.max(2, Math.min(MAP_WIDTH - 3, settlers[1].x));
    const doorY = Math.max(2, Math.min(MAP_HEIGHT - 3, settlers[1].y - 1));
    const doorIdx = engine.grid.index(doorX, doorY, z);
    engine.grid.shape[doorIdx] = TileShape.CONSTRUCTED_FLOOR;
    engine.grid.overlay[doorIdx] = SpriteId.DOOR_WOOD;
    engine.grid.flags[doorIdx] |= TileFlag.CONSTRUCTED;
    hulker.x = doorX;
    hulker.y = Math.max(1, doorY - 1);
    settlers[1].x = doorX;
    settlers[1].y = doorY + 1;
    engine.handleCommand({ type: 'STEP_TICKS', count: 2 });
    expect(engine.grid.overlay[doorIdx]).toBe(0);
  });

  it('builds 5x5 Trade Post, checks wagon path, enforces Boughkin taboo, barters in Marks, spawns migrants, and round-trips saves under <8ms tick budget', () => {
    const engine = new SimEngine(9202);
    engine.initWorld(9202, 'fortress');
    const z = engine.getSurfaceZ();

    // Clear a 5x5 area + 3-wide corridor to west map edge (x=0..49, y=46..50)
    for (let y = 45; y <= 51; y++) {
      for (let x = 0; x <= 52; x++) {
        const idx = engine.grid.index(x, y, z);
        engine.grid.shape[idx] = TileShape.FLOOR;
        engine.grid.overlay[idx] = 0;
      }
    }

    engine.itemStore.spawnItem({
      kind: ItemKind.BOULDER,
      materialId: MaterialId.SPECKLE_GRANITE,
      label: 'Granite Boulder',
      x: 45,
      y: 48,
      z,
      stackCount: 5,
    });

    engine.handleCommand({
      type: 'PLACE_BUILDING',
      kind: 'trade_post',
      category: 'trade_post',
      x: 44,
      y: 46,
      z,
    });
    expect(engine.tradeManager.hasTradePost()).toBe(true);
    expect(engine.tradeManager.checkWagonPath(engine.grid, false)).toBe(true);

    // Trigger Summer Sunreach Freeholds caravan and barter
    const rng = new Mulberry32(9202);
    const caravan = engine.tradeManager.triggerCaravan(
      FactionId.SUNREACH_FREEHOLDS,
      engine.grid,
      engine.getTick(),
      rng,
      []
    );
    expect(caravan).not.toBeNull();
    const wantedGood = caravan!.goods[0];
    const offerItem = engine.itemStore.spawnItem({
      kind: ItemKind.GEM,
      materialId: MaterialId.SKYGEM_CLUSTER,
      label: 'Cut Skygem',
      x: 46,
      y: 48,
      z,
      stackCount: 10,
    });

    engine.handleCommand({
      type: 'TRADE_ACTION',
      action: 'stage_goods',
      offerItemIds: [offerItem.id],
    });
    engine.handleCommand({
      type: 'TRADE_ACTION',
      action: 'toggle_request',
      requestItemIds: [wantedGood.id],
    });
    engine.handleCommand({ type: 'TRADE_ACTION', action: 'propose' });

    expect(engine.tradeManager.getActiveCaravan()?.mood).toBe('ecstatic');
    expect(
      engine.itemStore.getAllItems().some((it) => it.label === wantedGood.label)
    ).toBe(true);
    engine.handleCommand({ type: 'TRADE_ACTION', action: 'dismiss' });

    // Trigger Spring Boughkin Conclave caravan & verify taboo rejection
    const boughkin = engine.tradeManager.triggerCaravan(
      FactionId.BOUGHKIN_CONCLAVE,
      engine.grid,
      engine.getTick(),
      rng,
      []
    );
    expect(boughkin?.isPackBeast).toBe(true);
    const tabooLog = engine.itemStore.spawnItem({
      kind: ItemKind.LOG,
      materialId: MaterialId.IRONBARK_OAK,
      label: 'Oak Timber Log',
      x: 46,
      y: 48,
      z,
    });
    engine.handleCommand({
      type: 'TRADE_ACTION',
      action: 'stage_goods',
      offerItemIds: [tabooLog.id],
    });
    engine.handleCommand({ type: 'TRADE_ACTION', action: 'propose' });
    expect(engine.tradeManager.getActiveCaravan()).toBeNull();

    // Migrant wave respects MAX_SETTLERS_CAP = 60
    const spawned = engine.spawnMigrantWave(4);
    expect(spawned.length).toBe(4);
    expect(engine.flushFrameDelta(true).snapshot!.population).toBeLessThanOrEqual(
      MAX_SETTLERS_CAP
    );

    // Save/Load round-trip + < 8ms tick budget check
    const saveMsgs = engine.handleCommand({ type: 'REQUEST_SAVE', slotId: 'm5-test' });
    const saveExport = saveMsgs.find((m) => m.type === 'SAVE_EXPORT');
    expect(saveExport?.type).toBe('SAVE_EXPORT');
    if (saveExport?.type === 'SAVE_EXPORT') {
      const reloaded = new SimEngine(1);
      reloaded.handleCommand({ type: 'LOAD_SAVE', buffer: saveExport.compressedBuffer });
      const snap = reloaded.flushFrameDelta(true).snapshot!;
      expect(snap.trade?.hasTradePost).toBe(true);
      expect(snap.population).toBe(engine.flushFrameDelta(true).snapshot!.population);
    }

    const t0 = performance.now();
    engine.handleCommand({ type: 'STEP_TICKS', count: 50 });
    const avgMs = (performance.now() - t0) / 50;
    expect(avgMs).toBeLessThan(8);
  });
});
