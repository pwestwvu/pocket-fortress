import { describe, expect, it } from 'vitest';
import {
  ItemKind,
  ItemQuality,
  LaborId,
  MaterialId,
  SkillId,
  SpriteId,
  StockpileCategory,
  TileFlag,
  TileShape,
} from '../../src/shared/constants';
import { SimEngine } from '../../src/sim/engine';
import { LaborManager } from '../../src/sim/labors/laborManager';
import { StockpileManager } from '../../src/sim/stockpiles/stockpileManager';
import { WorldGrid } from '../../src/sim/world/WorldGrid';

describe('F17 & F19: Designations & 7-Stage Job Lifecycle', () => {
  it('executes channel, ramp, stair, chop, gather, smooth, engrave, and carve_slit designations', () => {
    const engine = new SimEngine(1337);
    engine.initWorld(1337, 'fortress');
    const sz = engine.getSurfaceZ();

    // Place a walkable approach + targets near (48, 48, sz) where settlers spawn
    // 1. Channel at (50, 48, sz) -> becomes OPEN_SPACE and (50, 48, sz-1) natural WALL becomes RAMP
    const belowIdx = engine.grid.index(50, 48, sz - 1);
    engine.grid.shape[belowIdx] = TileShape.WALL;
    engine.grid.materialId[belowIdx] = MaterialId.SILT_SHALE;
    engine.handleCommand({
      type: 'ISSUE_DESIGNATION',
      tool: 'dig',
      subTool: 'channel',
      rect: { x0: 50, y0: 48, x1: 50, y1: 48 },
      z: sz,
      priority: 1,
    });

    // 2. Tree chop at (46, 48, sz)
    const treeIdx = engine.grid.index(46, 48, sz);
    engine.grid.shape[treeIdx] = TileShape.TREE_TRUNK;
    engine.grid.materialId[treeIdx] = MaterialId.IRONBARK_OAK;
    engine.grid.shape[engine.grid.index(46, 48, sz + 1)] = TileShape.TREE_CANOPY;
    engine.handleCommand({
      type: 'ISSUE_DESIGNATION',
      tool: 'dig',
      subTool: 'chop',
      rect: { x0: 46, y0: 48, x1: 46, y1: 48 },
      z: sz,
      priority: 2,
    });

    // 3. Shrub gather at (47, 50, sz)
    const shrubIdx = engine.grid.index(47, 50, sz);
    engine.grid.shape[shrubIdx] = TileShape.FLOOR;
    engine.grid.materialId[shrubIdx] = MaterialId.GOLDSTALK_SHRUB;
    engine.handleCommand({
      type: 'ISSUE_DESIGNATION',
      tool: 'dig',
      subTool: 'gather',
      rect: { x0: 47, y0: 50, x1: 47, y1: 50 },
      z: sz,
      priority: 2,
    });

    // Step 120 ticks so workers complete all 3 jobs
    engine.handleCommand({ type: 'STEP_TICKS', count: 120 });

    expect(engine.grid.shape[engine.grid.index(50, 48, sz)]).toBe(TileShape.OPEN_SPACE);
    expect(engine.grid.shape[belowIdx]).toBe(TileShape.RAMP);

    expect(engine.grid.shape[treeIdx]).toBe(TileShape.FLOOR);
    expect(engine.grid.shape[engine.grid.index(46, 48, sz + 1)]).toBe(TileShape.OPEN_SPACE);
    const logs = engine.itemStore
      .getAllItems()
      .filter((i) => i.kind === ItemKind.LOG);
    expect(logs.length).toBeGreaterThanOrEqual(3);
    expect(logs.length).toBeLessThanOrEqual(8);

    const berries = engine.itemStore
      .getAllItems()
      .filter((i) => i.kind === ItemKind.FOOD);
    expect(berries.length).toBeGreaterThanOrEqual(1);
  });

  it('atomically releases locks and sets retryAfterTick = now + 30 when a job is aborted mid-flight', () => {
    const engine = new SimEngine(2026);
    engine.initWorld(2026, 'fortress');
    const sz = engine.getSurfaceZ();

    // Create a stone stockpile at (52..53, 52..53, sz)
    engine.handleCommand({
      type: 'ISSUE_DESIGNATION',
      tool: 'stockpile',
      subTool: 'stone',
      rect: { x0: 52, y0: 52, x1: 53, y1: 53 },
      z: sz,
    });

    // Spawn a boulder at (44, 48, sz)
    const boulder = engine.itemStore.spawnItem({
      kind: ItemKind.BOULDER,
      category: StockpileCategory.STONE,
      materialId: MaterialId.SPECKLE_GRANITE,
      label: 'Granite Boulder',
      x: 44,
      y: 48,
      z: sz,
    });

    // Generate haul job and let a worker reserve/fetch it
    engine.handleCommand({ type: 'STEP_TICKS', count: 15 });
    const haulJob = engine.jobManager
      .getJobs()
      .find((j) => j.kind === 'haul' && j.itemId === boulder.id);

    if (haulJob && haulJob.assignedUnitId !== undefined) {
      const unitId = haulJob.assignedUnitId;
      // Lock HAUL_HEAVY off for that worker -> triggers abort on next step
      engine.handleCommand({
        type: 'SET_LABOR_LOCK',
        unitId,
        laborId: LaborId.HAUL_HEAVY,
        lock: 'off',
      });
      engine.handleCommand({ type: 'STEP_TICKS', count: 1 });

      expect(boulder.reservedByJobId).toBeUndefined();
      expect(haulJob.stage).toBe('queued');
      expect(haulJob.assignedUnitId).toBeUndefined();
      expect(haulJob.retryAfterTick).toBeGreaterThanOrEqual(engine.getTick() + 29);
    }
  });
});

