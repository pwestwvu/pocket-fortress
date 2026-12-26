import { describe, expect, it } from 'vitest';
import {
  ItemKind,
  ItemQuality,
  MaterialId,
  TileFlag,
  TileShape,
  TrafficCost,
} from '../../src/shared/constants';
import type { UiAlert } from '../../src/shared/types';
import { findPath3D } from '../../src/sim/path/astar3d';
import { RegionGraph } from '../../src/sim/path/regionGraph';
import { WorldGrid } from '../../src/sim/world/WorldGrid';
import {
  type FallableEntity,
  type FallableItem,
  applyFalling,
  canStepRamp,
  canStepStair,
  checkStructuralCollapse,
  isWalkable,
  recomputeLightColumn,
} from '../../src/sim/world/geometry';

function makeFlatFloorGrid(zFloor = 5): WorldGrid {
  const grid = new WorldGrid();
  grid.clear();
  for (let y = 0; y < grid.height; y++) {
    for (let x = 0; x < grid.width; x++) {
      const bIdx = grid.index(x, y, 0);
      grid.shape[bIdx] = TileShape.WALL;
      grid.materialId[bIdx] = MaterialId.BEDROCK;

      const fIdx = grid.index(x, y, zFloor);
      grid.shape[fIdx] = TileShape.FLOOR;
      grid.materialId[fIdx] = MaterialId.SPECKLE_GRANITE;
    }
  }
  return grid;
}

