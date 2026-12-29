import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ChunkCache } from '../../src/render/ChunkCache';
import { computeChunkLightMap, computeTileLightTint } from '../../src/render/ChunkMeshManager';
import {
  BiomeId,
  type BiomeIdValue,
  CHUNK_TILES,
  ItemKind,
  ItemQuality,
  LaborId,
  MaterialId,
  OVERLAY_WORKSHOP_BASE,
  SkillId,
  SpriteId,
  TileFlag,
  TileShape,
  getMaterialProperties,
  packVisualTileCode,
} from '../../src/shared/constants';
import { ChunkDiffMode } from '../../src/shared/protocol';
import { Mulberry32 } from '../../src/shared/rng';
import type { EmbarkSitePreview, WorldCell } from '../../src/shared/types';
import {
  CombatManager,
  getArmorMaterialMultiplier,
  getWeaponMaterialMultiplier,
} from '../../src/sim/combat/combatManager';
import { SimEngine } from '../../src/sim/engine';
import { generateLocalMap, pickBiomeTree } from '../../src/sim/gen/localMapGen';
import { ItemStore, getItemMaterialValueMk } from '../../src/sim/items/itemStore';
import { LaborManager } from '../../src/sim/labors/laborManager';
import {
  SIM_SAVE_MAGIC,
  SIM_SAVE_VERSION,
  type SimSaveMetadata,
  decodeSimSave,
  encodeSimSave,
  migrateSaveMetadata,
} from '../../src/sim/serialization';
import {
  WorkshopManager,
  getSmeltYieldMultiplier,
  getSmeltedIngotLabel,
  getWoodYieldForMaterial,
} from '../../src/sim/workshops/workshopManager';
import { WorldGrid } from '../../src/sim/world/WorldGrid';

function makePreview(overrides: Partial<EmbarkSitePreview> = {}): EmbarkSitePreview {
  return {
    wx: 10,
    wy: 10,
    cursorSize: 2,
    valid: true,
    biomes: ['Forest'],
    avgElevation: 180,
    relief: 'Rolling',
    avgTemperature: 55,
    avgRainfall: 50,
    savageryLabel: 'Calm',
    soilDepth: 'Shallow',
    hasRiver: true,
    treeCover: 'Dense',
    shallowMetals: true,
    deepMetals: true,
    fluxStone: true,
    reachableFactions: [0],
    ...overrides,
  };
}

function makeWorldCells(biomeId: BiomeIdValue): WorldCell[] {
  return [
    {
      wx: 10,
      wy: 10,
      elevation: 180,
      temperature: 55,
      rainfall: 50,
      drainage: 50,
      savagery: 20,
      biomeId,
      riverFlow: 1,
      riverOutDir: 2,
      strataProfileId: 1,
      ownerFactionId: 0,
      flags: 0b1111,
      siteId: 0,
    },
  ];
}