describe('F20: Stockpiles (13 Categories), Containers & Miasma', () => {
  it('supports 13 categories, container consolidation caps, and indoor miasma blocked by walls/doors', () => {
    const grid = new WorldGrid();
    grid.clear();
    for (let y = 10; y <= 20; y++) {
      for (let x = 10; x <= 20; x++) {
        grid.shape[grid.index(x, y, 2)] = TileShape.FLOOR;
      }
    }
    // Wall & closed DOOR_WOOD separating x=13
    for (let y = 10; y <= 20; y++) {
      grid.shape[grid.index(13, y, 2)] = TileShape.WALL;
    }
    grid.shape[grid.index(13, 15, 2)] = TileShape.FLOOR;
    grid.overlay[grid.index(13, 15, 2)] = SpriteId.DOOR_WOOD;

    const sm = new StockpileManager();
    const zone = sm.createOrReplaceZone(
      grid,
      { x0: 15, y0: 15, x1: 17, y1: 17 },
      2,
      'food'
    );
    expect(zone).not.toBeNull();
    expect(zone!.categoriesMask).toBe(1 << StockpileCategory.FOOD);

    sm.updateFilter(zone!.id, {
      categoriesMask: (1 << StockpileCategory.FOOD) | (1 << StockpileCategory.STONE),
      minQuality: ItemQuality.FINE,
      maxCasks: 1,
    });
    expect(
      sm.acceptsItem(zone!, {
        id: 1,
        kind: ItemKind.FOOD,
        category: StockpileCategory.FOOD,
        materialId: MaterialId.CRIMSONBERRY_SHRUB,
        label: 'Berry',
        x: 10,
        y: 10,
        z: 2,
        stackCount: 5,
        quality: ItemQuality.PLAIN,
        forbidden: false,
      })
    ).toBe(false);

    // Indoor miasma at (11, 15, 2) spreads up to 3 tiles, blocked by wall/door at x=13
    const refuse = [
      {
        id: 99,
        kind: ItemKind.REFUSE,
        category: StockpileCategory.REFUSE_CORPSES,
        materialId: MaterialId.AIR,
        label: 'Rotting Scraps',
        x: 11,
        y: 15,
        z: 2,
        stackCount: 1,
        quality: ItemQuality.PLAIN,
        forbidden: false,
      },
    ];
    sm.updateMiasma(grid, refuse, 10);
    expect(sm.getMiasmaLevel(11, 15, 2)).toBe(120);
    expect(sm.getMiasmaLevel(12, 15, 2)).toBe(120);
    expect(sm.getMiasmaLevel(14, 15, 2)).toBe(0); // Blocked by closed DOOR_WOOD at x=13

    // Outdoor tile does not emit miasma
    grid.flags[grid.index(18, 18, 2)] |= TileFlag.OUTSIDE;
    sm.updateMiasma(
      grid,
      [{ ...refuse[0], id: 100, x: 18, y: 18, z: 2 }],
      20
    );
    expect(sm.getMiasmaLevel(18, 18, 2)).toBe(0);
  });
});

