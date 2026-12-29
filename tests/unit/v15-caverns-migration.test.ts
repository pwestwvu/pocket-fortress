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
  TileFlag,
  TileShape,
  getMaterialProperties,
} from '../../src/shared/constants';
import type { EmbarkSitePreview, WorldCell } from '../../src/shared/types';
import { generateLocalMap } from '../../src/sim/gen/localMapGen';
import { generateWorld } from '../../src/sim/gen/worldGen';
import {
  SIM_SAVE_MAGIC,
  SIM_SAVE_VERSION,
  type SimSaveMetadata,
  decodeSimSave,
  encodeSimSave,
} from '../../src/sim/serialization';
import { WorldGrid } from '../../src/sim/world/WorldGrid';

function crc32BytesForTest(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < data.length; i++) {
    crc ^= data[i];
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function buildLegacyPfState1Save(
  meta: SimSaveMetadata,
  legacyShapeVal: number = TileShape.FLOOR,
  legacyMatVal: number = MaterialId.GRASS_TURF
): Uint8Array {
  const legacyTiles = 96 * 96 * LEGACY_MAP_DEPTH; // 368,640
  const gridBytes = legacyTiles * 10;
  const headerBytes = 24;
  const metaBytes = new TextEncoder().encode(JSON.stringify(meta));
  const paddedMetaLen = (metaBytes.byteLength + 3) & ~3;

  const out = new Uint8Array(headerBytes + paddedMetaLen + gridBytes);
  const view = new DataView(out.buffer);
  for (let i = 0; i < SIM_SAVE_MAGIC.length; i++) {
    out[i] = SIM_SAVE_MAGIC.charCodeAt(i);
  }
  view.setUint32(8, 2, true); // legacy v2
  view.setUint32(12, metaBytes.byteLength, true);
  view.setUint32(16, legacyTiles, true);

  let offset = headerBytes;
  out.set(metaBytes, offset);
  offset += paddedMetaLen;

  const shape = new Uint8Array(legacyTiles);
  const materialId = new Uint16Array(legacyTiles);
  const flags = new Uint8Array(legacyTiles);
  const designation = new Uint8Array(legacyTiles);
  const traffic = new Uint8Array(legacyTiles);
  const regionId = new Uint16Array(legacyTiles);
  const overlay = new Uint16Array(legacyTiles);

  // Put a recognizable floor tile at legacy z = 24, x = 10, y = 10
  const legacyIdx = 24 * SLICE_TILES + 10 * 96 + 10;
  shape[legacyIdx] = legacyShapeVal;
  materialId[legacyIdx] = legacyMatVal;

  const layers: ArrayBufferView[] = [
    shape,
    materialId,
    flags,
    designation,
    traffic,
    regionId,
    overlay,
  ];
  for (const layer of layers) {
    const src = new Uint8Array(layer.buffer, layer.byteOffset, layer.byteLength);
    out.set(src, offset);
    offset += src.byteLength;
  }

  const payloadCrc = crc32BytesForTest(out.subarray(headerBytes));
  view.setUint32(20, payloadCrc, true);
  return out;
}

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

describe('v1.5 Task 2: PFSTATE1 (40-z) -> PFSTATE2 (72-z) Save Migration', () => {
  it('migrates a 40-z PFSTATE1 save to 72-z, shifting z by +32 and padding bottom 32 layers with solid stone + bedrock', () => {
    const legacyTileA = 23 * SLICE_TILES + 10 * 96 + 10;
    const legacyTileB = 23 * SLICE_TILES + 12 * 96 + 12;
    const legacyMeta: SimSaveMetadata = {
      saveSchemaVersion: 2,
      seed: 1337,
      tickCount: 500,
      speed: 1,
      paused: false,
      pauseReason: null,
      surfaceZ: 24,
      minZ: 0,
      maxZ: 39,
      activeZ: 24,
      foodCount: 25,
      drinkCount: 30,
      designatedDigCount: 1,
      alerts: [],
      entities: [
        {
          id: 1,
          name: 'Bramwell Flintbeard',
          role: 'Miner',
          sprite: 1,
          x: 10,
          y: 10,
          z: 24,
          xFp: 10 * 256,
          yFp: 10 * 256,
          facing: 0,
          hpPct: 100,
          thirst: 10,
          hunger: 10,
          rest: 10,
          task: 'Idle',
          badge: 0,
          targetX: 11,
          targetY: 11,
          targetZ: 23,
          workProgress: 0,
          pauseTicks: 0,
        },
      ],
      prioritizedTiles: [legacyTileA],
      items: {
        nextId: 2,
        items: [
          {
            id: 1,
            kind: 0,
            category: 2,
            materialId: MaterialId.SPECKLE_GRANITE,
            label: 'Granite Boulder',
            x: 10,
            y: 10,
            z: 23,
            stackCount: 1,
            quality: 0,
            forbidden: false,
          },
        ],
      },
      stockpiles: {
        nextZoneId: 2,
        zones: [
          {
            id: 1,
            name: 'Stone Pile',
            rect: { x0: 12, y0: 12, x1: 12, y1: 12 },
            z: 23,
            categoriesMask: 4,
            minQuality: 0,
            maxCasks: 0,
            maxCrates: 0,
            allowAnywhere: true,
            giveWorkshopIds: [],
            takeFromIds: [],
            tiles: [legacyTileB],
          },
        ],
        miasma: [[legacyTileB, 45]],
      },
      jobs: {
        nextJobId: 2,
        jobs: [
          {
            id: 1,
            kind: 'designation',
            designationType: 1,
            laborId: 0,
            label: 'Mine',
            stage: 'queued',
            priority: 'normal',
            x: 10,
            y: 10,
            z: 23,
            standX: 11,
            standY: 10,
            standZ: 23,
            destX: 12,
            destY: 12,
            destZ: 23,
            destTileIdx: legacyTileB,
            retryAfterTick: 0,
            workProgress: 0,
            workRequired: 10,
            createdAtTick: 100,
          },
        ],
      },
      workshops: {
        nextWorkshopId: 2,
        nextOrderId: 1,
        workshops: [
          {
            id: 1,
            kind: 'mason',
            label: 'Mason',
            x: 15,
            y: 15,
            z: 23,
            orders: [],
          },
        ],
        standingOrders: [],
        kitchenPermissions: [],
        createdWealthMk: 0,
      },
      rooms: {
        nextFurnitureId: 2,
        nextZoneId: 2,
        furniture: [
          {
            id: 1,
            kind: 'bed',
            x: 20,
            y: 20,
            z: 23,
            installed: true,
            installProgress: 100,
            quality: 0,
            valueMk: 10,
            blocksMovement: false,
          },
        ],
        zones: [
          {
            id: 1,
            kind: 'bedroom',
            label: 'Bedroom',
            rect: { x0: 10, y0: 10, x1: 10, y1: 10 },
            z: 23,
            tiles: [legacyTileA],
            enclosed: true,
            overlapped: false,
            score: 10,
            grade: 'Adequate',
          },
        ],
      },
      farming: {
        nextPlotId: 2,
        lastSeason: 'Spring',
        plots: [
          {
            id: 1,
            rect: { x0: 10, y0: 10, x1: 10, y1: 10 },
            z: 24,
            seasonCrop: { Spring: 'fallow', Summer: 'fallow', Autumn: 'fallow', Winter: 'fallow' },
            mixedLightWarning: false,
            tiles: [
              {
                tileIdx: 24 * SLICE_TILES + 10 * 96 + 10,
                x: 10,
                y: 10,
                light: 'surface',
                state: 'empty',
                growthTicks: 0,
                workProgress: 0,
              },
            ],
          },
        ],
      },
      needs: {
        autoPauseModal: {
          hook: 'TANTRUM',
          title: 'Test',
          body: 'Test',
          x: 10,
          y: 10,
          z: 24,
          dismissed: false,
        },
      },
    };

    const legacyBytes = buildLegacyPfState1Save(legacyMeta);
    const decoded = decodeSimSave(legacyBytes);

    expect(decoded.meta.saveSchemaVersion).toBe(SIM_SAVE_VERSION);
    expect(decoded.meta.surfaceZ).toBe(24 + LEGACY_Z_SHIFT);
    expect(decoded.meta.activeZ).toBe(24 + LEGACY_Z_SHIFT);
    expect(decoded.meta.minZ).toBe(0);
    expect(decoded.meta.maxZ).toBe(MAP_DEPTH - 1);

    // Entity z & targetZ shifted by +32
    expect(decoded.meta.entities[0].z).toBe(24 + LEGACY_Z_SHIFT);
    expect(decoded.meta.entities[0].targetZ).toBe(23 + LEGACY_Z_SHIFT);

    // Flat indices shifted by +32 * 9216
    const shiftOffset = LEGACY_Z_SHIFT * SLICE_TILES;
    expect(decoded.meta.prioritizedTiles).toEqual([legacyTileA + shiftOffset]);
    expect(decoded.meta.stockpiles?.miasma).toEqual([[legacyTileB + shiftOffset, 45]]);
    expect((decoded.meta.stockpiles?.zones[0] as { z: number; tiles: number[] }).z).toBe(
      23 + LEGACY_Z_SHIFT
    );
    expect((decoded.meta.stockpiles?.zones[0] as { tiles: number[] }).tiles).toEqual([
      legacyTileB + shiftOffset,
    ]);

    // Job, workshop, room, farming, item z shifted
    const migratedJob = decoded.meta.jobs?.jobs[0] as {
      z: number;
      standZ: number;
      destZ?: number;
      destTileIdx?: number;
    };
    expect(migratedJob.z).toBe(23 + LEGACY_Z_SHIFT);
    expect(migratedJob.standZ).toBe(23 + LEGACY_Z_SHIFT);
    expect(migratedJob.destZ).toBe(23 + LEGACY_Z_SHIFT);
    expect(migratedJob.destTileIdx).toBe(legacyTileB + shiftOffset);

    const migratedWs = (decoded.meta.workshops as { workshops: Array<{ z: number }> }).workshops[0];
    expect(migratedWs.z).toBe(23 + LEGACY_Z_SHIFT);

    const migratedRooms = decoded.meta.rooms as {
      furniture: Array<{ z: number }>;
      zones: Array<{ z: number; tiles: number[] }>;
    };
    expect(migratedRooms.furniture[0].z).toBe(23 + LEGACY_Z_SHIFT);
    expect(migratedRooms.zones[0].z).toBe(23 + LEGACY_Z_SHIFT);
    expect(migratedRooms.zones[0].tiles).toEqual([legacyTileA + shiftOffset]);

    const migratedFarm = decoded.meta.farming as {
      plots: Array<{ z: number; tiles: Array<{ tileIdx: number }> }>;
    };
    expect(migratedFarm.plots[0].z).toBe(24 + LEGACY_Z_SHIFT);
    expect(migratedFarm.plots[0].tiles[0].tileIdx).toBe(
      24 * SLICE_TILES + 10 * 96 + 10 + shiftOffset
    );

    const migratedNeeds = decoded.meta.needs as { autoPauseModal?: { z?: number } };
    expect(migratedNeeds.autoPauseModal?.z).toBe(56);

    const migratedItem = (decoded.meta.items?.items[0] as { z: number });
    expect(migratedItem.z).toBe(23 + LEGACY_Z_SHIFT);

    // Grid dimensions & shifted tile contents
    expect(decoded.shape.length).toBe(TOTAL_TILES);
    const shiftedIdx = (24 + LEGACY_Z_SHIFT) * SLICE_TILES + 10 * 96 + 10;
    expect(decoded.shape[shiftedIdx]).toBe(TileShape.FLOOR);
    expect(decoded.materialId[shiftedIdx]).toBe(MaterialId.GRASS_TURF);

    // Bottom 32 layers: z = 0 is BEDROCK, z = 1..31 is solid stone (SILT_SHALE / SPECKLE_GRANITE), zero cavern air pockets
    let bedrockMismatches = 0;
    for (let i = 0; i < SLICE_TILES; i++) {
      if (decoded.shape[i] !== TileShape.WALL || decoded.materialId[i] !== MaterialId.BEDROCK) {
        bedrockMismatches++;
      }
    }
    expect(bedrockMismatches).toBe(0);

    let stoneMismatches = 0;
    for (let z = 1; z < LEGACY_Z_SHIFT; z++) {
      const sliceBase = z * SLICE_TILES;
      for (let i = 0; i < SLICE_TILES; i++) {
        const mat = decoded.materialId[sliceBase + i];
        if (
          decoded.shape[sliceBase + i] !== TileShape.WALL ||
          (mat !== MaterialId.SILT_SHALE && mat !== MaterialId.SPECKLE_GRANITE)
        ) {
          stoneMismatches++;
        }
      }
    }
    expect(stoneMismatches).toBe(0);
  });

  it('round-trips PFSTATE2 (72-z) saves without shifting z coordinates', () => {
    const grid = new WorldGrid();
    const idx = 55 * SLICE_TILES + 10 * 96 + 10;
    grid.shape[idx] = TileShape.FLOOR;
    grid.materialId[idx] = MaterialId.GLOW_CRYSTAL;

    const meta: SimSaveMetadata = {
      seed: 99,
      tickCount: 10,
      speed: 1,
      paused: false,
      pauseReason: null,
      surfaceZ: 56,
      minZ: 0,
      maxZ: 71,
      activeZ: 55,
      foodCount: 10,
      drinkCount: 10,
      designatedDigCount: 0,
      alerts: [],
      entities: [],
      prioritizedTiles: [idx],
    };

    const encoded = encodeSimSave(meta, grid);
    expect(String.fromCharCode(...encoded.subarray(0, 8))).toBe('PFSTATE2');
    const decoded = decodeSimSave(encoded);
    expect(decoded.meta.surfaceZ).toBe(56);
    expect(decoded.meta.activeZ).toBe(55);
    expect(decoded.meta.maxZ).toBe(71);
    expect(decoded.meta.prioritizedTiles).toEqual([idx]);
    expect(decoded.shape[idx]).toBe(TileShape.FLOOR);
    expect(decoded.materialId[idx]).toBe(MaterialId.GLOW_CRYSTAL);
  });
});

describe('v1.5 Task 3: Two Underground Cavern Layers in localMapGen', () => {
  it('shifts surfaceZ to 50..58, carves Upper Fungal (26..34) and Deep Echo (8..16) caverns hidden, exports cavernAnchors, and completes in < 2500ms', () => {
    const world = generateWorld(1337, 'small');
    const selected: WorldCell[] = world.cells.slice(0, 4);
    const preview: EmbarkSitePreview = {
      wx: 4,
      wy: 4,
      cursorSize: 2,
      valid: true,
      biomes: ['Forest'],
      avgElevation: 160,
      relief: 'Rolling',
      avgTemperature: 55,
      avgRainfall: 55,
      savageryLabel: 'Calm',
      soilDepth: 'Shallow',
      hasRiver: true,
      treeCover: 'Dense',
      shallowMetals: true,
      deepMetals: true,
      fluxStone: true,
      reachableFactions: [0],
    };

    const grid = new WorldGrid();
    const t0 = performance.now();
    const res = generateLocalMap(grid, 1337, preview, selected);
    const elapsedMs = performance.now() - t0;

    expect(elapsedMs).toBeLessThan(2500);
    expect(res.surfaceZ).toBeGreaterThanOrEqual(50);
    expect(res.surfaceZ).toBeLessThanOrEqual(58);

    // Upper Fungal Cavern (z = 26..34)
    let upperAirCount = 0;
    let gloomMossCount = 0;
    let fungalTreeCount = 0;
    let glowCrystalCount = 0;
    let upperPoolCount = 0;
    let upperRevealedCount = 0;

    for (let z = 26; z <= 34; z++) {
      for (let y = 0; y < MAP_HEIGHT; y++) {
        for (let x = 0; x < MAP_WIDTH; x++) {
          const idx = grid.index(x, y, z);
          const shape = grid.shape[idx];
          const mat = grid.materialId[idx];
          if ((grid.flags[idx] & TileFlag.REVEALED) !== 0) {
            upperRevealedCount++;
          }
          if (shape === TileShape.OPEN_SPACE) upperAirCount++;
          if (mat === MaterialId.GLOOM_MOSS) gloomMossCount++;
          if (mat === MaterialId.LANTERN_CAP || mat === MaterialId.SPORE_STALK) {
            fungalTreeCount++;
          }
          if (mat === MaterialId.GLOW_CRYSTAL) glowCrystalCount++;
          if (mat === MaterialId.CAVERN_POOL) upperPoolCount++;
        }
      }
    }

    expect(upperRevealedCount).toBe(0);
    expect(upperAirCount).toBeGreaterThan(500);
    expect(gloomMossCount).toBeGreaterThan(50);
    expect(fungalTreeCount).toBeGreaterThan(10);
    expect(glowCrystalCount).toBeGreaterThan(5);
    expect(upperPoolCount).toBeGreaterThan(10);

    // Deep Echo Cavern (z = 8..16)
    let deepAirCount = 0;
    let obsidianCount = 0;
    let starveinCount = 0;
    let deepPoolCount = 0;
    let deepRevealedCount = 0;

    for (let z = 8; z <= 16; z++) {
      for (let y = 0; y < MAP_HEIGHT; y++) {
        for (let x = 0; x < MAP_WIDTH; x++) {
          const idx = grid.index(x, y, z);
          const shape = grid.shape[idx];
          const mat = grid.materialId[idx];
          if ((grid.flags[idx] & TileFlag.REVEALED) !== 0) {
            deepRevealedCount++;
          }
          if (shape === TileShape.OPEN_SPACE) deepAirCount++;
          if (mat === MaterialId.OBSIDIAN_GLASS) obsidianCount++;
          if (mat === MaterialId.STARVEIN_ORE) starveinCount++;
          if (mat === MaterialId.CAVERN_POOL) deepPoolCount++;
        }
      }
    }

    expect(deepRevealedCount).toBe(0);
    expect(deepAirCount).toBeGreaterThan(500);
    expect(obsidianCount).toBeGreaterThan(10);
    expect(starveinCount).toBeGreaterThan(5);
    expect(deepPoolCount).toBeGreaterThan(10);

    // Exported cavernAnchors for Task 4 deep spawning
    expect(Array.isArray(res.cavernAnchors)).toBe(true);
    const layer1Anchors = res.cavernAnchors.filter((a) => a.layer === 1);
    const layer2Anchors = res.cavernAnchors.filter((a) => a.layer === 2);
    expect(layer1Anchors.length).toBeGreaterThan(0);
    expect(layer2Anchors.length).toBeGreaterThan(0);
    for (const a of layer1Anchors) {
      expect(a.z).toBeGreaterThanOrEqual(26);
      expect(a.z).toBeLessThanOrEqual(34);
      expect(grid.shape[grid.index(a.x, a.y, a.z)]).toBe(TileShape.FLOOR);
    }
    for (const a of layer2Anchors) {
      expect(a.z).toBeGreaterThanOrEqual(8);
      expect(a.z).toBeLessThanOrEqual(16);
      expect(grid.shape[grid.index(a.x, a.y, a.z)]).toBe(TileShape.FLOOR);
    }
  });
});

describe('v1.5 Task 4: Cavern Breach Discovery, regionId Rebuild & Capped Deep Ecology', () => {
  it('defines all 5 clean-room cavern species and spawns/respawns capped at CAVERN_CREATURE_CAP=18 only at Layer 2 anchors', async () => {
    const constants = await import('../../src/shared/constants');
    const { WildlifeManager } = await import('../../src/sim/wildlife/wildlifeManager');
    const { Mulberry32 } = await import('../../src/shared/rng');
    const { CombatManager } = await import('../../src/sim/combat/combatManager');
    const { ItemStore } = await import('../../src/sim/items/itemStore');
    const { LaborManager } = await import('../../src/sim/labors/laborManager');
    const { NeedsMoodManager } = await import('../../src/sim/needs/needsMoodManager');

    const cavernSpecies = constants.CAVERN_SPECIES;
    expect(cavernSpecies).toBeDefined();
    expect(cavernSpecies.map((s) => s.label)).toEqual([
      'Blind Cave-Crawler',
      'Spore-Bat',
      'Silkmoth',
      'Stone-Stalker',
      'Deepscale Wyrm',
    ]);

    const world = generateWorld(1337, 'small');
    const selected: WorldCell[] = world.cells.slice(0, 4);
    const preview: EmbarkSitePreview = {
      wx: 4,
      wy: 4,
      cursorSize: 2,
      valid: true,
      biomes: ['Forest'],
      avgElevation: 160,
      relief: 'Rolling',
      avgTemperature: 55,
      avgRainfall: 55,
      savageryLabel: 'Calm',
      soilDepth: 'Shallow',
      hasRiver: true,
      treeCover: 'Dense',
      shallowMetals: true,
      deepMetals: true,
      fluxStone: true,
      reachableFactions: [0],
    };

    const grid = new WorldGrid();
    const res = generateLocalMap(grid, 1337, preview, selected);
    const rng = new Mulberry32(1337);
    const wm = new WildlifeManager();
    wm.spawnCavernEcology(grid, res.cavernAnchors, rng);

    const initialCavern = wm.getAnimals().filter((a) => a.z < 36);
    expect(initialCavern.length).toBeGreaterThan(0);
    expect(initialCavern.length).toBeLessThanOrEqual(CAVERN_CREATURE_CAP);

    const layer1Labels = new Set(['Blind Cave-Crawler', 'Spore-Bat', 'Silkmoth']);
    const layer2Labels = new Set(['Stone-Stalker', 'Deepscale Wyrm']);
    for (const a of initialCavern) {
      if (a.z >= 26 && a.z <= 34) {
        expect(layer1Labels.has(a.label)).toBe(true);
      } else {
        expect(a.z).toBeGreaterThanOrEqual(8);
        expect(a.z).toBeLessThanOrEqual(16);
        expect(layer2Labels.has(a.label)).toBe(true);
      }
    }

    // Clear all cavern creatures and run wildlife ticks to verify deep-only respawns capped at 18
    const itemStore = new ItemStore();
    const combatManager = new CombatManager();
    const laborManager = new LaborManager();
    const needsMoodManager = new NeedsMoodManager();
    for (const a of [...wm.getAnimals()]) {
      wm.killAnimal(a, itemStore, combatManager);
    }
    expect(wm.getAnimals().length).toBe(0);

    const layer2Anchors = res.cavernAnchors.filter((a) => a.layer === 2);
    const seenIds = new Set<number>();
    const newlySpawned: typeof initialCavern = [];
    for (let tick = 1; tick <= 4500; tick++) {
      wm.stepTick(
        grid,
        res.surfaceZ,
        tick,
        rng,
        [],
        itemStore,
        combatManager,
        laborManager,
        needsMoodManager,
        [],
        () => {}
      );
      expect(wm.getCavernCount()).toBeLessThanOrEqual(CAVERN_CREATURE_CAP);
      for (const a of wm.getAnimals()) {
        if (a.z < 36 && !seenIds.has(a.id)) {
          seenIds.add(a.id);
          newlySpawned.push({ ...a });
        }
      }
    }

    expect(newlySpawned.length).toBe(CAVERN_CREATURE_CAP);
    expect(wm.getCavernCount()).toBe(CAVERN_CREATURE_CAP);
    for (const a of newlySpawned) {
      expect(a.z).toBeGreaterThanOrEqual(8);
      expect(a.z).toBeLessThanOrEqual(16);
      expect(layer2Labels.has(a.label)).toBe(true);
      const nearLayer2Anchor = layer2Anchors.some(
        (anc) => anc.z === a.z && Math.abs(anc.x - a.x) <= 2 && Math.abs(anc.y - a.y) <= 2
      );
      expect(nearLayer2Anchor).toBe(true);
    }
  });

  it('triggers CAVERN_BREACHED auto-pause once per layer, flood-reveals cavern, and merges regionId on dig breach', async () => {
    const { SimEngine } = await import('../../src/sim/engine');
    const { readWorldCell } = await import('../../src/shared/protocol');
    const { findMatchingSites } = await import('../../src/sim/gen/embarkEval');

    const engine = new SimEngine(1337);
    const genMsgs = engine.handleCommand({
      type: 'GENERATE_WORLD',
      seed: 1337,
      size: 'small',
      historyYears: 50,
    });
    expect(genMsgs[0].type).toBe('WORLD_GENERATED');
    if (genMsgs[0].type !== 'WORLD_GENERATED') return;

    const view = new DataView(genMsgs[0].gridBuffer);
    const cells: WorldCell[] = [];
    for (let i = 0; i < genMsgs[0].width * genMsgs[0].height; i++) {
      cells.push(readWorldCell(view, i));
    }
    const validSite = findMatchingSites(
      cells,
      genMsgs[0].width,
      genMsgs[0].height,
      2,
      {}
    )[0];
    expect(validSite).toBeDefined();

    const embarkMsgs = engine.handleCommand({
      type: 'SELECT_EMBARK',
      wx: validSite.wx,
      wy: validSite.wy,
      cursorSize: 2,
      settlementName: 'Deepwatch',
    });
    expect(embarkMsgs[0].type).toBe('READY');

    // Find an unrevealed Layer 1 cavern floor tile adjacent to a WALL tile, with an isolated WALL tile at (x-2, y, z)
    let breachWall: { x: number; y: number; z: number } | null = null;
    let cavernFloor: { x: number; y: number; z: number } | null = null;
    for (let y = 5; y < MAP_HEIGHT - 5 && !breachWall; y++) {
      for (let x = 5; x < MAP_WIDTH - 5 && !breachWall; x++) {
        const z = 26;
        const idx = engine.grid.index(x, y, z);
        if (
          engine.grid.shape[idx] === TileShape.FLOOR &&
          (engine.grid.flags[idx] & TileFlag.REVEALED) === 0
        ) {
          const adjIdx = engine.grid.index(x - 1, y, z);
          const standIdx = engine.grid.index(x - 2, y, z);
          if (
            engine.grid.shape[adjIdx] === TileShape.WALL &&
            engine.grid.shape[standIdx] === TileShape.WALL
          ) {
            let isolated = true;
            for (let oy = -1; oy <= 1 && isolated; oy++) {
              for (let ox = -1; ox <= 1; ox++) {
                if (engine.grid.shape[engine.grid.index(x - 2 + ox, y + oy, z)] !== TileShape.WALL) {
                  isolated = false;
                  break;
                }
              }
            }
            if (isolated) {
              // Carve a small isolated access chamber at (x-2, y, z) so a miner can stand and mine (x-1, y, z)
              engine.grid.shape[standIdx] = TileShape.FLOOR;
              engine.grid.flags[standIdx] |= TileFlag.REVEALED;
              engine.regionGraph.onTileOpened(engine.grid, x - 2, y, z);
              breachWall = { x: x - 1, y, z };
              cavernFloor = { x, y, z };
            }
          }
        }
      }
    }

    expect(breachWall).not.toBeNull();
    expect(cavernFloor).not.toBeNull();

    // Place miner at (breachWall.x - 1, breachWall.y, breachWall.z) and enable MINING
    const { LaborId } = await import('../../src/shared/constants');
    const settlers = (
      engine as unknown as {
        entities: Array<{
          id: number;
          x: number;
          y: number;
          z: number;
          xFp: number;
          yFp: number;
          activeJobId?: number;
        }>;
      }
    ).entities;
    settlers[0].x = breachWall!.x - 1;
    settlers[0].y = breachWall!.y;
    settlers[0].z = breachWall!.z;
    settlers[0].xFp = settlers[0].x * 256;
    settlers[0].yFp = settlers[0].y * 256;
    settlers[0].activeJobId = undefined;
    engine.handleCommand({
      type: 'SET_LABOR_LOCK',
      unitId: settlers[0].id,
      laborId: LaborId.MINING,
      lock: 'on',
    });

    // Before mining: not connected, cavern floor unrevealed
    expect(
      engine.regionGraph.areConnected(
        engine.grid,
        settlers[0].x,
        settlers[0].y,
        settlers[0].z,
        cavernFloor!.x,
        cavernFloor!.y,
        cavernFloor!.z
      )
    ).toBe(false);

    engine.handleCommand({
      type: 'ISSUE_DESIGNATION',
      tool: 'dig',
      subTool: 'mine',
      rect: {
        x0: breachWall!.x,
        y0: breachWall!.y,
        x1: breachWall!.x,
        y1: breachWall!.y,
      },
      z: breachWall!.z,
    });

    // Step ticks until mining completes and triggers CAVERN_BREACHED
    for (let i = 0; i < 200; i++) {
      engine.stepSingleTick();
      if (engine.needsMoodManager.getAutoPauseModal()?.hook === 'CAVERN_BREACHED') {
        break;
      }
    }

    const modal = engine.needsMoodManager.getAutoPauseModal();
    expect(modal?.hook).toBe('CAVERN_BREACHED');
    expect(modal?.title).toBe('Cavern Breached!');
    const snap = engine.flushFrameDelta(true).snapshot;
    expect(snap?.paused).toBe(true);
    expect(snap?.pauseReason).toBe('Cavern Breached!');
    expect(snap?.alerts.some((a) => a.text.includes('Cavern Breached!'))).toBe(true);

    // Cavern floor flood-revealed
    const cfIdx = engine.grid.index(cavernFloor!.x, cavernFloor!.y, cavernFloor!.z);
    expect((engine.grid.flags[cfIdx] & TileFlag.REVEALED) !== 0).toBe(true);

    // regionId connects the fortress tile to the cavern floor
    expect(
      engine.regionGraph.areConnected(
        engine.grid,
        settlers[0].x,
        settlers[0].y,
        settlers[0].z,
        cavernFloor!.x,
        cavernFloor!.y,
        cavernFloor!.z
      )
    ).toBe(true);

    // PFSTATE2 save/load round-trips cavernAnchors and breachedCavernLayers
    const saveMsgs = engine.handleCommand({ type: 'REQUEST_SAVE', slotId: 'cavern-test' });
    expect(saveMsgs[0].type).toBe('SAVE_EXPORT');
    if (saveMsgs[0].type !== 'SAVE_EXPORT') return;

    const restoredEngine = new SimEngine(1337);
    restoredEngine.handleCommand({
      type: 'LOAD_SAVE',
      buffer: saveMsgs[0].compressedBuffer,
    });
    expect(restoredEngine.wildlifeManager.getCavernAnchors().length).toBe(
      engine.wildlifeManager.getCavernAnchors().length
    );
    expect(restoredEngine.wildlifeManager.getCavernCount()).toBe(
      engine.wildlifeManager.getCavernCount()
    );

    // Re-checking a Layer 1 breach after save/load does not fire CAVERN_BREACHED a second time
    restoredEngine.needsMoodManager.setAutoPauseModal(null);
    restoredEngine.handleCommand({ type: 'SET_SPEED', speed: 1, seq: 1 });
    // Even if an unrevealed tile existed on Layer 1, breachedCavernLayers blocks duplicate pause
    const breachAlertsBefore = restoredEngine
      .flushFrameDelta(true)
      .snapshot?.alerts.filter((a) => a.text.includes('Cavern Breached!')).length ?? 0;
    // Trigger checkCavernBreachAt on an already-breached layer
    restoredEngine.checkCavernBreachAt(breachWall!.x, breachWall!.y, breachWall!.z);
    expect(restoredEngine.needsMoodManager.getAutoPauseModal()).toBeNull();
    const breachAlertsAfter = restoredEngine
      .flushFrameDelta(true)
      .snapshot?.alerts.filter((a) => a.text.includes('Cavern Breached!')).length ?? 0;
    expect(breachAlertsAfter).toBe(breachAlertsBefore);
  });

  it('detects CAVERN_BREACHED when CHANNEL opens a ramp at z-1 adjacent to a 1-tile-high unrevealed pocket', async () => {
    const { SimEngine } = await import('../../src/sim/engine');
    const { LaborId } = await import('../../src/shared/constants');

    const engine = new SimEngine(1337);
    engine.initWorld(1337, 'fortress');

    // Carve an isolated unrevealed cavern pocket at z=26, x=20, y=20 (with OPEN_SPACE at z=27 so z=26 is walkable)
    const pocketIdx = engine.grid.index(20, 20, 26);
    const pocketAboveIdx = engine.grid.index(20, 20, 27);
    engine.grid.shape[pocketIdx] = TileShape.FLOOR;
    engine.grid.materialId[pocketIdx] = MaterialId.GLOOM_MOSS;
    engine.grid.flags[pocketIdx] = 0;
    engine.grid.shape[pocketAboveIdx] = TileShape.OPEN_SPACE;
    engine.grid.materialId[pocketAboveIdx] = MaterialId.AIR;
    engine.grid.flags[pocketAboveIdx] = 0;
    engine.regionGraph.onTileOpened(engine.grid, 20, 20, 26);

    // Ensure (19, 20, 26) is WALL (will become RAMP) and (19, 20, 27) is FLOOR (will be CHANNELED)
    const belowIdx = engine.grid.index(19, 20, 26);
    engine.grid.shape[belowIdx] = TileShape.WALL;
    engine.grid.flags[belowIdx] = 0;

    const standIdx = engine.grid.index(18, 20, 27);
    const chanIdx = engine.grid.index(19, 20, 27);
    engine.grid.shape[standIdx] = TileShape.FLOOR;
    engine.grid.flags[standIdx] = TileFlag.REVEALED;
    engine.grid.shape[chanIdx] = TileShape.FLOOR;
    engine.grid.flags[chanIdx] = TileFlag.REVEALED;
    engine.regionGraph.onTileOpened(engine.grid, 18, 20, 27);
    engine.regionGraph.onTileOpened(engine.grid, 19, 20, 27);

    const settlers = (
      engine as unknown as {
        entities: Array<{
          id: number;
          x: number;
          y: number;
          z: number;
          xFp: number;
          yFp: number;
          activeJobId?: number;
        }>;
      }
    ).entities;
    settlers[0].x = 18;
    settlers[0].y = 20;
    settlers[0].z = 27;
    settlers[0].xFp = 18 * 256;
    settlers[0].yFp = 20 * 256;
    settlers[0].activeJobId = undefined;
    engine.handleCommand({
      type: 'SET_LABOR_LOCK',
      unitId: settlers[0].id,
      laborId: LaborId.MINING,
      lock: 'on',
    });

    engine.handleCommand({
      type: 'ISSUE_DESIGNATION',
      tool: 'dig',
      subTool: 'channel',
      rect: { x0: 19, y0: 20, x1: 19, y1: 20 },
      z: 27,
    });

    for (let i = 0; i < 200; i++) {
      engine.stepSingleTick();
      if (engine.needsMoodManager.getAutoPauseModal()?.hook === 'CAVERN_BREACHED') {
        break;
      }
    }

    expect(engine.needsMoodManager.getAutoPauseModal()?.hook).toBe('CAVERN_BREACHED');
    expect((engine.grid.flags[pocketIdx] & TileFlag.REVEALED) !== 0).toBe(true);
    expect(engine.regionGraph.areConnected(engine.grid, 19, 20, 26, 20, 20, 26)).toBe(true);
  });

  it('chopping a trunkH = 2 LANTERN_CAP leaves GLOOM_MOSS floor and clears both upper trunk and canopy', async () => {
    const { SimEngine } = await import('../../src/sim/engine');
    const { LaborId } = await import('../../src/shared/constants');

    const engine = new SimEngine(1337);
    engine.initWorld(1337, 'fortress');

    // Clear a small cavern room around (30, 30, 28)
    for (let dz = 0; dz <= 2; dz++) {
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          const tx = 30 + dx;
          const ty = 30 + dy;
          const tz = 28 + dz;
          const idx = engine.grid.index(tx, ty, tz);
          engine.grid.shape[idx] = dz === 0 ? TileShape.FLOOR : TileShape.OPEN_SPACE;
          engine.grid.materialId[idx] = dz === 0 ? MaterialId.GLOOM_MOSS : MaterialId.AIR;
          engine.grid.flags[idx] = TileFlag.REVEALED;
          engine.regionGraph.onTileOpened(engine.grid, tx, ty, tz);
        }
      }
    }

    // Place trunkH = 2 LANTERN_CAP at (30, 30, 28..29) and canopy at z = 30
    const baseIdx = engine.grid.index(30, 30, 28);
    const upperIdx = engine.grid.index(30, 30, 29);
    const capCenterIdx = engine.grid.index(30, 30, 30);
    const capSideIdx = engine.grid.index(31, 30, 30);
    engine.grid.shape[baseIdx] = TileShape.TREE_TRUNK;
    engine.grid.materialId[baseIdx] = MaterialId.LANTERN_CAP;
    engine.grid.shape[upperIdx] = TileShape.TREE_TRUNK;
    engine.grid.materialId[upperIdx] = MaterialId.LANTERN_CAP;
    engine.grid.shape[capCenterIdx] = TileShape.TREE_CANOPY;
    engine.grid.materialId[capCenterIdx] = MaterialId.LANTERN_CAP;
    engine.grid.shape[capSideIdx] = TileShape.TREE_CANOPY;
    engine.grid.materialId[capSideIdx] = MaterialId.LANTERN_CAP;

    const settlers = (
      engine as unknown as {
        entities: Array<{
          id: number;
          x: number;
          y: number;
          z: number;
          xFp: number;
          yFp: number;
          activeJobId?: number;
        }>;
      }
    ).entities;
    settlers[0].x = 29;
    settlers[0].y = 30;
    settlers[0].z = 28;
    settlers[0].xFp = 29 * 256;
    settlers[0].yFp = 30 * 256;
    settlers[0].activeJobId = undefined;
    engine.handleCommand({
      type: 'SET_LABOR_LOCK',
      unitId: settlers[0].id,
      laborId: LaborId.WOODCUTTING,
      lock: 'on',
    });

    engine.handleCommand({
      type: 'ISSUE_DESIGNATION',
      tool: 'dig',
      subTool: 'chop',
      rect: { x0: 30, y0: 30, x1: 30, y1: 30 },
      z: 28,
    });

    for (let i = 0; i < 200; i++) {
      engine.stepSingleTick();
      if (engine.grid.shape[baseIdx] === TileShape.FLOOR) break;
    }

    expect(engine.grid.shape[baseIdx]).toBe(TileShape.FLOOR);
    expect(engine.grid.materialId[baseIdx]).toBe(MaterialId.GLOOM_MOSS);
    expect(engine.grid.shape[upperIdx]).toBe(TileShape.OPEN_SPACE);
    expect(engine.grid.materialId[upperIdx]).toBe(MaterialId.AIR);
    expect(engine.grid.shape[capCenterIdx]).toBe(TileShape.OPEN_SPACE);
    expect(engine.grid.materialId[capCenterIdx]).toBe(MaterialId.AIR);
    expect(engine.grid.shape[capSideIdx]).toBe(TileShape.OPEN_SPACE);
    expect(engine.grid.materialId[capSideIdx]).toBe(MaterialId.AIR);
  });
});



