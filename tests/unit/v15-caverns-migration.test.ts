import { describe, expect, it } from 'vitest';
import {
  CAVERN_CREATURE_CAP,
  DB32,
  LEGACY_MAP_DEPTH,
  LEGACY_Z_SHIFT,
  MAP_DEPTH,
  MAP_HEIGHT,
  MAP_WIDTH,
  MATERIAL_NAMES,
  MATERIAL_PROPERTIES,
  MaterialId,
  SLICE_TILES,
  TOTAL_TILES,
  getMaterialProperties,
} from '../../src/shared/constants';
import { WorldGrid } from '../../src/sim/world/WorldGrid';

describe('v1.5 Task 1: Expanded Z-Depth (MAP_DEPTH = 72) & Clean-Room Cavern Constants', () => {
  it('sets MAP_DEPTH = 72, TOTAL_TILES = 96 * 96 * 72, and legacy migration constants', () => {
    expect(MAP_WIDTH).toBe(96);
    expect(MAP_HEIGHT).toBe(96);
    expect(MAP_DEPTH).toBe(72);
    expect(SLICE_TILES).toBe(9216);
    expect(TOTAL_TILES).toBe(96 * 96 * 72);
    expect(TOTAL_TILES).toBe(663_552);
    expect(LEGACY_MAP_DEPTH).toBe(40);
    expect(LEGACY_Z_SHIFT).toBe(32);
    expect(CAVERN_CREATURE_CAP).toBe(18);
  });

  it('allocates 663,552 cells in WorldGrid and handles z = 0..71 bounds', () => {
    const grid = new WorldGrid();
    expect(grid.depth).toBe(72);
    expect(grid.shape.length).toBe(663_552);
    expect(grid.materialId.length).toBe(663_552);
    expect(grid.flags.length).toBe(663_552);
    expect(grid.designation.length).toBe(663_552);
    expect(grid.traffic.length).toBe(663_552);
    expect(grid.regionId.length).toBe(663_552);
    expect(grid.overlay.length).toBe(663_552);

    expect(grid.inBounds(0, 0, 0)).toBe(true);
    expect(grid.inBounds(95, 95, 71)).toBe(true);
    expect(grid.inBounds(0, 0, 72)).toBe(false);
    expect(grid.inBounds(0, 0, -1)).toBe(false);
    expect(grid.index(95, 95, 71)).toBe(663_551);
  });

  it('defines clean-room cavern MaterialId entries, names, properties, and DB32 tints', () => {
    const cavernIds = [
      MaterialId.GLOOM_MOSS,
      MaterialId.LANTERN_CAP,
      MaterialId.SPORE_STALK,
      MaterialId.GLOW_CRYSTAL,
      MaterialId.OBSIDIAN_GLASS,
      MaterialId.CAVERN_POOL,
    ];

    // Distinct numeric IDs beyond M6 materials
    expect(new Set(cavernIds).size).toBe(6);
    for (const id of cavernIds) {
      expect(typeof id).toBe('number');
      expect(id).toBeGreaterThanOrEqual(75);
    }

    const db32Palette = new Set<number>(Object.values(DB32));

    expect(MATERIAL_NAMES[MaterialId.GLOOM_MOSS]).toBe('Gloom-Moss');
    expect(MATERIAL_NAMES[MaterialId.LANTERN_CAP]).toBe('Lantern-Cap');
    expect(MATERIAL_NAMES[MaterialId.SPORE_STALK]).toBe('Spore-Stalk');
    expect(MATERIAL_NAMES[MaterialId.GLOW_CRYSTAL]).toBe('Glow-Crystal');
    expect(MATERIAL_NAMES[MaterialId.OBSIDIAN_GLASS]).toBe('Obsidian-Glass');
    expect(MATERIAL_NAMES[MaterialId.CAVERN_POOL]).toBe('Cavern Pool');

    for (const id of cavernIds) {
      const props = MATERIAL_PROPERTIES[id];
      expect(props).toBeDefined();
      expect(props.id).toBe(id);
      expect(props.name).toBe(MATERIAL_NAMES[id]);
      expect(getMaterialProperties(id)).toEqual(props);
      expect(db32Palette.has(props.colorHex)).toBe(true);
    }

    // Specific clean-room physical properties
    expect(MATERIAL_PROPERTIES[MaterialId.LANTERN_CAP].woodYield).toBeGreaterThan(0);
    expect(MATERIAL_PROPERTIES[MaterialId.SPORE_STALK].woodYield).toBeGreaterThan(0);
    expect(MATERIAL_PROPERTIES[MaterialId.OBSIDIAN_GLASS].category).toBe('extrusive');
    expect(MATERIAL_PROPERTIES[MaterialId.GLOW_CRYSTAL].category).toBe('gem');
    expect(MATERIAL_PROPERTIES[MaterialId.CAVERN_POOL].category).toBe('water');
  });
});
