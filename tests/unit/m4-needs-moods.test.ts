import { describe, expect, it } from 'vitest';
import {
  ItemKind,
  ItemQuality,
  MaterialId,
  SkillId,
  StockpileCategory,
  THIRST_THRESHOLDS,
  TileShape,
} from '../../src/shared/constants';
import { SimEngine } from '../../src/sim/engine';
import { createDefaultSupplies } from '../../src/sim/gen/startingCrew';

describe('F26: Needs, Alcohol Dependency, Stress, Breakdowns & Strange Moods', () => {
  it('enforces Sober -25% speed penalty when out of brew and falls back to RIVER_FORD water', () => {
    const engine = new SimEngine(5050);
    engine.initWorld(5050, 'fortress');
    const z = engine.getSurfaceZ();

    // Remove all drinks so settler must fall back to RIVER_FORD
    for (const it of engine.itemStore.getAllItems()) {
      if (it.kind === ItemKind.DRINK) {
        engine.itemStore.removeItem(it.id);
      }
    }

    // Place a RIVER_FORD tile nearby
    engine.grid.shape[engine.grid.index(48, 49, z)] = TileShape.RIVER_FORD;

    const s1 = (engine as unknown as { entities: Array<{ id: number; thirst: number; rest: number; x: number; y: number; z: number; pauseTicks: number }> }).entities[0];
    s1.x = 48;
    s1.y = 48;
    s1.z = z;
    s1.thirst = THIRST_THRESHOLDS.INTERRUPT + 10;
    s1.pauseTicks = 0;

    engine.handleCommand({ type: 'STEP_TICKS', count: 2 });

    // Thirst reduced by RIVER_FORD fallback (-3500) and Sober penalty applied (-25%)
    expect(s1.thirst).toBeLessThan(1000);
    expect(engine.needsMoodManager.getState(s1.id).soberPenalty).toBe(true);
    expect(engine.needsMoodManager.getWorkSpeedMultiplier(s1.id, s1.rest)).toBeCloseTo(0.75, 2);
  });

  it('scales thought stress by Temperament and triggers temporary breakdowns then permanent insanity', () => {
    const engine = new SimEngine(6060);
    engine.initWorld(6060, 'fortress');

    // Settler 1 (id=1 -> balanced 1.0x), Settler 2 (id=2 -> volatile 1.4x), Settler 3 (id=3 -> resilient 0.7x)
    engine.needsMoodManager.addThought(1, 't_loss', 'Terrible mishap', 10000);
    engine.needsMoodManager.addThought(2, 't_loss', 'Terrible mishap', 10000);
    engine.needsMoodManager.addThought(3, 't_loss', 'Terrible mishap', 10000);

    expect(engine.needsMoodManager.getState(1).stress).toBe(10000);
    expect(engine.needsMoodManager.getState(2).stress).toBe(14000);
    expect(engine.needsMoodManager.getState(3).stress).toBe(7000);

    // Push settler 1 past >=25,000 -> temporary breakdown
    engine.needsMoodManager.addThought(1, 't_trauma', 'Severe trauma', 20000);
    expect(engine.needsMoodManager.getState(1).stress).toBe(30000);
    engine.handleCommand({ type: 'STEP_TICKS', count: 2 });
    const tempBreak = engine.needsMoodManager.getState(1).breakdown;
    expect(['outburst', 'gloom', 'stupor']).toContain(tempBreak);

    // Push settler 2 past >=60,000 sustained for 120 ticks -> permanent insanity
    engine.needsMoodManager.addThought(2, 't_catastrophe', 'Catastrophe', 45000);
    expect(engine.needsMoodManager.getState(2).stress).toBeGreaterThanOrEqual(60000);
    engine.handleCommand({ type: 'STEP_TICKS', count: 125 });
    const permBreak = engine.needsMoodManager.getState(2).breakdown;
    expect(['frenzied', 'broken', 'vacant', 'delirious']).toContain(permBreak);

    // Inspect settler 2 exposes stress, temperament, breakdown, recentThoughts
    engine.handleCommand({
      type: 'INSPECT_AT',
      x: (engine as unknown as { entities: Array<{ x: number; y: number; z: number }> }).entities[1].x,
      y: (engine as unknown as { entities: Array<{ x: number; y: number; z: number }> }).entities[1].y,
      z: (engine as unknown as { entities: Array<{ x: number; y: number; z: number }> }).entities[1].z,
    });
    const insp = engine.flushFrameDelta(true).snapshot?.inspected;
    if (insp?.kind === 'entity') {
      expect(insp.stress).toBeGreaterThanOrEqual(60000);
      expect(insp.temperament).toBe('volatile');
      expect(['frenzied', 'broken', 'vacant', 'delirious']).toContain(insp.breakdown);
      expect(insp.recentThoughts?.length).toBeGreaterThan(0);
    }
  });

  it('triggers Strange Mood at Pop >= 15, pauses with STRANGE_MOOD_START, and crafts a Legendary Relic', () => {
    const engine = new SimEngine(7070);
    engine.handleCommand({ type: 'GENERATE_WORLD', seed: 7070, size: 'tiny', historyYears: 50 });

    // Embark with 15 settlers (each with 1 skill pick = 150 pts + default supplies)
    const settlers = Array.from({ length: 15 }, (_, i) => ({
      name: `Delver ${i + 1}`,
      skills: { [SkillId.CARPENTRY]: 2 },
    }));
    const supplies = createDefaultSupplies().map((s) =>
      s.id === 'brewed_drink' ? { ...s, quantity: 30 } : s
    );

    // Find valid embark site
    const worldCells = (engine as unknown as { currentWorld: { cells: Array<{ wx: number; wy: number; elevation: number }>; width: number; height: number } }).currentWorld;
    const landCell = worldCells.cells.find((c) => c.elevation >= 110 && c.elevation < 280)!;
    const wx = Math.min(worldCells.width - 2, landCell.wx);
    const wy = Math.min(worldCells.height - 2, landCell.wy);

    engine.handleCommand({
      type: 'SELECT_EMBARK',
      wx,
      wy,
      cursorSize: 2,
      settlementName: 'Relichold',
      crew: { clanName: 'Relicclan', settlers, supplies },
    });

    const z = engine.getSurfaceZ();
    expect(engine.flushFrameDelta(true).snapshot?.population).toBe(15);

    // Clear 3x3 and place a Woodwright's Bench + stock all possible mood demands
    for (let dy = 0; dy < 3; dy++) {
      for (let dx = 0; dx < 3; dx++) {
        engine.grid.shape[engine.grid.index(44 + dx, 44 + dy, z)] = TileShape.FLOOR;
      }
    }
    for (let i = 0; i < 6; i++) {
      engine.itemStore.spawnItem({
        kind: ItemKind.LOG,
        category: StockpileCategory.WOOD,
        materialId: MaterialId.IRONBARK_OAK,
        label: 'Timber Log',
        x: 45,
        y: 45,
        z,
      });
      engine.itemStore.spawnItem({
        kind: ItemKind.BOULDER,
        category: StockpileCategory.STONE,
        materialId: MaterialId.SPECKLE_GRANITE,
        label: 'Metal Ingot',
        x: 45,
        y: 45,
        z,
      });
      engine.itemStore.spawnItem({
        kind: ItemKind.GEM,
        category: StockpileCategory.GEMS,
        materialId: MaterialId.SKYGEM_CLUSTER,
        label: 'Rough Skygem',
        x: 45,
        y: 45,
        z,
      });
      engine.itemStore.spawnItem({
        kind: ItemKind.CLOTH,
        category: StockpileCategory.CLOTH_THREAD,
        materialId: MaterialId.FLAXREED_SHRUB,
        label: 'Woven Cloth',
        x: 45,
        y: 45,
        z,
      });
      engine.itemStore.spawnItem({
        kind: ItemKind.LEATHER,
        category: StockpileCategory.LEATHER,
        materialId: MaterialId.TIMBER_PLANK,
        label: 'Tanned Hide',
        x: 45,
        y: 45,
        z,
      });
    }

    engine.handleCommand({
      type: 'PLACE_BUILDING',
      kind: 'woodwright',
      category: 'workshop',
      x: 44,
      y: 44,
      z,
    });

    // Advance to tick 500 to trigger Strange Mood evaluation
    engine.handleCommand({ type: 'STEP_TICKS', count: 500 });
    const moodSnap = engine.flushFrameDelta(true).snapshot;
    expect(moodSnap?.paused).toBe(true);
    expect(moodSnap?.autoPauseModal?.hook).toBe('STRANGE_MOOD_START');

    // Dismiss autopause & resume 1x, then step 30 ticks to complete Legendary Relic
    engine.handleCommand({ type: 'DISMISS_AUTOPAUSE', resumeSpeed: 1 });
    expect(engine.flushFrameDelta(true).snapshot?.autoPauseModal).toBeNull();
    expect(engine.flushFrameDelta(true).snapshot?.paused).toBe(false);

    engine.handleCommand({ type: 'STEP_TICKS', count: 30 });
    const relicSnap = engine.flushFrameDelta(true).snapshot;
    expect(relicSnap?.relics?.length).toBe(1);
    expect(relicSnap?.relics?.[0].valueMk).toBe(1200);
    const relicItem = engine.itemStore
      .getAllItems()
      .find((it) => it.quality === ItemQuality.RELIC);
    expect(relicItem).toBeDefined();
  });

  it('round-trips M4 state through REQUEST_SAVE/LOAD_SAVE and stays under < 8 ms tick budget', () => {
    const engine = new SimEngine(8080);
    engine.initWorld(8080, 'fortress');
    const z = engine.getSurfaceZ();

    // Add workshop + zone + farm plot
    for (let dy = 0; dy < 3; dy++) {
      for (let dx = 0; dx < 3; dx++) {
        engine.grid.shape[engine.grid.index(44 + dx, 44 + dy, z)] = TileShape.FLOOR;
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
    });
    engine.handleCommand({
      type: 'PLACE_BUILDING',
      kind: 'woodwright',
      category: 'workshop',
      x: 44,
      y: 44,
      z,
    });
    engine.handleCommand({
      type: 'CREATE_ZONE',
      kind: 'meeting_hall',
      rect: { x0: 47, y0: 47, x1: 49, y1: 49 },
      z,
    });

    // Measure 100 ticks on 96x96x40
    const t0 = performance.now();
    engine.handleCommand({ type: 'STEP_TICKS', count: 100 });
    const avgMs = (performance.now() - t0) / 100;
    expect(avgMs).toBeLessThan(8.0);

    // Save & restore
    const saveMsg = engine.handleCommand({ type: 'REQUEST_SAVE', slotId: 'm4-slot' })[0];
    expect(saveMsg.type).toBe('SAVE_EXPORT');
    if (saveMsg.type !== 'SAVE_EXPORT') return;

    const restored = new SimEngine(1);
    restored.handleCommand({ type: 'LOAD_SAVE', buffer: saveMsg.compressedBuffer });
    const snap = restored.flushFrameDelta(true).snapshot;
    expect(snap?.workshops).toHaveLength(1);
    expect(snap?.zones).toHaveLength(1);
    expect(snap?.tick).toBe(100);
  });
});