describe('M6: Expansive Ores, Stone Strata & Biome Trees', () => {
  it('distributes expanded geological strata, flux stone, and shallow/deep ores across seeds', () => {
    const seenMaterials = new Set<number>();
    const grid = new WorldGrid();

    for (let s = 1; s <= 14; s++) {
      generateLocalMap(
        grid,
        1000 + s * 73,
        makePreview({ avgElevation: s % 2 === 0 ? 220 : 160 }),
        makeWorldCells(s % 3 === 0 ? BiomeId.BADLANDS : BiomeId.HIGHLAND_HILLS)
      );
      for (let i = 0; i < grid.materialId.length; i++) {
        if (grid.shape[i] === TileShape.WALL) {
          seenMaterials.add(grid.materialId[i]);
        }
      }
    }

    // Expanded stones & flux
    expect(seenMaterials.has(MaterialId.CALCITE_SPAR)).toBe(true);
    expect(seenMaterials.has(MaterialId.RED_SANDSTONE)).toBe(true);
    expect(seenMaterials.has(MaterialId.SERPENTINE_STONE)).toBe(true);
    expect(seenMaterials.has(MaterialId.RED_GRANITE)).toBe(true);
    expect(seenMaterials.has(MaterialId.PUMICE_TUFF)).toBe(true);

    // Expanded ores (shallow + deep + abyssal)
    expect(seenMaterials.has(MaterialId.MALACHITE_ORE)).toBe(true);
    expect(seenMaterials.has(MaterialId.REDHEMATITE_ORE)).toBe(true);
    expect(seenMaterials.has(MaterialId.LEADGLANCE_ORE)).toBe(true);
    expect(seenMaterials.has(MaterialId.ZINCSPAR_ORE)).toBe(true);
    expect(seenMaterials.has(MaterialId.NICKELSPAR_ORE)).toBe(true);
    expect(seenMaterials.has(MaterialId.STARVEIN_ORE)).toBe(true);
  });

  it('picks biome-appropriate new trees in pickBiomeTree and localMapGen', () => {
    const rng = new Mulberry32(42);
    const coldTrees = new Set<number>();
    const swampTrees = new Set<number>();
    const badlandsTrees = new Set<number>();
    const highlandTrees = new Set<number>();

    for (let i = 0; i < 40; i++) {
      coldTrees.add(pickBiomeTree(BiomeId.GLACIER, rng));
      swampTrees.add(pickBiomeTree(BiomeId.SWAMP, rng));
      badlandsTrees.add(pickBiomeTree(BiomeId.BADLANDS, rng));
      highlandTrees.add(pickBiomeTree(BiomeId.HIGHLAND_HILLS, rng));
    }

    expect(coldTrees.has(MaterialId.GLACIER_SPRUCE)).toBe(true);
    expect(swampTrees.has(MaterialId.BOG_WILLOW)).toBe(true);
    expect(badlandsTrees.has(MaterialId.ASHWOOD_TREE)).toBe(true);
    expect(highlandTrees.has(MaterialId.STONEHEART_CEDAR)).toBe(true);
    expect(highlandTrees.has(MaterialId.DEEP_IRONWOOD)).toBe(true);

    const grid = new WorldGrid();
    const res = generateLocalMap(
      grid,
      5555,
      makePreview({ treeCover: 'Dense' }),
      makeWorldCells(BiomeId.GLACIER)
    );
    expect(res.treeCount).toBeGreaterThan(0);
    let foundSpruce = false;
    for (let i = 0; i < grid.materialId.length; i++) {
      if (
        grid.shape[i] === TileShape.TREE_TRUNK &&
        grid.materialId[i] === MaterialId.GLACIER_SPRUCE
      ) {
        foundSpruce = true;
        break;
      }
    }
    expect(foundSpruce).toBe(true);
  });
});