describe('F16: Tile Geometry, Light Permanence, Falling & Collapse', () => {
  it('validates isWalkable across all 13 TileShapes', () => {
    const grid = new WorldGrid();
    grid.clear();
    const walkableShapes = [
      TileShape.FLOOR,
      TileShape.CONSTRUCTED_FLOOR,
      TileShape.RAMP,
      TileShape.STAIR_UP,
      TileShape.STAIR_DOWN,
      TileShape.STAIR_UP_DOWN,
      TileShape.RIVER_FORD,
    ];
    const blockedShapes = [
      TileShape.OPEN_SPACE,
      TileShape.WALL,
      TileShape.FORTIFICATION,
      TileShape.TREE_TRUNK,
      TileShape.TREE_CANOPY,
      TileShape.RIVER_DEEP,
    ];

    for (let i = 0; i < walkableShapes.length; i++) {
      grid.shape[grid.index(10 + i, 10, 5)] = walkableShapes[i];
      expect(isWalkable(grid, 10 + i, 10, 5)).toBe(true);
    }
    for (let i = 0; i < blockedShapes.length; i++) {
      grid.shape[grid.index(10 + i, 12, 5)] = blockedShapes[i];
      expect(isWalkable(grid, 10 + i, 12, 5)).toBe(false);
    }
    expect(isWalkable(grid, -1, 0, 5)).toBe(false);
    expect(isWalkable(grid, 0, 0, 99)).toBe(false);
  });

  it('enforces canStepRamp and canStepStair rules', () => {
    const grid = new WorldGrid();
    grid.clear();

    // Ramp at (20, 20, 5) with OPEN_SPACE at (20, 20, 6), WALL at (21, 20, 5), FLOOR at (21, 20, 6)
    grid.shape[grid.index(20, 20, 5)] = TileShape.RAMP;
    grid.shape[grid.index(20, 20, 6)] = TileShape.OPEN_SPACE;
    grid.shape[grid.index(21, 20, 5)] = TileShape.WALL;
    grid.shape[grid.index(21, 20, 6)] = TileShape.FLOOR;
    expect(canStepRamp(grid, 20, 20, 5, 21, 20)).toBe(true);

    // Without backing wall -> false
    grid.shape[grid.index(21, 20, 5)] = TileShape.FLOOR;
    expect(canStepRamp(grid, 20, 20, 5, 21, 20)).toBe(false);

    // Stairs: STAIR_UP at z=5 <-> STAIR_DOWN at z=6
    grid.shape[grid.index(25, 25, 5)] = TileShape.STAIR_UP;
    grid.shape[grid.index(25, 25, 6)] = TileShape.STAIR_DOWN;
    expect(canStepStair(grid, 25, 25, 5, 6)).toBe(true);
    expect(canStepStair(grid, 25, 25, 6, 5)).toBe(true);

    // Mismatched stair direction -> false
    grid.shape[grid.index(25, 25, 6)] = TileShape.STAIR_UP;
    expect(canStepStair(grid, 25, 25, 5, 6)).toBe(false);
  });

  it('recomputeLightColumn sets OUTSIDE and permanently preserves LIGHT_ABOVE_GROUND', () => {
    const grid = makeFlatFloorGrid(5);
    recomputeLightColumn(grid, 30, 30, grid.depth - 1);

    const floorIdx = grid.index(30, 30, 5);
    expect(grid.flags[floorIdx] & TileFlag.OUTSIDE).toBeTruthy();
    expect(grid.flags[floorIdx] & TileFlag.LIGHT_ABOVE_GROUND).toBeTruthy();

    // Roof over (30, 30, 8)
    grid.shape[grid.index(30, 30, 8)] = TileShape.CONSTRUCTED_FLOOR;
    recomputeLightColumn(grid, 30, 30, grid.depth - 1);

    expect(grid.flags[floorIdx] & TileFlag.OUTSIDE).toBe(0);
    expect(grid.flags[floorIdx] & TileFlag.LIGHT_ABOVE_GROUND).toBeTruthy();
  });

  it('applyFalling drops units over OPEN_SPACE, catches on TREE_CANOPY, and inflicts trauma for >=2z', () => {
    const grid = makeFlatFloorGrid(2);
    // 1z drop: z=3 OPEN_SPACE -> z=2 FLOOR (no damage)
    const unit1z: FallableEntity = {
      id: 1,
      x: 10,
      y: 10,
      z: 3,
      xFp: 10 * 256,
      yFp: 10 * 256,
      hpPct: 100,
      pauseTicks: 0,
      task: 'Idle',
      targetX: 10,
      targetY: 10,
      targetZ: 3,
    };
    // 4z drop: z=6 OPEN_SPACE -> z=2 FLOOR (blunt trauma)
    const unit4z: FallableEntity = {
      id: 2,
      x: 12,
      y: 10,
      z: 6,
      xFp: 12 * 256,
      yFp: 10 * 256,
      hpPct: 100,
      pauseTicks: 0,
      task: 'Idle',
      targetX: 12,
      targetY: 10,
      targetZ: 6,
    };
    // Caught by TREE_CANOPY at z=5
    grid.shape[grid.index(14, 10, 5)] = TileShape.TREE_CANOPY;
    const unitCanopy: FallableEntity = {
      id: 3,
      x: 14,
      y: 10,
      z: 6,
      xFp: 14 * 256,
      yFp: 10 * 256,
      hpPct: 100,
      pauseTicks: 0,
      task: 'Idle',
      targetX: 14,
      targetY: 10,
      targetZ: 6,
    };

    const items: FallableItem[] = [
      { id: 10, kind: ItemKind.BOULDER, quality: ItemQuality.PLAIN, x: 12, y: 10, z: 5 },
    ];

    applyFalling(grid, [unit1z, unit4z, unitCanopy], items);

    expect(unit1z.z).toBe(2);
    expect(unit1z.hpPct).toBe(100);
    expect(unit1z.pauseTicks).toBe(0);

    expect(unit4z.z).toBe(2);
    expect(unit4z.hpPct).toBeLessThan(100);
    expect(unit4z.pauseTicks).toBeGreaterThan(0);

    expect(unitCanopy.z).toBe(5);
    expect(unitCanopy.hpPct).toBe(100);

    expect(items[0].z).toBe(2);
  });

  it('checkStructuralCollapse detaches floating islands, stuns units, crushes fragile items, and preserves boulders/relics', () => {
    const grid = makeFlatFloorGrid(1);
    // Create a floating 2x2 platform at z=8 connected only by a pillar at (40, 40, 2..7)
    for (let z = 2; z <= 7; z++) {
      grid.shape[grid.index(40, 40, z)] = TileShape.WALL;
      grid.materialId[grid.index(40, 40, z)] = MaterialId.SPECKLE_GRANITE;
    }
    for (let y = 40; y <= 41; y++) {
      for (let x = 40; x <= 41; x++) {
        grid.shape[grid.index(x, y, 8)] = TileShape.CONSTRUCTED_FLOOR;
        grid.materialId[grid.index(x, y, 8)] = MaterialId.DRESSED_STONE;
      }
    }

    // Remove support at (40, 40, 7)
    grid.shape[grid.index(40, 40, 7)] = TileShape.OPEN_SPACE;
    grid.materialId[grid.index(40, 40, 7)] = MaterialId.AIR;

    const unitOnIsland: FallableEntity = {
      id: 1,
      x: 41,
      y: 41,
      z: 8,
      xFp: 41 * 256,
      yFp: 41 * 256,
      hpPct: 100,
      pauseTicks: 0,
      task: 'Building',
      targetX: 41,
      targetY: 41,
      targetZ: 8,
    };
    const items: FallableItem[] = [
      { id: 1, kind: ItemKind.FOOD, quality: ItemQuality.PLAIN, x: 40, y: 40, z: 8 },
      { id: 2, kind: ItemKind.BOULDER, quality: ItemQuality.PLAIN, x: 40, y: 41, z: 8 },
      { id: 3, kind: ItemKind.FURNITURE, quality: ItemQuality.RELIC, x: 41, y: 40, z: 8 },
    ];
    const alerts: UiAlert[] = [];

    const collapsed = checkStructuralCollapse(
      grid,
      40,
      40,
      7,
      [unitOnIsland],
      items,
      alerts,
      undefined,
      10
    );

    expect(collapsed).toBe(4);
    expect(grid.shape[grid.index(41, 41, 8)]).toBe(TileShape.OPEN_SPACE);
    expect(unitOnIsland.pauseTicks).toBeGreaterThanOrEqual(30);
    expect(unitOnIsland.z).toBe(1);
    // Fragile food crushed, boulder + relic preserved
    expect(items.some((i) => i.id === 1)).toBe(false);
    expect(items.some((i) => i.id === 2)).toBe(true);
    expect(items.some((i) => i.id === 3)).toBe(true);
    expect(alerts[0]?.severity).toBe('critical');
  });
});

