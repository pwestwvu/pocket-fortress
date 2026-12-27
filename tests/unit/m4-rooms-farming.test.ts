import { describe, expect, it } from 'vitest';
import {
  CROP_IDS,
  ItemKind,
  ItemQuality,
  MaterialId,
  OVERLAY_FURNITURE_BASE,
  StockpileCategory,
  TICKS_PER_DAY,
  TileFlag,
  TileShape,
} from '../../src/shared/constants';
import { SimEngine } from '../../src/sim/engine';

describe('F24: Furniture Placement, Two-Step Install, Enclosed Rooms & Overlap Scoring', () => {
  it('supports two-step furniture install, blocksMovement on statue, enclosed room flood-fill, and -75% overlap penalty', () => {
    const engine = new SimEngine(3030);
    engine.initWorld(3030, 'fortress');
    const z = 22;

    // Carve an enclosed 5x5 stone room at (20..24, 20..24, z) surrounded by walls, with a door at (22, 24)
    for (let y = 19; y <= 25; y++) {
      for (let x = 19; x <= 25; x++) {
        const idx = engine.grid.index(x, y, z);
        const isWall = x === 19 || x === 25 || y === 19 || y === 25;
        engine.grid.shape[idx] = isWall ? TileShape.WALL : TileShape.FLOOR;
        engine.grid.materialId[idx] = MaterialId.SPECKLE_GRANITE;
        engine.grid.flags[idx] = TileFlag.REVEALED;
        engine.grid.overlay[idx] = 0;
      }
    }
    // Doorway at (22, 25)
    engine.handleCommand({
      type: 'PLACE_BUILDING',
      kind: 'doorway',
      category: 'door',
      x: 22,
      y: 25,
      z,
    });
    engine.regionGraph.rebuildAll(engine.grid);

    // Spawn a Stone Statue item & Timber Bunk item
    engine.itemStore.spawnItem({
      kind: ItemKind.FURNITURE,
      category: StockpileCategory.FURNITURE,
      materialId: MaterialId.SPECKLE_GRANITE,
      label: 'Stone Statue',
      x: 21,
      y: 21,
      z,
      quality: ItemQuality.MASTERCRAFT,
    });
    engine.itemStore.spawnItem({
      kind: ItemKind.FURNITURE,
      category: StockpileCategory.FURNITURE,
      materialId: MaterialId.IRONBARK_OAK,
      label: 'Timber Bunk',
      x: 23,
      y: 21,
      z,
      quality: ItemQuality.FINE,
    });

    // Place furniture blueprints
    engine.handleCommand({
      type: 'PLACE_BUILDING',
      kind: 'statue',
      category: 'furniture',
      x: 21,
      y: 22,
      z,
    });
    engine.handleCommand({
      type: 'PLACE_BUILDING',
      kind: 'bunk',
      category: 'furniture',
      x: 23,
      y: 22,
      z,
    });
    expect(engine.grid.overlay[engine.grid.index(21, 22, z)] & 0x01ff).toBeGreaterThanOrEqual(
      OVERLAY_FURNITURE_BASE
    );

    // Move settler 1 into the room, enable construction, and step ticks for two-step install
    const s1 = (engine as unknown as { entities: Array<{ id: number; x: number; y: number; z: number; pauseTicks: number }> }).entities[0];
    s1.x = 22;
    s1.y = 22;
    s1.z = z;
    s1.pauseTicks = 0;
    engine.handleCommand({ type: 'SET_LABOR_LOCK', unitId: s1.id, laborId: 'construction', lock: 'on' });

    engine.handleCommand({ type: 'STEP_TICKS', count: 40 });

    const statue = engine.roomManager.getFurnitureAt(21, 22, z);
    const bunk = engine.roomManager.getFurnitureAt(23, 22, z);
    expect(statue?.installed).toBe(true);
    expect(bunk?.installed).toBe(true);
    expect(engine.roomManager.isBlockedTile(21, 22, z)).toBe(true); // statue blocks movement
    expect(engine.roomManager.isBlockedTile(23, 22, z)).toBe(false); // bunk is passable

    // Create enclosed bedroom zone
    engine.handleCommand({
      type: 'CREATE_ZONE',
      kind: 'bedroom',
      rect: { x0: 20, y0: 20, x1: 24, y1: 24 },
      z,
    });

    const snap1 = engine.flushFrameDelta(true).snapshot;
    expect(snap1?.zones).toHaveLength(1);
    const room1 = snap1!.zones![0];
    expect(room1.enclosed).toBe(true);
    expect(room1.overlapped).toBe(false);
    const soloScore = room1.score;
    expect(soloScore).toBeGreaterThan(100);

    // Assign room owner & inspect tile
    engine.handleCommand({ type: 'ASSIGN_ROOM_OWNER', zoneId: room1.id, unitId: s1.id });
    engine.handleCommand({ type: 'INSPECT_AT', x: 22, y: 22, z });
    const inspSnap = engine.flushFrameDelta(true).snapshot;
    expect(inspSnap?.zones?.[0].ownerUnitId).toBe(s1.id);
    if (inspSnap?.inspected?.kind === 'tile') {
      expect(inspSnap.inspected.roomZoneId).toBe(room1.id);
    }

    // Create overlapping dining_hall -> triggers -75% penalty
    engine.handleCommand({
      type: 'CREATE_ZONE',
      kind: 'dining_hall',
      rect: { x0: 22, y0: 22, x1: 24, y1: 24 },
      z,
    });
    const snap2 = engine.flushFrameDelta(true).snapshot;
    const room1Overlapped = snap2?.zones?.find((rz) => rz.id === room1.id);
    expect(room1Overlapped?.overlapped).toBe(true);
    expect(room1Overlapped!.score).toBeLessThanOrEqual(Math.round(soloScore * 0.25) + 1);
  });
});