describe('M6: Material Properties, Crafting & Combat Multipliers', () => {
  it('scales item valueMk by material tier and quality in itemStore', () => {
    const bogWoodWeapon = getItemMaterialValueMk({
      kind: ItemKind.WEAPON,
      materialId: MaterialId.BOG_WILLOW,
      quality: ItemQuality.PLAIN,
      stackCount: 1,
    });
    const ironWeapon = getItemMaterialValueMk({
      kind: ItemKind.WEAPON,
      materialId: MaterialId.REDHEMATITE_ORE,
      quality: ItemQuality.PLAIN,
      stackCount: 1,
    });
    const starveinWeapon = getItemMaterialValueMk({
      kind: ItemKind.WEAPON,
      materialId: MaterialId.STARVEIN_ORE,
      quality: ItemQuality.PLAIN,
      stackCount: 1,
    });
    const starveinMaster = getItemMaterialValueMk({
      kind: ItemKind.WEAPON,
      materialId: MaterialId.STARVEIN_ORE,
      quality: ItemQuality.MASTERCRAFT,
      stackCount: 1,
    });

    expect(ironWeapon).toBeGreaterThan(bogWoodWeapon);
    expect(starveinWeapon).toBeGreaterThan(ironWeapon);
    expect(starveinMaster).toBeGreaterThan(starveinWeapon);
  });

  it('smelts new ores, accepts CALCITE_SPAR flux, and scales woodYield in workshopManager', () => {
    expect(getSmeltedIngotLabel(MaterialId.MALACHITE_ORE)).toBe('Copper Ingot');
    expect(getSmeltedIngotLabel(MaterialId.REDHEMATITE_ORE)).toBe('Iron Ingot');
    expect(getSmeltedIngotLabel(MaterialId.STARVEIN_ORE)).toBe('Starvein Ingot');
    expect(getSmeltYieldMultiplier(MaterialId.MALACHITE_ORE)).toBe(1.25);
    expect(getSmeltYieldMultiplier(MaterialId.STARVEIN_ORE)).toBe(0.5);
    expect(getWoodYieldForMaterial(MaterialId.DEEP_IRONWOOD)).toBeGreaterThan(
      getWoodYieldForMaterial(MaterialId.BOG_WILLOW)
    );

    const grid = new WorldGrid();
    for (let y = 10; y < 20; y++) {
      for (let x = 10; x < 20; x++) {
        const idx = grid.index(x, y, 20);
        grid.shape[idx] = TileShape.FLOOR;
        grid.materialId[idx] = MaterialId.GRASS_TURF;
      }
    }

    const itemStore = new ItemStore();
    const laborManager = new LaborManager();
    laborManager.registerSettler(1, 'Smith', 'Smith', { [SkillId.SMITHING]: 4 });
    laborManager.setLock(1, LaborId.SMITHING, 'on');
    const wsManager = new WorkshopManager();
    const rng = new Mulberry32(99);
    const alerts: never[] = [];

    // Seed smithy build materials (anvil + 3 boulders)
    itemStore.spawnItem({
      kind: ItemKind.FURNITURE,
      materialId: MaterialId.RUSTSPIRE_ORE,
      label: "Smith's Anvil",
      x: 10,
      y: 10,
      z: 20,
    });
    for (let i = 0; i < 3; i++) {
      itemStore.spawnItem({
        kind: ItemKind.BOULDER,
        materialId: MaterialId.SPECKLE_GRANITE,
        label: 'Stone Boulder',
        x: 10,
        y: 10,
        z: 20,
      });
    }

    const ws = wsManager.placeWorkshop(grid, itemStore, 'smithy', 12, 12, 20);
    expect(ws).not.toBeNull();
    if (!ws) return;

    // Smelt MALACHITE_ORE + fuel -> 5 Copper Ingots with MALACHITE_ORE materialId
    itemStore.spawnItem({
      kind: ItemKind.ORE,
      materialId: MaterialId.MALACHITE_ORE,
      label: 'Malachite Vein',
      x: 12,
      y: 14,
      z: 20,
    });
    itemStore.spawnItem({
      kind: ItemKind.FUEL,
      materialId: MaterialId.BLACKSEAM_COAL,
      label: 'Blackseam Coal',
      x: 12,
      y: 14,
      z: 20,
    });
    wsManager.handleOrderCommand(ws.id, 'smithy_smelt_ore');

    const skills: Record<number, number> = { [SkillId.SMITHING]: 4 };
    const skillXp: Record<number, number> = {};
    for (let t = 0; t < 60; t++) {
      const order = ws.orders[0];
      if (!order) break;
      const found = wsManager.findWorkableOrderForSettler(1, laborManager, itemStore);
      if (!found) break;
      const status = wsManager.stepWorkshopWork(
        found.workshop,
        found.order,
        found.recipe,
        1,
        'Smith',
        skills,
        skillXp,
        1.0,
        itemStore,
        laborManager,
        rng,
        alerts,
        t
      );
      if (status === 'completed') break;
    }

    const copperIngot = itemStore
      .getAllItems()
      .find((it) => it.label === 'Copper Ingot' && it.materialId === MaterialId.MALACHITE_ORE);
    expect(copperIngot).toBeDefined();
    expect(copperIngot?.stackCount).toBe(5);

    // Smelt steel using REDHEMATITE_ORE ingot + CALCITE_SPAR flux + 2 fuel
    itemStore.spawnItem({
      kind: ItemKind.BOULDER,
      materialId: MaterialId.REDHEMATITE_ORE,
      label: 'Iron Ingot',
      x: 12,
      y: 14,
      z: 20,
    });
    itemStore.spawnItem({
      kind: ItemKind.BOULDER,
      materialId: MaterialId.CALCITE_SPAR,
      label: 'Calcite Spar',
      x: 12,
      y: 14,
      z: 20,
    });
    itemStore.spawnItem({
      kind: ItemKind.FUEL,
      materialId: MaterialId.BLACKSEAM_COAL,
      label: 'Blackseam Coal',
      x: 12,
      y: 14,
      z: 20,
      stackCount: 2,
    });
    wsManager.handleOrderCommand(ws.id, 'smithy_smelt_steel');
    wsManager.refreshOrderAvailability(itemStore);
    expect(ws.orders[0]?.missingMaterial).toBeUndefined();
  });

  it('applies weaponMult and armorMult in CombatManager.resolveAttack', () => {
    expect(getWeaponMaterialMultiplier(MaterialId.STARVEIN_ORE)).toBeGreaterThan(
      getWeaponMaterialMultiplier(MaterialId.REDHEMATITE_ORE)
    );
    expect(getArmorMaterialMultiplier(MaterialId.STARVEIN_ORE)).toBeGreaterThan(
      getArmorMaterialMultiplier(MaterialId.BOG_WILLOW)
    );

    const combat = new CombatManager();
    const rngWood = new Mulberry32(777);
    const rngStar = new Mulberry32(777);

    const woodRes = combat.resolveAttack(
      {
        id: 1,
        name: 'Wood Fighter',
        x: 10,
        y: 10,
        z: 20,
        hpPct: 100,
        weaponName: 'Bog Willow Club',
        baseDamage: 16,
        damageType: 'crush',
        weaponMaterialId: MaterialId.BOG_WILLOW,
      },
      {
        id: 2,
        name: 'Target A',
        x: 11,
        y: 10,
        z: 20,
        hpPct: 100,
        armorResist: 6,
        armorMaterialId: MaterialId.REDHEMATITE_ORE,
      },
      1,
      rngWood
    );

    const starRes = combat.resolveAttack(
      {
        id: 3,
        name: 'Starvein Fighter',
        x: 10,
        y: 10,
        z: 20,
        hpPct: 100,
        weaponName: 'Starvein Blade',
        baseDamage: 16,
        damageType: 'crush',
        weaponMaterialId: MaterialId.STARVEIN_ORE,
      },
      {
        id: 4,
        name: 'Target B',
        x: 11,
        y: 10,
        z: 20,
        hpPct: 100,
        armorResist: 6,
        armorMaterialId: MaterialId.BOG_WILLOW,
      },
      1,
      rngStar
    );

    expect(woodRes.defenseResult).toBe('hit');
    expect(starRes.defenseResult).toBe('hit');
    expect(starRes.damageDealt).toBeGreaterThan(woodRes.damageDealt);
    expect(getMaterialProperties(MaterialId.STARVEIN_ORE).weaponMult).toBeGreaterThan(1.4);
  });
});