describe('F18: Incremental RegionGraph & Weighted 3D A*', () => {
  it('maintains regionId on union and split and checks 3x3 wagon paths', () => {
    const grid = new WorldGrid();
    grid.clear();
    // Room A: (10..12, 10..12, 5)
    // Bridge: (13, 11, 5)
    // Room B: (14..16, 10..12, 5)
    for (let y = 10; y <= 12; y++) {
      for (let x = 10; x <= 12; x++) {
        grid.shape[grid.index(x, y, 5)] = TileShape.FLOOR;
      }
      for (let x = 14; x <= 16; x++) {
        grid.shape[grid.index(x, y, 5)] = TileShape.FLOOR;
      }
    }

    const rg = new RegionGraph();
    rg.rebuildAll(grid);
    expect(rg.areConnected(grid, 10, 10, 5, 16, 12, 5)).toBe(false);

    // Open bridge -> unions regions
    grid.shape[grid.index(13, 11, 5)] = TileShape.FLOOR;
    rg.onTileOpened(grid, 13, 11, 5);
    expect(rg.areConnected(grid, 10, 10, 5, 16, 12, 5)).toBe(true);

    // 1-tile bridge is too narrow for 3x3 wagon
    expect(rg.findWagonPath3x3(grid, 11, 11, 5, 15, 11).reachable).toBe(false);

    // Widen bridge to 3 tiles -> 3x3 wagon passes
    grid.shape[grid.index(13, 10, 5)] = TileShape.FLOOR;
    grid.shape[grid.index(13, 12, 5)] = TileShape.FLOOR;
    rg.onTileOpened(grid, 13, 10, 5);
    rg.onTileOpened(grid, 13, 12, 5);
    const wagon = rg.findWagonPath3x3(grid, 11, 11, 5, 15, 11);
    expect(wagon.reachable).toBe(true);
    expect(wagon.path.length).toBeGreaterThan(0);

    // Close bridge -> splits regions again
    for (let y = 10; y <= 12; y++) {
      grid.shape[grid.index(13, y, 5)] = TileShape.WALL;
      rg.onTileClosed(grid, 13, y, 5);
    }
    expect(rg.areConnected(grid, 10, 10, 5, 16, 12, 5)).toBe(false);
  });

  it('findPath3D routes across stairs and avoids RESTRICTED high-cost traffic', () => {
    const grid = makeFlatFloorGrid(5);
    // Add z=6 floor + stairs at (20, 20)
    for (let y = 18; y <= 25; y++) {
      for (let x = 18; x <= 25; x++) {
        grid.shape[grid.index(x, y, 6)] = TileShape.FLOOR;
      }
    }
    grid.shape[grid.index(20, 20, 5)] = TileShape.STAIR_UP;
    grid.shape[grid.index(20, 20, 6)] = TileShape.STAIR_DOWN;

    // Make direct line on z=5 from (18,20) to (22,20) RESTRICTED
    for (let x = 19; x <= 21; x++) {
      grid.traffic[grid.index(x, 20, 5)] = TrafficCost.RESTRICTED;
    }
    // Make y=19 HIGH traffic
    for (let x = 18; x <= 22; x++) {
      grid.traffic[grid.index(x, 19, 5)] = TrafficCost.HIGH;
    }

    const path2d = findPath3D(
      grid,
      { x: 18, y: 20, z: 5 },
      { x: 22, y: 20, z: 5 }
    );
    expect(path2d).not.toBeNull();
    // Should detour through y=19 instead of RESTRICTED (20, 20, 5)
    expect(path2d!.some((p) => p.y === 19)).toBe(true);

    // 3D path from z=5 to z=6 via stairs
    const path3d = findPath3D(
      grid,
      { x: 18, y: 20, z: 5 },
      { x: 24, y: 24, z: 6 }
    );
    expect(path3d).not.toBeNull();
    expect(path3d![path3d!.length - 1]).toEqual({ x: 24, y: 24, z: 6 });
    expect(path3d!.some((p) => p.z === 6)).toBe(true);
  });
});