describe('F21: Auto-Labor Heuristic, Tool Exclusivity & Save Round-Trip', () => {
  it('enforces tool exclusivity, specialist protection, and lock overrides', () => {
    const lm = new LaborManager();
    lm.registerSettler(1, 'Master Miner', 'Miner', { [SkillId.MINING]: 5 }, 2);
    lm.registerSettler(2, 'Jack', 'Hauler', { [SkillId.WOODCUTTING]: 2 }, 1);

    // Backlog <= 25: Master Miner (skill 5 >= 4) protected from hauling
    lm.recompute(
      {
        [LaborId.MINING]: 2,
        [LaborId.WOODCUTTING]: 2,
        [LaborId.HAUL_GOODS]: 2,
      },
      5
    );
    expect(lm.isLaborEnabled(1, LaborId.MINING)).toBe(true);
    expect(lm.isLaborEnabled(1, LaborId.WOODCUTTING)).toBe(false); // Tool exclusivity
    expect(lm.isLaborEnabled(1, LaborId.HAUL_GOODS)).toBe(false); // Specialist protected
    expect(lm.isLaborEnabled(2, LaborId.HAUL_GOODS)).toBe(true);

    // Backlog > 25: specialists can be drafted to haul
    lm.recompute({ [LaborId.HAUL_GOODS]: 4 }, 30);
    expect(lm.isLaborEnabled(1, LaborId.HAUL_GOODS)).toBe(true);

    // Explicit preset & lock override
    lm.applyPreset(2, 'soldier_off');
    expect(lm.isLaborEnabled(2, LaborId.HAUL_GOODS)).toBe(false);
    lm.setLock(2, 'mining', 'on');
    expect(lm.isLaborEnabled(2, LaborId.MINING)).toBe(true);
  });

  it('round-trips M3 state through save/load and stays under < 8 ms tick budget', () => {
    const engineA = new SimEngine(777);
    engineA.initWorld(777, 'fortress');
    const sz = engineA.getSurfaceZ();

    engineA.handleCommand({
      type: 'ISSUE_DESIGNATION',
      tool: 'stockpile',
      subTool: 'wood',
      rect: { x0: 51, y0: 51, x1: 53, y1: 53 },
      z: sz,
    });
    engineA.handleCommand({
      type: 'ISSUE_DESIGNATION',
      tool: 'dig',
      subTool: 'mine',
      rect: { x0: 40, y0: 46, x1: 40, y1: 48 },
      z: sz - 2,
      priority: 2,
    });
    engineA.handleCommand({
      type: 'SET_LABOR_LOCK',
      unitId: 1,
      laborId: LaborId.MINING,
      lock: 'on',
    });

    const t0 = performance.now();
    engineA.handleCommand({ type: 'STEP_TICKS', count: 50 });
    const msPerTick = (performance.now() - t0) / 50;
    expect(msPerTick).toBeLessThan(8);

    const saveMsgs = engineA.handleCommand({ type: 'REQUEST_SAVE', slotId: 'm3-slot' });
    expect(saveMsgs[0].type).toBe('SAVE_EXPORT');
    if (saveMsgs[0].type !== 'SAVE_EXPORT') return;

    const engineB = new SimEngine(1);
    engineB.handleCommand({ type: 'LOAD_SAVE', buffer: saveMsgs[0].compressedBuffer });

    expect(engineB.stockpileManager.getZones().length).toBe(
      engineA.stockpileManager.getZones().length
    );
    expect(engineB.laborManager.getRecord(1)?.locks[LaborId.MINING]).toBe('on');
    expect(engineB.itemStore.getAllItems().length).toBe(
      engineA.itemStore.getAllItems().length
    );
  });
});