describe('M6: Performance (< 8ms Tick Budget) & Save Versioning', () => {
  it('stays well under < 8 ms average tick budget with 60 settlers + wildlife + raiders on 96x96x40', () => {
    const engine = new SimEngine(2026);
    engine.handleCommand({ type: 'INIT_WORLD', seed: 2026, scenario: 'fortress' });
    engine.spawnMigrantWave(53); // 7 + 53 = 60 settlers

    // Trigger wildlife and active raid pressure
    engine.handleCommand({ type: 'STEP_TICKS', count: 120 });
    const snap = engine.flushFrameDelta(true).snapshot;
    expect(snap?.population).toBeGreaterThanOrEqual(60);
    expect(snap?.perf.avgTickMs ?? 99).toBeLessThan(8);
  });

  it('round-trips v2 saves, migrates legacy v1 metadata, and rejects corrupt/invalid payloads', () => {
    const grid = new WorldGrid();
    const meta: SimSaveMetadata = {
      seed: 42,
      tickCount: 100,
      speed: 1,
      paused: false,
      pauseReason: null,
      surfaceZ: 20,
      minZ: 0,
      maxZ: 39,
      activeZ: 20,
      foodCount: 10,
      drinkCount: 20,
      designatedDigCount: 0,
      alerts: [],
      entities: [],
    };

    const encoded = encodeSimSave(meta, grid);
    const decoded = decodeSimSave(encoded);
    expect(decoded.meta.saveSchemaVersion).toBe(SIM_SAVE_VERSION);
    expect(decoded.meta.seed).toBe(42);
    expect(decoded.meta.worldName).toBe('High Craghold');

    // Legacy v1 metadata migration
    const migrated = migrateSaveMetadata(
      {
        ...meta,
        worldName: undefined,
        settlementName: undefined,
        prioritizedTiles: undefined,
      },
      1
    );
    expect(migrated.saveSchemaVersion).toBe(SIM_SAVE_VERSION);
    expect(migrated.prioritizedTiles).toEqual([]);
    expect(migrated.settlementName).toBe('Craghold Outpost');

    // Corrupt magic & unsupported version rejection
    const badMagic = new Uint8Array(encoded);
    badMagic[0] = 0x58; // 'X'
    expect(() => decodeSimSave(badMagic)).toThrow(/bad magic/);

    const badVer = new Uint8Array(encoded);
    const view = new DataView(badVer.buffer);
    view.setUint32(8, 999, true);
    expect(() => decodeSimSave(badVer)).toThrow(/Unsupported save state version/);

    // Verify magic constant unchanged
    expect(SIM_SAVE_MAGIC).toBe('PFSTATE1');
  });
});