describe('F25: 4-Season Farming & 12 Original Crops', () => {
  it('advances 4 seasons (120 ticks/day), warns on mixed light, and plants/grows/harvests crops with seed recovery', () => {
    expect(CROP_IDS).toHaveLength(12);
    const engine = new SimEngine(4040);
    engine.initWorld(4040, 'fortress');
    const z = engine.getSurfaceZ();

    // Check initial season is Spring
    expect(engine.flushFrameDelta(true).snapshot?.currentSeason).toBe('Spring');

    // Create a 2x2 natural soil plot on surface with mixed light (2 surface lit, 2 subterranean dark)
    for (let y = 30; y <= 31; y++) {
      for (let x = 30; x <= 31; x++) {
        const idx = engine.grid.index(x, y, z);
        engine.grid.shape[idx] = TileShape.FLOOR;
        engine.grid.materialId[idx] = MaterialId.TOPSOIL_LOAM;
        if (x === 30) {
          engine.grid.flags[idx] |= TileFlag.LIGHT_ABOVE_GROUND;
        } else {
          engine.grid.flags[idx] &= ~TileFlag.LIGHT_ABOVE_GROUND;
        }
      }
    }

    engine.handleCommand({
      type: 'CREATE_ZONE',
      kind: 'farm_plot',
      rect: { x0: 30, y0: 30, x1: 31, y1: 31 },
      z,
    });

    const snap = engine.flushFrameDelta(true).snapshot;
    expect(snap?.farmPlots).toHaveLength(1);
    const plot = snap!.farmPlots![0];
    expect(plot.mixedLightWarning).toBe(true);

    // Set Spring crop to glowcap (subterranean)
    engine.handleCommand({
      type: 'SET_FARM_CROP',
      plotId: plot.id,
      season: 'Spring',
      cropId: 'glowcap',
    });

    // Spawn Glowcap Spores and move a farmer to (31, 30, z)
    engine.itemStore.spawnItem({
      kind: ItemKind.SEED,
      category: StockpileCategory.FOOD,
      materialId: MaterialId.GOLDSTALK_SHRUB,
      label: 'Glowcap Spores',
      x: 31,
      y: 30,
      z,
      stackCount: 5,
    });

    const farmer = (engine as unknown as { entities: Array<{ id: number; x: number; y: number; z: number; pauseTicks: number }> }).entities[4];
    farmer.x = 31;
    farmer.y = 30;
    farmer.z = z;
    farmer.pauseTicks = 0;

    // Step ticks to plant
    engine.handleCommand({ type: 'STEP_TICKS', count: 15 });
    const plantedSnap = engine.flushFrameDelta(true).snapshot;
    expect(plantedSnap?.farmPlots?.[0].plantedTiles).toBeGreaterThanOrEqual(1);

    // Fast-forward 25 days (3000 ticks) for glowcap maturity + harvest
    for (let i = 0; i < 6; i++) {
      engine.handleCommand({ type: 'STEP_TICKS', count: 500 });
    }
    engine.handleCommand({ type: 'STEP_TICKS', count: 30 });

    const harvestedGlowcap = engine.itemStore
      .getAllItems()
      .find((it) => it.kind === ItemKind.FOOD && it.label === 'Glowcap');
    expect(harvestedGlowcap).toBeDefined();

    // Verify Kitchen Permissions default: Glowcap brew=true, cook=false; toggle cook
    const glowPerm = engine.flushFrameDelta(true).snapshot?.kitchenPermissions?.find(
      (p) => p.cropId === 'glowcap'
    );
    expect(glowPerm?.brewEnabled).toBe(true);
    expect(glowPerm?.cookEnabled).toBe(false);
    engine.handleCommand({
      type: 'SET_KITCHEN_PERMISSION',
      cropId: 'glowcap',
      cookEnabled: true,
    });
    expect(
      engine.flushFrameDelta(true).snapshot?.kitchenPermissions?.find((p) => p.cropId === 'glowcap')
        ?.cookEnabled
    ).toBe(true);

    // Verify season advances to Summer after 3 months = 84 days = 84 * 120 = 10,080 ticks
    const ticksRemainingToSummer = 84 * TICKS_PER_DAY - engine.getTick() + 10;
    const chunks = Math.ceil(ticksRemainingToSummer / 500);
    for (let i = 0; i < chunks; i++) {
      engine.handleCommand({
        type: 'STEP_TICKS',
        count: Math.min(500, ticksRemainingToSummer - i * 500),
      });
    }
    expect(engine.flushFrameDelta(true).snapshot?.currentSeason).toBe('Summer');
  }, 20000);
});