describe('v1.5 Task 5: Cavern Atlas Sprites, Ambient Lighting & 60fps Budget', () => {
  it('preserves existing sprites and includes all new cavern, relief, variant, and creature sprites in atlas.json and SpriteId', () => {
    const atlasPath = resolve(process.cwd(), 'public/assets/tiles/atlas.json');
    const atlas = JSON.parse(readFileSync(atlasPath, 'utf-8')) as {
      frames: Record<string, { frame: { x: number; y: number; w: number; h: number } }>;
    };

    const requiredNewFrames = [
      'cavern_moss',
      'cavern_moss_1',
      'lantern_cap',
      'spore_stalk',
      'glow_crystal',
      'obsidian_glass',
      'cavern_pool',
      'cavern_stalagmite',
      'stone_relief',
      'grass_surface_4',
      'stone_floor_cavern_1',
      'stone_floor_cavern_2',
      'creature_cave_crawler',
      'creature_spore_bat',
      'creature_silkmoth',
      'creature_stone_stalker',
      'creature_deepscale_wyrm',
    ];

    // Existing frames preserved
    expect(atlas.frames.grass_surface?.frame).toEqual({ x: 48, y: 0, w: 16, h: 16 });
    expect(atlas.frames.crop_fungal_3?.frame).toBeDefined();

    for (const name of requiredNewFrames) {
      expect(atlas.frames[name], `Missing frame ${name} in atlas.json`).toBeDefined();
      expect(atlas.frames[name].frame.w).toBe(16);
      expect(atlas.frames[name].frame.h).toBe(16);
    }

    const spriteIds = SpriteId as Record<string, number>;
    expect(spriteIds.CAVERN_MOSS).toBeGreaterThanOrEqual(177);
    expect(spriteIds.LANTERN_CAP).toBeGreaterThanOrEqual(177);
    expect(spriteIds.SPORE_STALK).toBeGreaterThanOrEqual(177);
    expect(spriteIds.GLOW_CRYSTAL).toBeGreaterThanOrEqual(177);
    expect(spriteIds.OBSIDIAN_GLASS).toBeGreaterThanOrEqual(177);
    expect(spriteIds.CAVERN_POOL).toBeGreaterThanOrEqual(177);
    expect(spriteIds.CAVERN_STALAGMITE).toBeGreaterThanOrEqual(177);
    expect(spriteIds.STONE_RELIEF).toBeGreaterThanOrEqual(177);
    expect(spriteIds.CREATURE_CAVE_CRAWLER).toBeGreaterThanOrEqual(177);
    expect(spriteIds.CREATURE_SPORE_BAT).toBeGreaterThanOrEqual(177);
    expect(spriteIds.CREATURE_SILKMOTH).toBeGreaterThanOrEqual(177);
    expect(spriteIds.CREATURE_STONE_STALKER).toBeGreaterThanOrEqual(177);
    expect(spriteIds.CREATURE_DEEPSCALE_WYRM).toBeGreaterThanOrEqual(177);
  });

  it('computeTileLightTint returns warm tint near workshops and cool cyan/violet tint near Lantern-Cap / Glow-Crystal within 60fps budget', () => {
    const cache = new ChunkCache();
    const buf = new ArrayBuffer(5120);
    const mat = new Uint16Array(buf, 0, CHUNK_TILES);
    const flags = new Uint8Array(buf, 2048, CHUNK_TILES);
    const overlay = new Uint16Array(buf, 3072, CHUNK_TILES);

    const floorCode = packVisualTileCode(TileShape.FLOOR, MaterialId.SILT_SHALE);
    mat.fill(floorCode);
    flags.fill(TileFlag.REVEALED);

    // Surface/outside tile at (5, 5)
    flags[5 * 32 + 5] = TileFlag.REVEALED | TileFlag.OUTSIDE;

    // Workshop (smithy = +7) at (10, 10)
    overlay[10 * 32 + 10] = OVERLAY_WORKSHOP_BASE + 7;

    // Bioluminescent Lantern-Cap at (22, 10) and Glow-Crystal at (22, 22)
    mat[10 * 32 + 22] = packVisualTileCode(TileShape.FLOOR, MaterialId.LANTERN_CAP);
    mat[22 * 32 + 22] = packVisualTileCode(TileShape.WALL, MaterialId.GLOW_CRYSTAL);

    cache.applyDiff({
      z: 28,
      cx: 0,
      cy: 0,
      mode: ChunkDiffMode.FullChunk,
      cellCount: CHUNK_TILES,
      buffer: buf,
    });

    // Near workshop -> warm tint (r > b, r > 1)
    const warm = computeTileLightTint(cache, 11, 10, 28, TileFlag.REVEALED);
    expect(warm[0]).toBeGreaterThan(1.0);
    expect(warm[0]).toBeGreaterThan(warm[2]);

    // Near Lantern-Cap -> cool cyan tint (b > r, g > r)
    const coolLantern = computeTileLightTint(cache, 21, 10, 28, TileFlag.REVEALED);
    expect(coolLantern[2]).toBeGreaterThan(coolLantern[0]);
    expect(coolLantern[1]).toBeGreaterThan(coolLantern[0]);

    // Near Glow-Crystal -> cool cyan/violet tint (b > r)
    const coolCrystal = computeTileLightTint(cache, 21, 22, 28, TileFlag.REVEALED);
    expect(coolCrystal[2]).toBeGreaterThan(coolCrystal[0]);

    // Surface/outside tile -> neutral [1, 1, 1]
    const outside = computeTileLightTint(
      cache,
      5,
      5,
      28,
      TileFlag.REVEALED | TileFlag.OUTSIDE
    );
    expect(outside).toEqual([1, 1, 1]);

    // Far unlit underground tile -> neutral [1, 1, 1]
    const unlit = computeTileLightTint(cache, 2, 2, 28, TileFlag.REVEALED);
    expect(unlit).toEqual([1, 1, 1]);

    // Performance: full 32x32 chunk lightmap pass well under 60fps (16.6ms) budget
    const lightMap = new Float32Array(CHUNK_TILES * 3);
    const t0 = performance.now();
    const hasLight = computeChunkLightMap(cache, 28, 0, 0, lightMap);
    const elapsedMs = performance.now() - t0;
    expect(hasLight).toBe(true);
    expect(elapsedMs).toBeLessThan(16.6);
  });
});
