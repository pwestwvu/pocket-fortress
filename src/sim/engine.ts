import {
  BIOME_NAMES,
  BiomeId,
  type BiomeIdValue,
  CHUNK_SIZE,
  CHUNK_TILES,
  CHUNKS_PER_AXIS,
  DAYS_PER_MONTH,
  DesignationType,
  ENTITY_RECORD_BYTES,
  EntityKind,
  FULL_CHUNK_BYTES,
  ItemKind,
  LaborId,
  MAP_DEPTH,
  MAP_HEIGHT,
  MAP_WIDTH,
  MATERIAL_NAMES,
  MAX_SETTLERS_CAP,
  MONTH_NAMES,
  MONTHS_PER_YEAR,
  MaterialId,
  OFFICE_META,
  OVERLAY_DESIGNATION_BASE,
  PROTOCOL_VERSION,
  SEASON_NAMES,
  SHAPE_NAMES,
  SPARSE_CELL_BYTES,
  SkillId,
  type SkillIdValue,
  SpriteId,
  TICKS_PER_DAY,
  TileFlag,
  TileShape,
  ZONE_KINDS,
  type ZoneKind,
  packOverlay,
  packVisualTileCode,
  unpackOverlayBase,
  unpackOverlayPriority,
} from '../shared/constants';
import {
  ChunkDiffMode,
  type DirtyChunkDiff,
  type EntityDelta,
  type SimCommand,
  type WorkerOutMessage,
  writeEntityRecord,
} from '../shared/protocol';
import { Mulberry32, splitMix32 } from '../shared/rng';
import type {
  DesignationPriority,
  EntityMetaEntry,
  InspectedTarget,
  SimSpeed,
  SupplyItem,
  TileRect,
  UiAlert,
  UiSnapshot,
  WorldCell,
  WorldChronicle,
} from '../shared/types';
import { CombatManager } from './combat/combatManager';
import { FarmManager, getSeasonForTick } from './farming/farmManager';
import {
  evaluateEmbarkSite,
  getSelectedWorldCells,
} from './gen/embarkEval';
import { generateHistory } from './gen/historyGen';
import { generateLocalMap } from './gen/localMapGen';
import {
  createDefaultSupplies,
  createQuickStartCrew,
  resolveSettlerPrimaryRoleAndSprite,
  validateEmbarkCrew,
} from './gen/startingCrew';
import {
  generateWorld,
  packWorldGridBuffer,
} from './gen/worldGen';
import { ItemStore, type ItemRecord } from './items/itemStore';
import {
  JobManager,
  type JobWorkerEntity,
  type SimJob,
  resolveDesignationType,
} from './jobs/jobManager';
import { LaborManager, type SettlerLaborRecord } from './labors/laborManager';
import { MilitaryManager, isTrapKind } from './military/militaryManager';
import { NeedsMoodManager } from './needs/needsMoodManager';
import { type Coord3D, RegionGraph } from './path/regionGraph';
import { RoomManager, isFurnitureKind } from './rooms/roomManager';
import {
  decodeSimSave,
  encodeSimSave,
  type SerializedEntity,
} from './serialization';
import {
  StockpileManager,
  type StockpileZone,
  overlayIdForStockpileMask,
} from './stockpiles/stockpileManager';
import { PoliticsManager, type PoliticsSettlerView } from './society/politicsManager';
import { SocialManager } from './society/socialManager';
import { VisitorManager } from './society/visitorManager';
import { TradeManager } from './trade/tradeManager';
import { WildlifeManager } from './wildlife/wildlifeManager';
import { getTopSkillsForEntity } from './workshops/skillQuality';
import { WorkshopManager, isWorkshopKind } from './workshops/workshopManager';
import { WorldGrid } from './world/WorldGrid';
import { isWalkable as isTileWalkable } from './world/geometry';
import {
  FORTRESS_SURFACE_Z,
  type FortressSettlerSpawn,
  generateM1Fortress,
} from './world/m1FortressGen';

type SettlerEntity = SerializedEntity;

const SETTLER_ROSTER: Array<{
  name: string;
  role: string;
  sprite: number;
  x: number;
  y: number;
  z: number;
}> = [
  { name: 'Bramwell Flintbeard', role: 'Miner', sprite: SpriteId.SETTLER_MINER, x: 46, y: 47, z: 3 },
  { name: 'Tamsin Ironpick', role: 'Miner', sprite: SpriteId.SETTLER_MINER, x: 47, y: 49, z: 2 },
  { name: 'Orin Oakheart', role: 'Woodwright', sprite: SpriteId.SETTLER_WOODWRIGHT, x: 51, y: 47, z: 3 },
  { name: 'Kaelen Shalehand', role: 'Stonecutter', sprite: SpriteId.SETTLER_STONECUTTER, x: 43, y: 48, z: 1 },
  { name: 'Mira Hearthsong', role: 'Grower', sprite: SpriteId.SETTLER_WOODWRIGHT, x: 53, y: 49, z: 3 },
  { name: 'Doran Coppervein', role: 'Brewer', sprite: SpriteId.SETTLER_STONECUTTER, x: 49, y: 47, z: 2 },
  { name: 'Sera Mossbrow', role: 'Smith', sprite: SpriteId.SETTLER_MINER, x: 45, y: 48, z: 1 },
];

export class SimEngine {
  readonly grid = new WorldGrid();
  readonly regionGraph = new RegionGraph();
  readonly itemStore = new ItemStore();
  readonly stockpileManager = new StockpileManager();
  readonly jobManager = new JobManager();
  readonly laborManager = new LaborManager();
  readonly workshopManager = new WorkshopManager();
  readonly roomManager = new RoomManager();
  readonly farmManager = new FarmManager();
  readonly needsMoodManager = new NeedsMoodManager();
  readonly combatManager = new CombatManager();
  readonly wildlifeManager = new WildlifeManager();
  readonly militaryManager = new MilitaryManager();
  readonly tradeManager = new TradeManager();
  readonly socialManager = new SocialManager();
  readonly visitorManager = new VisitorManager();
  readonly politicsManager = new PoliticsManager();

  private rng = new Mulberry32(1337);
  private socialRng = new Mulberry32(0x51a7c0de);
  private seed = 1337;
  private tickCount = 0;
  private speed: SimSpeed = 1;
  private paused = false;
  private lastSpeedSeq = 0;
  private pauseReason: string | null = null;
  private surfaceZ = 3;
  private minZ = 0;
  private maxZ = 4;
  private activeZ = 3;

  private currentWorld: {
    seed: number;
    size: 'tiny' | 'small';
    width: 17 | 33;
    height: 17 | 33;
    cells: WorldCell[];
    chronicle: WorldChronicle;
  } | null = null;
  private worldName = 'High Craghold';
  private settlementName = 'Craghold Outpost';
  private supplies: SupplyItem[] = createDefaultSupplies();

  private entities: SettlerEntity[] = [];
  private settlerPaths = new Map<number, Coord3D[]>();
  private metaDirty = true;
  private laborDirty = true;
  private inspectedEntityId: number | null = null;
  private inspectedTile: { x: number; y: number; z: number } | null = null;
  private selectedStockpileId: number | null = null;

  private alerts: UiAlert[] = [];
  private foodCount = 42;
  private drinkCount = 60;
  private designatedDigCount = 0;

  private dirtyFullSlices = new Set<number>();
  private dirtyCells = new Map<string, Set<number>>();
  private sentSlices = new Set<number>();
  private prioritizedTiles = new Set<number>();
  private breachedCavernLayers = new Set<1 | 2>();

  private lastTickMs = 0;
  private avgTickMs = 0;

  private readonly markDirtyBound = (x: number, y: number, z: number): void => {
    this.markTileDirty(x, y, z);
  };
  private readonly onDesignationCompletedBound = (
    x: number,
    y: number,
    z: number
  ): void => {
    this.checkCavernBreachAt(x, y, z);
  };
  private readonly onSettlerDeathBound = (
    unitId: number,
    dx: number,
    dy: number,
    dz: number
  ): void => {
    this.handleSettlerDeath(unitId, dx, dy, dz);
  };
  private readonly recoverSeedsBound = (
    cropId: Parameters<typeof this.farmManager.recoverSeedsForCrop>[0],
    count: number,
    rx: number,
    ry: number,
    rz: number
  ): void => {
    this.farmManager.recoverSeedsForCrop(cropId, count, rx, ry, rz, this.itemStore);
  };

  constructor(seed = 1337) {
    this.initWorld(seed, 'm0_diorama');
  }

  getSpeed(): SimSpeed {
    return this.paused ? 0 : this.speed;
  }

  getTick(): number {
    return this.tickCount;
  }

  getActiveZ(): number {
    return this.activeZ;
  }

  getSurfaceZ(): number {
    return this.surfaceZ;
  }

  initWorld(seed: number, scenario: 'm0_diorama' | 'fortress'): WorkerOutMessage[] {
    this.seed = seed | 0;
    this.rng = new Mulberry32(this.seed);
    this.socialRng = new Mulberry32((this.seed ^ 0x51a7c0de) >>> 0);
    this.tickCount = 0;
    this.speed = 1;
    this.paused = false;
    this.lastSpeedSeq = 0;
    this.pauseReason = null;
    this.foodCount = 42;
    this.drinkCount = 60;
    this.designatedDigCount = 0;
    this.inspectedEntityId = null;
    this.inspectedTile = null;
    this.selectedStockpileId = null;
    this.dirtyFullSlices.clear();
    this.dirtyCells.clear();
    this.sentSlices.clear();
    this.prioritizedTiles.clear();
    this.settlerPaths.clear();
    this.itemStore.clear();
    this.stockpileManager.clear();
    this.jobManager.clear();
    this.laborManager.clear();
    this.workshopManager.clear();
    this.roomManager.clear();
    this.farmManager.clear();
    this.needsMoodManager.clear();
    this.combatManager.clear();
    this.wildlifeManager.clear();
    this.militaryManager.clear();
    this.tradeManager.clear();
    this.socialManager.clear();
    this.visitorManager.clear();
    this.politicsManager.clear();
    this.breachedCavernLayers.clear();
    this.laborDirty = true;

    this.grid.clear();
    if (scenario === 'fortress') {
      this.surfaceZ = FORTRESS_SURFACE_Z;
      this.minZ = 0;
      this.maxZ = MAP_DEPTH - 1;
      this.activeZ = FORTRESS_SURFACE_Z;
      const roster = generateM1Fortress(this.grid, this.rng);
      this.regionGraph.rebuildAll(this.grid);
      this.spawnInitialSettlers(roster);
      this.alerts = [
        {
          id: 'welcome-m1',
          tick: 0,
          severity: 'info',
          text: 'Craghold Expedition arrived (96×96×72)',
          x: 48,
          y: 48,
          z: FORTRESS_SURFACE_Z,
        },
      ];
    } else {
      this.surfaceZ = 3;
      this.minZ = 0;
      this.maxZ = 4;
      this.activeZ = 3;
      this.buildM0Diorama();
      this.regionGraph.rebuildAll(this.grid);
      this.spawnInitialSettlers(SETTLER_ROSTER);
      this.alerts = [
        {
          id: 'welcome-m0',
          tick: 0,
          severity: 'info',
          text: 'Craghold Outpost established (M0 Diorama)',
          x: 48,
          y: 48,
          z: 3,
        },
      ];
    }

    // Emit initial visible slices [activeZ - 1, activeZ] and track sentSlices
    this.markSliceNeeded(this.activeZ);
    if (this.activeZ - 1 >= this.minZ) {
      this.markSliceNeeded(this.activeZ - 1);
    }

    const ready: WorkerOutMessage = {
      type: 'READY',
      protocolVersion: PROTOCOL_VERSION,
      mapWidth: MAP_WIDTH,
      mapHeight: MAP_HEIGHT,
      mapDepth: MAP_DEPTH,
      defaultZ: this.activeZ,
    };

    const delta = this.flushFrameDelta(true);
    return [ready, delta];
  }

  private markSliceNeeded(z: number): void {
    if (z < this.minZ || z > this.maxZ) return;
    if (!this.sentSlices.has(z)) {
      this.dirtyFullSlices.add(z);
      this.sentSlices.add(z);
    }
  }

  private buildM0Diorama(): void {
    const g = this.grid;

    // Z = 0: Bedrock + Deep Granite Gem/Gold Pocket
    for (let y = 0; y < MAP_HEIGHT; y++) {
      for (let x = 0; x < MAP_WIDTH; x++) {
        const idx = g.index(x, y, 0);
        g.shape[idx] = TileShape.WALL;
        g.materialId[idx] = MaterialId.BEDROCK;
        g.flags[idx] = TileFlag.REVEALED;
      }
    }
    for (let y = 44; y <= 52; y++) {
      for (let x = 44; x <= 52; x++) {
        const idx = g.index(x, y, 0);
        const isEdge = x === 44 || x === 52 || y === 44 || y === 52;
        if (isEdge) {
          g.shape[idx] = TileShape.WALL;
          g.materialId[idx] =
            (x + y) % 3 === 0 ? MaterialId.SKYGEM_CLUSTER : MaterialId.SUNFLAKE_ORE;
        } else {
          g.shape[idx] = TileShape.FLOOR;
          g.materialId[idx] = MaterialId.SPECKLE_GRANITE;
        }
        g.flags[idx] = TileFlag.REVEALED;
      }
    }
    // Stair up at (48, 48, 0)
    {
      const idx = g.index(48, 48, 0);
      g.shape[idx] = TileShape.STAIR_UP;
      g.materialId[idx] = MaterialId.SPECKLE_GRANITE;
    }

    // Z = 1: Deep Granite Hall + Stonecutter's Yard + Ore/Gems
    for (let y = 0; y < MAP_HEIGHT; y++) {
      for (let x = 0; x < MAP_WIDTH; x++) {
        const idx = g.index(x, y, 1);
        g.shape[idx] = TileShape.WALL;
        const r = this.rng.next();
        if (r < 0.04) {
          g.materialId[idx] = MaterialId.RUSTSPIRE_ORE;
        } else if (r < 0.06) {
          g.materialId[idx] = MaterialId.SKYGEM_CLUSTER;
        } else {
          g.materialId[idx] = MaterialId.SPECKLE_GRANITE;
        }
        g.flags[idx] = TileFlag.REVEALED;
      }
    }
    // Carve Stone Hall (40..56, 42..54)
    for (let y = 42; y <= 54; y++) {
      for (let x = 40; x <= 56; x++) {
        const idx = g.index(x, y, 1);
        g.shape[idx] = TileShape.FLOOR;
        g.materialId[idx] = MaterialId.SPECKLE_GRANITE;
        g.flags[idx] = TileFlag.REVEALED;
      }
    }
    // 3x3 Stonecutter's Yard at (42..44, 45..47, 1)
    for (let dy = 0; dy < 3; dy++) {
      for (let dx = 0; dx < 3; dx++) {
        const idx = g.index(42 + dx, 45 + dy, 1);
        g.overlay[idx] = SpriteId.WORKSHOP_STONECUTTER_0 + dy * 3 + dx;
      }
    }
    // Bunks, Table, Stone Stockpile on Z=1
    g.overlay[g.index(52, 44, 1)] = SpriteId.FURNITURE_BUNK;
    g.overlay[g.index(53, 44, 1)] = SpriteId.FURNITURE_BUNK;
    g.overlay[g.index(54, 44, 1)] = SpriteId.FURNITURE_BUNK;
    g.overlay[g.index(52, 48, 1)] = SpriteId.FURNITURE_TABLE;
    g.overlay[g.index(53, 48, 1)] = SpriteId.FURNITURE_TABLE;
    for (let y = 50; y <= 52; y++) {
      for (let x = 42; x <= 45; x++) {
        g.overlay[g.index(x, y, 1)] = SpriteId.STOCKPILE_STONE;
      }
    }
    // Stair up/down at (48, 48, 1)
    {
      const idx = g.index(48, 48, 1);
      g.shape[idx] = TileShape.STAIR_UP_DOWN;
      g.materialId[idx] = MaterialId.SPECKLE_GRANITE;
    }

    // Z = 2: Upper Sedimentary Strata + Entry Vault
    for (let y = 0; y < MAP_HEIGHT; y++) {
      for (let x = 0; x < MAP_WIDTH; x++) {
        const idx = g.index(x, y, 2);
        g.shape[idx] = TileShape.WALL;
        g.materialId[idx] =
          this.rng.next() < 0.05 ? MaterialId.VERDIGRIS_ORE : MaterialId.SILT_SHALE;
        g.flags[idx] = TileFlag.REVEALED;
      }
    }
    // Carve entry vault (44..52, 45..52)
    for (let y = 45; y <= 52; y++) {
      for (let x = 44; x <= 52; x++) {
        const idx = g.index(x, y, 2);
        g.shape[idx] = TileShape.FLOOR;
        g.materialId[idx] = MaterialId.SILT_SHALE;
        g.flags[idx] = TileFlag.REVEALED;
      }
    }
    g.overlay[g.index(46, 46, 2)] = SpriteId.FURNITURE_CASK;
    g.overlay[g.index(47, 46, 2)] = SpriteId.FURNITURE_CASK;
    g.overlay[g.index(50, 46, 2)] = SpriteId.FURNITURE_CRATE;
    for (let y = 49; y <= 51; y++) {
      for (let x = 49; x <= 51; x++) {
        g.overlay[g.index(x, y, 2)] = SpriteId.STOCKPILE_FOOD;
      }
    }
    {
      const idx = g.index(48, 48, 2);
      g.shape[idx] = TileShape.STAIR_UP_DOWN;
      g.materialId[idx] = MaterialId.SILT_SHALE;
    }

    // Z = 3: Surface Meadow, River, Hills, Outpost, Trees, Shrubs
    for (let y = 0; y < MAP_HEIGHT; y++) {
      for (let x = 0; x < MAP_WIDTH; x++) {
        const idx = g.index(x, y, 3);
        const riverCenter = 61 + Math.round(Math.sin(y * 0.14) * 2.5);
        const distRiver = Math.abs(x - riverCenter);

        if (x >= 26 && x <= 37 && y >= 34 && y <= 60) {
          // Western hill ridge
          if (x === 37 || y === 34 || y === 60) {
            g.shape[idx] = TileShape.RAMP;
            g.materialId[idx] = MaterialId.SILT_SHALE;
          } else {
            g.shape[idx] = TileShape.WALL;
            g.materialId[idx] =
              (x + y) % 7 === 0 ? MaterialId.VERDIGRIS_ORE : MaterialId.SILT_SHALE;
          }
          g.flags[idx] = TileFlag.OUTSIDE | TileFlag.LIGHT_ABOVE_GROUND | TileFlag.REVEALED;
        } else if (distRiver <= 1) {
          const isFord = y >= 46 && y <= 50;
          g.shape[idx] = isFord ? TileShape.RIVER_FORD : TileShape.RIVER_DEEP;
          g.materialId[idx] = isFord ? MaterialId.RIVER_FORD : MaterialId.RIVER_DEEP;
          g.flags[idx] = TileFlag.OUTSIDE | TileFlag.LIGHT_ABOVE_GROUND | TileFlag.REVEALED;
        } else if (distRiver === 2) {
          g.shape[idx] = TileShape.FLOOR;
          g.materialId[idx] = MaterialId.RIVER_SILT;
          g.flags[idx] = TileFlag.OUTSIDE | TileFlag.LIGHT_ABOVE_GROUND | TileFlag.REVEALED;
        } else {
          g.shape[idx] = TileShape.FLOOR;
          g.materialId[idx] =
            this.rng.next() < 0.12 ? MaterialId.TOPSOIL_LOAM : MaterialId.GRASS_TURF;
          g.flags[idx] = TileFlag.OUTSIDE | TileFlag.LIGHT_ABOVE_GROUND | TileFlag.REVEALED;
        }
      }
    }

    // Z = 4: Open Sky + Tree Canopies + Hilltop Plateau
    for (let y = 0; y < MAP_HEIGHT; y++) {
      for (let x = 0; x < MAP_WIDTH; x++) {
        const idx = g.index(x, y, 4);
        if (x >= 27 && x <= 36 && y >= 35 && y <= 59) {
          g.shape[idx] = TileShape.FLOOR;
          g.materialId[idx] = MaterialId.GRASS_TURF;
        } else {
          g.shape[idx] = TileShape.OPEN_SPACE;
          g.materialId[idx] = MaterialId.AIR;
        }
        g.flags[idx] = TileFlag.OUTSIDE | TileFlag.LIGHT_ABOVE_GROUND | TileFlag.REVEALED;
      }
    }

    // Place Outpost on Z = 3: Woodwright's Bench (50..52, 43..45)
    for (let dy = 0; dy < 3; dy++) {
      for (let dx = 0; dx < 3; dx++) {
        const idx = g.index(50 + dx, 43 + dy, 3);
        g.shape[idx] = TileShape.CONSTRUCTED_FLOOR;
        g.materialId[idx] = MaterialId.TIMBER_PLANK;
        g.overlay[idx] = SpriteId.WORKSHOP_WOODWRIGHT_0 + dy * 3 + dx;
        g.flags[idx] |= TileFlag.CONSTRUCTED;
      }
    }
    // Wood Stockpile (50..52, 48..50)
    for (let y = 48; y <= 50; y++) {
      for (let x = 50; x <= 52; x++) {
        const idx = g.index(x, y, 3);
        g.overlay[idx] = SpriteId.STOCKPILE_WOOD;
      }
    }
    // Stair down into fort at (48, 48, 3) + constructed doorway/floor apron
    {
      const idx = g.index(48, 48, 3);
      g.shape[idx] = TileShape.STAIR_DOWN;
      g.materialId[idx] = MaterialId.DRESSED_STONE;
      g.flags[idx] |= TileFlag.CONSTRUCTED;
    }
    {
      const idx = g.index(47, 48, 3);
      g.shape[idx] = TileShape.CONSTRUCTED_FLOOR;
      g.materialId[idx] = MaterialId.TIMBER_PLANK;
      g.overlay[idx] = SpriteId.DOOR_WOOD;
      g.flags[idx] |= TileFlag.CONSTRUCTED;
    }

    // Scatter Trees (avoiding outpost & river) & Shrubs on Z = 3
    for (let i = 0; i < 42; i++) {
      const tx = this.rng.nextInt(14, 82);
      const ty = this.rng.nextInt(14, 82);
      if (tx >= 25 && tx <= 58 && ty >= 33 && ty <= 61) continue;
      const idx = g.index(tx, ty, 3);
      if (g.shape[idx] !== TileShape.FLOOR || g.materialId[idx] !== MaterialId.GRASS_TURF) {
        continue;
      }
      const isPine = this.rng.next() < 0.4;
      g.shape[idx] = TileShape.TREE_TRUNK;
      g.materialId[idx] = isPine ? MaterialId.HIGHLAND_PINE : MaterialId.IRONBARK_OAK;
      for (let cy = -1; cy <= 1; cy++) {
        for (let cx = -1; cx <= 1; cx++) {
          const nx = tx + cx;
          const ny = ty + cy;
          if (!g.inBounds(nx, ny, 4)) continue;
          const cIdx = g.index(nx, ny, 4);
          if (g.shape[cIdx] === TileShape.OPEN_SPACE) {
            g.shape[cIdx] = TileShape.TREE_CANOPY;
            g.materialId[cIdx] = isPine ? MaterialId.HIGHLAND_PINE : MaterialId.IRONBARK_OAK;
          }
        }
      }
    }

    for (let i = 0; i < 28; i++) {
      const sx = this.rng.nextInt(16, 80);
      const sy = this.rng.nextInt(16, 80);
      if (sx >= 40 && sx <= 56 && sy >= 40 && sy <= 56) continue;
      const idx = g.index(sx, sy, 3);
      if (
        g.shape[idx] === TileShape.FLOOR &&
        g.materialId[idx] === MaterialId.GRASS_TURF &&
        g.overlay[idx] === 0
      ) {
        g.overlay[idx] = SpriteId.SHRUB_BERRY;
        g.materialId[idx] = MaterialId.CRIMSONBERRY_SHRUB;
      }
    }
  }

  private defaultSkillsForRole(role: string): Partial<Record<SkillIdValue, number>> {
    const r = role.toLowerCase();
    if (r.includes('miner')) return { [SkillId.MINING]: 3, [SkillId.STONECUTTING]: 1 };
    if (r.includes('wood')) return { [SkillId.WOODCUTTING]: 3, [SkillId.CARPENTRY]: 2 };
    if (r.includes('stone')) return { [SkillId.MASONRY]: 3, [SkillId.STONECUTTING]: 2 };
    if (r.includes('grow') || r.includes('farm')) return { [SkillId.FARMING]: 3, [SkillId.HERBALISM]: 2 };
    if (r.includes('brew')) return { [SkillId.BREWING]: 3, [SkillId.COOKING]: 1 };
    if (r.includes('smith')) return { [SkillId.SMITHING]: 3, [SkillId.MINING]: 1 };
    return { [SkillId.CRAFTING]: 2 };
  }

  private spawnInitialSettlers(
    roster: readonly FortressSettlerSpawn[],
    skillOverrides?: Array<Partial<Record<SkillIdValue, number>>>
  ): void {
    this.laborManager.clear();
    this.settlerPaths.clear();
    this.entities = roster.map((entry, idx) => {
      const id = idx + 1;
      const skills = skillOverrides?.[idx] ?? this.defaultSkillsForRole(entry.role);
      this.laborManager.registerSettler(id, entry.name, entry.role, skills, idx % 3);
      const traits = this.socialManager.assignTraits(id, this.seed);
      this.needsMoodManager.setTraits(id, traits);
      return {
        id,
        name: entry.name,
        role: entry.role,
        sprite: entry.sprite,
        x: entry.x,
        y: entry.y,
        z: entry.z,
        xFp: entry.x * 256,
        yFp: entry.y * 256,
        facing: 0,
        hpPct: 100,
        thirst: 120 + idx * 45,
        hunger: 180 + idx * 35,
        rest: 100 + idx * 30,
        task: 'Surveying outpost',
        badge: 0,
        targetX: entry.x,
        targetY: entry.y,
        targetZ: entry.z,
        workProgress: 0,
        pauseTicks: idx * 3,
        skills: skills as Record<number, number>,
      };
    });
    this.laborManager.recompute(
      {
        [LaborId.MINING]: 2,
        [LaborId.WOODCUTTING]: 1,
        [LaborId.HERBALISM]: 1,
        [LaborId.HAUL_HEAVY]: 1,
        [LaborId.HAUL_GOODS]: 1,
      },
      0
    );
    this.laborDirty = false;
    this.metaDirty = true;
    this.ensureInitialExpeditionLeader();
  }

  private ensureInitialExpeditionLeader(): void {
    const leader = this.politicsManager.getOfficeHolder('expedition_leader');
    const mayor = this.politicsManager.getOfficeHolder('mayor');
    if (
      (leader?.unitId === null || leader?.unitId === undefined) &&
      (mayor?.unitId === null || mayor?.unitId === undefined)
    ) {
      const firstLiving = this.entities.find((e) => e.hpPct > 0);
      if (firstLiving) {
        this.politicsManager.assignOffice(
          'expedition_leader',
          firstLiving.id,
          this.buildPoliticsSettlers(),
          this.visitorManager,
          this.tickCount
        );
      }
    }
  }

  private getNextSocietyUnitId(): number {
    let maxId = 0;
    for (const e of this.entities) {
      if (e.id > maxId) maxId = e.id;
    }
    for (const v of this.visitorManager.getVisitors()) {
      if (v.unitId > maxId) maxId = v.unitId;
    }
    return maxId + 1;
  }

  private buildPoliticsSettlers(): PoliticsSettlerView[] {
    const list: PoliticsSettlerView[] = this.entities.map((e) => ({
      id: e.id,
      name: e.name,
      x: e.x,
      y: e.y,
      z: e.z,
      hpPct: e.hpPct,
      task: e.task,
      isResident: false,
    }));
    for (const res of this.visitorManager.getResidents()) {
      if (!list.some((s) => s.id === res.unitId)) {
        const rec = this.visitorManager.getVisitor(res.unitId);
        list.push({
          id: res.unitId,
          name: res.name,
          x: rec?.x ?? 48,
          y: rec?.y ?? 48,
          z: rec?.z ?? this.surfaceZ,
          hpPct: 100,
          task: rec?.activity ?? 'Resident',
          isResident: true,
        });
      }
    }
    return list;
  }

  handleCommand(cmd: SimCommand): WorkerOutMessage[] {
    switch (cmd.type) {
      case 'INIT_WORLD':
        return this.initWorld(cmd.seed, cmd.scenario);

      case 'GENERATE_WORLD': {
        const world = generateWorld(cmd.seed, cmd.size);
        const chronicle = generateHistory(
          cmd.seed,
          world.cells,
          world.width,
          world.height,
          cmd.historyYears
        );
        const gridBuffer = packWorldGridBuffer(world.cells);
        this.currentWorld = {
          seed: world.seed,
          size: world.size,
          width: world.width,
          height: world.height,
          cells: world.cells,
          chronicle,
        };
        this.worldName = chronicle.worldName;
        return [
          {
            type: 'WORLD_GENERATED',
            width: world.width,
            height: world.height,
            gridBuffer,
            chronicle,
          },
        ];
      }

      case 'SELECT_EMBARK': {
        if (!this.currentWorld) {
          const fallbackWorld = generateWorld(this.seed, 'small');
          const fallbackChronicle = generateHistory(
            this.seed,
            fallbackWorld.cells,
            fallbackWorld.width,
            fallbackWorld.height,
            50
          );
          this.currentWorld = {
            seed: fallbackWorld.seed,
            size: fallbackWorld.size,
            width: fallbackWorld.width,
            height: fallbackWorld.height,
            cells: fallbackWorld.cells,
            chronicle: fallbackChronicle,
          };
          this.worldName = fallbackChronicle.worldName;
        }

        const preview = evaluateEmbarkSite(
          this.currentWorld.cells,
          this.currentWorld.width,
          this.currentWorld.height,
          cmd.wx,
          cmd.wy,
          cmd.cursorSize
        );
        if (!preview.valid) {
          return [
            {
              type: 'EMBARK_REJECTED',
              reasonCode: preview.rejectReason ?? 'NO_VALID_LAND',
              message:
                preview.rejectMessage ?? 'No valid valley or flat land for camp',
            },
          ];
        }

        const crew = cmd.crew ?? createQuickStartCrew(cmd.settlementName);
        const crewCheck = validateEmbarkCrew(crew);
        if (!crewCheck.valid) {
          return [
            {
              type: 'ERROR',
              message: crewCheck.errors[0] ?? 'Invalid embark crew configuration',
            },
          ];
        }

        const { selected } = getSelectedWorldCells(
          this.currentWorld.cells,
          this.currentWorld.width,
          this.currentWorld.height,
          cmd.wx,
          cmd.wy,
          cmd.cursorSize
        );
        const embarkSeed = splitMix32(
          (this.currentWorld.seed ^
            ((preview.wx + 1) * 73856093) ^
            ((preview.wy + 1) * 19349663)) |
            0
        );

        this.seed = embarkSeed;
        this.rng = new Mulberry32(this.seed);
        this.socialRng = new Mulberry32((this.seed ^ 0x51a7c0de) >>> 0);
        this.tickCount = 0;
        this.speed = 1;
        this.paused = false;
        this.lastSpeedSeq = 0;
        this.pauseReason = null;
        this.designatedDigCount = 0;
        this.inspectedEntityId = null;
        this.inspectedTile = null;
        this.selectedStockpileId = null;
        this.dirtyFullSlices.clear();
        this.dirtyCells.clear();
        this.sentSlices.clear();
        this.prioritizedTiles.clear();
        this.settlerPaths.clear();
        this.itemStore.clear();
        this.stockpileManager.clear();
        this.jobManager.clear();
        this.laborManager.clear();
        this.workshopManager.clear();
        this.roomManager.clear();
        this.farmManager.clear();
        this.needsMoodManager.clear();
        this.combatManager.clear();
        this.wildlifeManager.clear();
        this.militaryManager.clear();
        this.tradeManager.clear();
        this.socialManager.clear();
        this.visitorManager.clear();
        this.politicsManager.clear();
        this.breachedCavernLayers.clear();
        this.laborDirty = true;

        const local = generateLocalMap(this.grid, embarkSeed, preview, selected);
        const biomeIds: BiomeIdValue[] = [];
        for (const [bId, bName] of Object.entries(BIOME_NAMES)) {
          if (preview.biomes.includes(bName)) {
            biomeIds.push(Number(bId) as BiomeIdValue);
          }
        }
        this.wildlifeManager.setLocalBiomes(
          biomeIds.length > 0 ? biomeIds : [BiomeId.FOREST, BiomeId.GRASSLAND]
        );
        this.regionGraph.rebuildAll(this.grid);
        this.wildlifeManager.spawnCavernEcology(
          this.grid,
          local.cavernAnchors,
          this.rng
        );
        this.surfaceZ = local.surfaceZ;
        this.minZ = 0;
        this.maxZ = MAP_DEPTH - 1;
        this.activeZ = local.surfaceZ;

        this.settlementName =
          cmd.settlementName.trim() || crew.clanName.trim() || 'Craghold Expedition';
        this.supplies = crew.supplies.map((item) => ({ ...item }));
        this.foodCount =
          this.supplies.find((i) => i.id === 'provisions')?.quantity ?? 30;
        this.drinkCount =
          this.supplies.find((i) => i.id === 'brewed_drink')?.quantity ?? 60;

        this.itemStore.spawnStarterSupplies(
          this.supplies,
          local.clearingCenter.x,
          local.clearingCenter.y,
          local.clearingCenter.z
        );

        const offsets: ReadonlyArray<[number, number]> = [
          [-2, -1],
          [2, -1],
          [-2, 1],
          [2, 1],
          [0, -2],
          [0, 2],
          [-1, 0],
        ];
        const roster: FortressSettlerSpawn[] = crew.settlers.map((s, idx) => {
          const [ox, oy] = offsets[idx % offsets.length];
          const { role, sprite } = resolveSettlerPrimaryRoleAndSprite(s);
          return {
            name: s.name || `Delver ${idx + 1}`,
            role,
            sprite,
            x: local.clearingCenter.x + ox,
            y: local.clearingCenter.y + oy,
            z: local.clearingCenter.z,
          };
        });
        const skillOverrides = crew.settlers.map((s) => s.skills);
        this.spawnInitialSettlers(roster, skillOverrides);

        this.alerts = [
          {
            id: 'welcome-m2',
            tick: 0,
            severity: 'info',
            text: `${this.settlementName} embarked in ${preview.biomes.join(' / ')}`,
            x: local.clearingCenter.x,
            y: local.clearingCenter.y,
            z: local.clearingCenter.z,
          },
        ];

        this.markSliceNeeded(this.activeZ);
        if (this.activeZ - 1 >= this.minZ) {
          this.markSliceNeeded(this.activeZ - 1);
        }

        const ready: WorkerOutMessage = {
          type: 'READY',
          protocolVersion: PROTOCOL_VERSION,
          mapWidth: MAP_WIDTH,
          mapHeight: MAP_HEIGHT,
          mapDepth: MAP_DEPTH,
          defaultZ: this.activeZ,
        };
        const delta = this.flushFrameDelta(true);
        return [ready, delta];
      }

      case 'SET_SPEED': {
        if (cmd.seq !== undefined) {
          this.lastSpeedSeq = cmd.seq;
        }
        if (cmd.speed === 0) {
          this.paused = true;
          this.pauseReason = 'Player Paused';
        } else {
          this.paused = false;
          this.pauseReason = null;
          this.speed = cmd.speed;
        }
        return [this.flushFrameDelta(true)];
      }

      case 'STEP_TICKS': {
        const count = Math.max(1, Math.min(500, Math.floor(cmd.count)));
        for (let i = 0; i < count; i++) {
          this.stepSingleTick();
        }
        return [this.flushFrameDelta(true)];
      }

      case 'SET_VIEW_Z': {
        const nextZ = Math.max(this.minZ, Math.min(this.maxZ, Math.floor(cmd.z)));
        if (nextZ !== this.activeZ) {
          this.activeZ = nextZ;
          this.markSliceNeeded(this.activeZ);
          if (this.activeZ - 1 >= this.minZ) {
            this.markSliceNeeded(this.activeZ - 1);
          }
        }
        return [this.flushFrameDelta(true)];
      }

      case 'ISSUE_DESIGNATION': {
        this.applyDesignation(
          cmd.tool,
          cmd.rect,
          cmd.z,
          cmd.subTool,
          cmd.priority ?? 4
        );
        return [this.flushFrameDelta(true)];
      }

      case 'PLACE_BUILDING': {
        const markDirty = (x: number, y: number, z: number) =>
          this.markTileDirty(x, y, z);
        const tx = Math.max(0, Math.min(MAP_WIDTH - 1, Math.floor(cmd.x)));
        const ty = Math.max(0, Math.min(MAP_HEIGHT - 1, Math.floor(cmd.y)));
        const tz = Math.max(this.minZ, Math.min(this.maxZ, Math.floor(cmd.z)));

        if (cmd.category === 'workshop' || (!cmd.category && isWorkshopKind(cmd.kind))) {
          if (isWorkshopKind(cmd.kind)) {
            const ws = this.workshopManager.placeWorkshop(
              this.grid,
              this.itemStore,
              cmd.kind,
              tx,
              ty,
              tz,
              markDirty,
              this.alerts,
              this.tickCount
            );
            if (ws) {
              this.laborDirty = true;
            }
          }
        } else if (cmd.category === 'furniture' || (!cmd.category && isFurnitureKind(cmd.kind))) {
          if (isFurnitureKind(cmd.kind)) {
            const furn = this.roomManager.placeFurnitureBlueprint(
              this.grid,
              cmd.kind,
              tx,
              ty,
              tz,
              markDirty
            );
            if (furn) {
              this.laborDirty = true;
            }
          }
        } else if (cmd.category === 'wall' || cmd.category === 'floor' || cmd.category === 'door') {
          const idx = this.grid.index(tx, ty, tz);
          if (cmd.category === 'wall') {
            this.grid.shape[idx] = TileShape.WALL;
            this.grid.materialId[idx] = MaterialId.DRESSED_STONE;
            this.grid.flags[idx] |= TileFlag.CONSTRUCTED;
            this.regionGraph.onTileClosed(this.grid, tx, ty, tz);
          } else if (cmd.category === 'floor') {
            this.grid.shape[idx] = TileShape.CONSTRUCTED_FLOOR;
            this.grid.materialId[idx] = MaterialId.DRESSED_STONE;
            this.grid.flags[idx] |= TileFlag.CONSTRUCTED;
            this.regionGraph.onTileOpened(this.grid, tx, ty, tz);
          } else {
            this.grid.shape[idx] = TileShape.CONSTRUCTED_FLOOR;
            this.grid.materialId[idx] = MaterialId.TIMBER_PLANK;
            this.grid.overlay[idx] = SpriteId.DOOR_WOOD;
            this.grid.flags[idx] |= TileFlag.CONSTRUCTED;
            this.regionGraph.onTileOpened(this.grid, tx, ty, tz);
          }
          this.roomManager.recomputeAllZones(this.grid, tz);
          markDirty(tx, ty, tz);
        } else if (cmd.category === 'trade_post' || cmd.kind === 'trade_post') {
          this.tradeManager.placeTradePost(
            this.grid,
            this.itemStore,
            tx,
            ty,
            tz,
            markDirty,
            this.alerts,
            this.tickCount
          );
        } else if (cmd.category === 'trap' || isTrapKind(cmd.kind)) {
          if (isTrapKind(cmd.kind)) {
            this.militaryManager.placeTrap(
              this.grid,
              this.itemStore,
              cmd.kind,
              tx,
              ty,
              tz,
              markDirty,
              this.alerts,
              this.tickCount
            );
          }
        }
        return [this.flushFrameDelta(true)];
      }

      case 'QUEUE_WORKSHOP_ORDER': {
        this.workshopManager.handleOrderCommand(cmd.workshopId, cmd.recipeId, {
          action: cmd.action,
          orderId: cmd.orderId,
          repeat: cmd.repeat,
          suspend: cmd.suspend,
        });
        this.workshopManager.refreshOrderAvailability(this.itemStore);
        this.laborDirty = true;
        return [this.flushFrameDelta(true)];
      }

      case 'SET_STANDING_ORDER': {
        this.workshopManager.setStandingOrder(cmd.ruleId, {
          enabled: cmd.enabled,
          targetStock: cmd.targetStock,
          threshold: cmd.threshold,
        });
        this.workshopManager.evaluateStandingOrders(this.itemStore);
        this.laborDirty = true;
        return [this.flushFrameDelta(true)];
      }

      case 'SET_KITCHEN_PERMISSION': {
        this.workshopManager.setKitchenPermission(cmd.cropId, {
          brewEnabled: cmd.brewEnabled,
          cookEnabled: cmd.cookEnabled,
        });
        return [this.flushFrameDelta(true)];
      }

      case 'CREATE_ZONE': {
        const markDirty = (x: number, y: number, z: number) =>
          this.markTileDirty(x, y, z);
        const tz = Math.max(this.minZ, Math.min(this.maxZ, Math.floor(cmd.z)));
        if (cmd.kind === 'farm_plot') {
          this.farmManager.createPlot(
            this.grid,
            cmd.rect,
            tz,
            markDirty,
            this.alerts,
            this.tickCount
          );
          this.laborDirty = true;
        } else {
          this.roomManager.createZone(this.grid, cmd.kind, cmd.rect, tz, markDirty);
        }
        return [this.flushFrameDelta(true)];
      }

      case 'DELETE_ZONE': {
        const markDirty = (x: number, y: number, z: number) =>
          this.markTileDirty(x, y, z);
        if (!this.roomManager.deleteZone(this.grid, cmd.zoneId, markDirty)) {
          this.farmManager.deletePlot(this.grid, cmd.zoneId, markDirty);
        }
        return [this.flushFrameDelta(true)];
      }

      case 'ASSIGN_ROOM_OWNER': {
        const owner =
          cmd.unitId !== null
            ? this.entities.find((e) => e.id === cmd.unitId)?.name ??
              this.visitorManager.getVisitor(cmd.unitId)?.name ??
              this.laborManager.getRecord(cmd.unitId)?.name
            : undefined;
        this.roomManager.assignOwner(cmd.zoneId, cmd.unitId, owner);
        return [this.flushFrameDelta(true)];
      }

      case 'SET_FARM_CROP': {
        this.farmManager.setFarmCrop(cmd.plotId, cmd.season, cmd.cropId);
        return [this.flushFrameDelta(true)];
      }

      case 'DECONSTRUCT_BUILDING': {
        const markDirty = (x: number, y: number, z: number) =>
          this.markTileDirty(x, y, z);
        const tx = Math.max(0, Math.min(MAP_WIDTH - 1, Math.floor(cmd.x)));
        const ty = Math.max(0, Math.min(MAP_HEIGHT - 1, Math.floor(cmd.y)));
        const tz = Math.max(this.minZ, Math.min(this.maxZ, Math.floor(cmd.z)));
        const removedWs = this.workshopManager.deconstructWorkshop(
          this.grid,
          tx,
          ty,
          tz,
          cmd.workshopId,
          markDirty
        );
        if (!removedWs) {
          this.roomManager.deconstructFurnitureAt(
            this.grid,
            this.itemStore,
            tx,
            ty,
            tz,
            markDirty
          );
        }
        this.regionGraph.onTileOpened(this.grid, tx, ty, tz);
        return [this.flushFrameDelta(true)];
      }

      case 'DISMISS_AUTOPAUSE': {
        this.needsMoodManager.setAutoPauseModal(null);
        if (cmd.resumeSpeed !== undefined && cmd.resumeSpeed > 0) {
          this.paused = false;
          this.pauseReason = null;
          this.speed = cmd.resumeSpeed;
        }
        return [this.flushFrameDelta(true)];
      }

      case 'SET_STOCKPILE_FILTER': {
        const markDirty = (x: number, y: number, z: number) =>
          this.markTileDirty(x, y, z);
        this.stockpileManager.updateFilter(cmd.zoneId, cmd, markDirty);
        const zone = this.stockpileManager.getZone(cmd.zoneId);
        if (zone) {
          const ov = overlayIdForStockpileMask(zone.categoriesMask);
          for (const tIdx of zone.tiles) {
            this.grid.overlay[tIdx] = ov;
          }
          this.selectedStockpileId = zone.id;
        }
        return [this.flushFrameDelta(true)];
      }

      case 'DELETE_STOCKPILE': {
        const zone = this.stockpileManager.getZone(cmd.zoneId);
        if (zone) {
          for (const tIdx of zone.tiles) {
            this.grid.overlay[tIdx] = 0;
          }
        }
        this.stockpileManager.deleteZone(cmd.zoneId, (x, y, z) =>
          this.markTileDirty(x, y, z)
        );
        if (this.selectedStockpileId === cmd.zoneId) {
          this.selectedStockpileId = null;
        }
        return [this.flushFrameDelta(true)];
      }

      case 'SET_LABOR_LOCK': {
        this.laborManager.setLock(cmd.unitId, cmd.laborId, cmd.lock);
        if (cmd.lock === 'auto') {
          this.recomputeAutoLabor();
        }
        return [this.flushFrameDelta(true)];
      }

      case 'SET_AUTO_LABOR': {
        this.laborManager.setAutoLaborEnabled(cmd.enabled);
        if (cmd.enabled) {
          this.recomputeAutoLabor();
        }
        return [this.flushFrameDelta(true)];
      }

      case 'APPLY_LABOR_PRESET': {
        this.laborManager.applyPreset(cmd.unitId, cmd.preset);
        this.recomputeAutoLabor();
        return [this.flushFrameDelta(true)];
      }

      case 'MILITARY_COMMAND': {
        this.militaryManager.handleCommand(
          cmd.action,
          cmd.squadId,
          cmd.payload,
          this.laborManager,
          this.alerts,
          this.tickCount
        );
        return [this.flushFrameDelta(true)];
      }

      case 'TRADE_ACTION': {
        const preTradeSummary = this.tradeManager.toSummary(
          this.grid,
          this.itemStore,
          false
        ).activeCaravan;
        const caravanFaction = preTradeSummary?.factionId;
        const stagedBefore: Array<{ id: number; kind: number }> = [];
        if ((cmd.action === 'propose' || cmd.action === 'gift') && preTradeSummary) {
          for (const id of preTradeSummary.stagedOfferIds) {
            const it = this.itemStore.getItem(id);
            if (it) stagedBefore.push({ id: it.id, kind: it.kind });
          }
        }
        const dipMod = this.politicsManager.getDiplomacyModifier(caravanFaction);
        this.tradeManager.handleAction(
          cmd.action,
          cmd.offerItemIds,
          cmd.requestItemIds,
          this.itemStore,
          this.alerts,
          this.tickCount,
          (deltaMk) => this.workshopManager.addCreatedWealthMk(deltaMk),
          dipMod
        );
        if (stagedBefore.length > 0) {
          let exportedWeapon = false;
          for (const st of stagedBefore) {
            if (!this.itemStore.getItem(st.id) && st.kind === ItemKind.WEAPON) {
              exportedWeapon = true;
              break;
            }
          }
          if (exportedWeapon) {
            this.politicsManager.recordExport(
              'weapon',
              this.tickCount,
              this.alerts,
              undefined,
              (modal, reason) => {
                this.needsMoodManager.setAutoPauseModal(modal);
                this.paused = true;
                this.pauseReason = reason;
              }
            );
          }
        }
        return [this.flushFrameDelta(true)];
      }

      case 'RESOLVE_PETITION': {
        const ok = this.politicsManager.resolvePetition(cmd.petitionId, cmd.decision, {
          visitorManager: this.visitorManager,
          laborManager: this.laborManager,
          alerts: this.alerts,
          tick: this.tickCount,
        });
        if (ok) {
          this.laborDirty = true;
        }
        return [this.flushFrameDelta(true)];
      }

      case 'ISSUE_SENTENCE': {
        this.politicsManager.issueSentence(cmd.caseId, cmd.sentence, {
          tick: this.tickCount,
          settlers: this.buildPoliticsSettlers(),
          roomManager: this.roomManager,
          needsMoodManager: this.needsMoodManager,
          alerts: this.alerts,
        });
        return [this.flushFrameDelta(true)];
      }

      case 'ASSIGN_OFFICE': {
        this.politicsManager.assignOffice(
          cmd.officeId,
          cmd.unitId,
          this.buildPoliticsSettlers(),
          this.visitorManager,
          this.tickCount
        );
        return [this.flushFrameDelta(true)];
      }

      case 'SET_ZONE_VISITOR_OPEN': {
        this.roomManager.setZoneVisitorOpen(cmd.zoneId, cmd.open);
        return [this.flushFrameDelta(true)];
      }

      case 'INSPECT_AT': {
        this.inspectAt(cmd.x, cmd.y, cmd.z);
        return [this.flushFrameDelta(true)];
      }

      case 'CLEAR_INSPECT': {
        this.inspectedEntityId = null;
        this.inspectedTile = null;
        return [this.flushFrameDelta(true)];
      }

      case 'CONTEXT_ACTION': {
        this.applyContextAction(cmd.actionId, cmd.x, cmd.y, cmd.z, cmd.entityId);
        return [this.flushFrameDelta(true)];
      }

      case 'ENGRAVE_MEMORIAL': {
        const slab =
          cmd.furnitureId !== undefined
            ? this.roomManager
                .getFurniture()
                .find(
                  (f) =>
                    f.id === cmd.furnitureId &&
                    f.installed &&
                    f.kind === 'memorial_slab' &&
                    !this.socialManager.isSlabDedicated(f.id)
                )
            : this.roomManager
                .getFurniture()
                .find(
                  (f) =>
                    f.installed &&
                    f.kind === 'memorial_slab' &&
                    !this.socialManager.isSlabDedicated(f.id)
                );
        if (slab) {
          this.socialManager.dedicateMemorialSlab(slab.id, cmd.deceasedUnitId);
        } else {
          this.alerts.unshift({
            id: `memorial-none-${this.tickCount}-${cmd.deceasedUnitId}`,
            tick: this.tickCount,
            severity: 'warn',
            text: 'Cannot engrave memorial: build and install an undedicated Memorial Slab first.',
          });
        }
        return [this.flushFrameDelta(true)];
      }

      case 'REQUEST_SAVE': {
        const bytes = encodeSimSave(
          {
            seed: this.seed,
            tickCount: this.tickCount,
            speed: this.speed,
            paused: this.paused,
            pauseReason: this.pauseReason,
            surfaceZ: this.surfaceZ,
            minZ: this.minZ,
            maxZ: this.maxZ,
            activeZ: this.activeZ,
            foodCount: this.foodCount,
            drinkCount: this.drinkCount,
            designatedDigCount: this.designatedDigCount,
            alerts: this.alerts,
            entities: this.entities.map((e) => ({ ...e })),
            prioritizedTiles: Array.from(this.prioritizedTiles),
            worldName: this.worldName,
            settlementName: this.settlementName,
            supplies: this.supplies.map((s) => ({ ...s })),
            items: this.itemStore.serialize(),
            stockpiles: this.stockpileManager.serialize(),
            jobs: this.jobManager.serialize(),
            labors: this.laborManager.serialize(),
            workshops: this.workshopManager.serialize(),
            rooms: this.roomManager.serialize(),
            farming: this.farmManager.serialize(),
            needs: this.needsMoodManager.serialize(),
            wildlife: this.wildlifeManager.serialize(),
            combat: this.combatManager.serialize(),
            military: this.militaryManager.serialize(),
            trade: this.tradeManager.serialize(),
            social: this.socialManager.serialize(),
            society: {
              social: this.socialManager.serialize(),
              visitors: this.visitorManager.serialize(),
              politics: this.politicsManager.serialize(),
            },
            breachedCavernLayers: Array.from(this.breachedCavernLayers),
          },
          this.grid
        );
        return [
          {
            type: 'SAVE_EXPORT',
            slotId: cmd.slotId,
            compressedBuffer: bytes.buffer as ArrayBuffer,
          },
        ];
      }

      case 'LOAD_SAVE': {
        const decoded = decodeSimSave(cmd.buffer);
        const { meta } = decoded;
        this.seed = meta.seed;
        this.rng = new Mulberry32((meta.seed + meta.tickCount) | 0);
        this.socialRng = new Mulberry32(((meta.seed ^ 0x51a7c0de) + meta.tickCount) >>> 0);
        this.tickCount = meta.tickCount;
        this.speed = meta.speed;
        this.paused = meta.paused;
        this.lastSpeedSeq = 0;
        this.pauseReason = meta.pauseReason;
        this.surfaceZ = meta.surfaceZ;
        this.minZ = meta.minZ;
        this.maxZ = meta.maxZ;
        this.activeZ = meta.activeZ;
        this.foodCount = meta.foodCount;
        this.drinkCount = meta.drinkCount;
        this.designatedDigCount = meta.designatedDigCount;
        this.alerts = meta.alerts.map((a) => ({ ...a }));
        this.entities = meta.entities.map((e) => ({ ...e }));
        this.prioritizedTiles = new Set(meta.prioritizedTiles ?? []);
        this.worldName = meta.worldName ?? 'High Craghold';
        this.settlementName = meta.settlementName ?? 'Craghold Outpost';
        this.supplies = meta.supplies
          ? meta.supplies.map((s) => ({ ...s }))
          : createDefaultSupplies();
        this.inspectedEntityId = null;
        this.inspectedTile = null;
        this.selectedStockpileId = null;
        this.settlerPaths.clear();
        this.metaDirty = true;

        this.grid.shape.set(decoded.shape);
        this.grid.materialId.set(decoded.materialId);
        this.grid.flags.set(decoded.flags);
        this.grid.designation.set(decoded.designation);
        this.grid.traffic.set(decoded.traffic);
        this.grid.regionId.set(decoded.regionId);
        this.grid.overlay.set(decoded.overlay);

        this.itemStore.restore(
          meta.items as { nextId?: number; items?: ItemRecord[] } | undefined
        );
        this.stockpileManager.restore(
          meta.stockpiles as
            | {
                nextZoneId?: number;
                zones?: StockpileZone[];
                miasma?: Array<[number, number]>;
              }
            | undefined
        );
        this.jobManager.restore(
          meta.jobs as { nextJobId?: number; jobs?: SimJob[] } | undefined
        );
        if (meta.labors) {
          this.laborManager.restore(
            meta.labors as {
              autoLaborEnabled?: boolean;
              records?: SettlerLaborRecord[];
            }
          );
        } else {
          this.laborManager.clear();
          for (const e of this.entities) {
            const skills =
              (e.skills as Partial<Record<SkillIdValue, number>> | undefined) ??
              this.defaultSkillsForRole(e.role);
            this.laborManager.registerSettler(e.id, e.name, e.role, skills, e.id % 3);
          }
          this.recomputeAutoLabor();
        }
        this.workshopManager.restore(
          meta.workshops as Parameters<WorkshopManager['restore']>[0]
        );
        this.roomManager.restore(
          meta.rooms as Parameters<RoomManager['restore']>[0]
        );
        this.farmManager.restore(
          meta.farming as Parameters<FarmManager['restore']>[0]
        );
        this.needsMoodManager.restore(
          meta.needs as Parameters<NeedsMoodManager['restore']>[0]
        );
        this.wildlifeManager.restore(
          meta.wildlife as Parameters<WildlifeManager['restore']>[0]
        );
        this.combatManager.restore(
          meta.combat as Parameters<CombatManager['restore']>[0]
        );
        this.militaryManager.restore(
          meta.military as Parameters<MilitaryManager['restore']>[0]
        );
        this.tradeManager.restore(
          meta.trade as Parameters<TradeManager['restore']>[0]
        );
        const societyMeta = meta.society;
        const socialData = societyMeta?.social ?? meta.social;
        if (socialData) {
          this.socialManager.restore(
            socialData as Parameters<SocialManager['restore']>[0]
          );
          for (const e of this.entities) {
            const traits = this.socialManager.getTraits(e.id);
            if (traits.length === 3) {
              this.needsMoodManager.setTraits(e.id, traits);
            } else {
              const assigned = this.socialManager.assignTraits(e.id, this.seed);
              this.needsMoodManager.setTraits(e.id, assigned);
            }
          }
        } else {
          this.socialManager.clear();
          for (const e of this.entities) {
            const traits = this.socialManager.assignTraits(e.id, this.seed);
            this.needsMoodManager.setTraits(e.id, traits);
          }
        }

        if (societyMeta?.visitors) {
          this.visitorManager.restore(
            societyMeta.visitors as Parameters<VisitorManager['restore']>[0]
          );
          for (const res of this.visitorManager.getResidents()) {
            if (!this.laborManager.getRecord(res.unitId)) {
              const roleLabel = res.role.charAt(0).toUpperCase() + res.role.slice(1);
              this.laborManager.registerResident(res.unitId, res.name, `Resident ${roleLabel}`);
            }
          }
        } else {
          this.visitorManager.clear();
        }

        if (societyMeta?.politics) {
          this.politicsManager.restore(
            societyMeta.politics as Parameters<PoliticsManager['restore']>[0]
          );
        } else {
          this.politicsManager.clear();
          this.ensureInitialExpeditionLeader();
        }
        this.breachedCavernLayers.clear();
        if (Array.isArray(meta.breachedCavernLayers)) {
          for (const layer of meta.breachedCavernLayers) {
            if (layer === 1 || layer === 2) {
              this.breachedCavernLayers.add(layer);
            }
          }
        }

        // Ensure regionGraph is valid if save predated M3 regionId population
        if (this.grid.regionId.every((v) => v === 0)) {
          this.regionGraph.rebuildAll(this.grid);
        }

        this.dirtyFullSlices.clear();
        this.dirtyCells.clear();
        this.sentSlices.clear();
        this.markSliceNeeded(this.activeZ);
        if (this.activeZ - 1 >= this.minZ) {
          this.markSliceNeeded(this.activeZ - 1);
        }

        const ready: WorkerOutMessage = {
          type: 'READY',
          protocolVersion: PROTOCOL_VERSION,
          mapWidth: MAP_WIDTH,
          mapHeight: MAP_HEIGHT,
          mapDepth: MAP_DEPTH,
          defaultZ: this.activeZ,
        };
        const delta = this.flushFrameDelta(true);
        return [ready, delta];
      }

      default:
        return [];
    }
  }

  tickFrame(): Extract<WorkerOutMessage, { type: 'FRAME_DELTA' }> | null {
    if (this.paused || this.speed === 0) return null;
    const steps = this.speed;
    for (let i = 0; i < steps; i++) {
      this.stepSingleTick();
    }
    return this.flushFrameDelta(true);
  }

  private recomputeAutoLabor(): void {
    const demand = this.jobManager.getDemandByLabor();
    const wsDemand = this.workshopManager.getDemandByLabor();
    for (const [k, v] of Object.entries(wsDemand)) {
      const lid = Number(k) as keyof typeof demand;
      demand[lid] = (demand[lid] ?? 0) + (v ?? 0);
    }
    if (this.farmManager.getPlots().length > 0) {
      demand[LaborId.FARMING] = (demand[LaborId.FARMING] ?? 0) + 1;
    }
    if (this.roomManager.getFurniture().some((f) => !f.installed)) {
      demand[LaborId.CONSTRUCTION] = (demand[LaborId.CONSTRUCTION] ?? 0) + 1;
    }
    if ((demand[LaborId.MINING] ?? 0) === 0) demand[LaborId.MINING] = 1;
    if ((demand[LaborId.HAUL_HEAVY] ?? 0) === 0) demand[LaborId.HAUL_HEAVY] = 1;
    if ((demand[LaborId.HAUL_GOODS] ?? 0) === 0) demand[LaborId.HAUL_GOODS] = 1;

    const foodCorpseBacklog = this.itemStore
      .getAllItems()
      .filter(
        (it) =>
          !it.forbidden &&
          !this.stockpileManager.isItemStoredInMatchingZone(this.itemStore, it)
      ).length;

    this.laborManager.recompute(demand, foodCorpseBacklog);
    this.laborDirty = false;
  }

  stepSingleTick(): void {
    const t0 = performance.now();
    this.tickCount += 1;

    if (this.laborDirty || this.tickCount % 50 === 0) {
      this.recomputeAutoLabor();
    }

    if (this.tickCount % 50 === 0) {
      this.workshopManager.evaluateStandingOrders(this.itemStore);
      this.workshopManager.refreshOrderAvailability(this.itemStore);
    }

    if (this.tickCount % 10 === 0) {
      this.jobManager.generateHaulingJobs(
        this.grid,
        this.itemStore,
        this.stockpileManager,
        this.tickCount,
        this.roomManager
      );
    }

    this.farmManager.stepFarmingTick(this.grid, this.tickCount, this.markDirtyBound);

    this.stockpileManager.updateMiasma(
      this.grid,
      this.itemStore.getAllItems(),
      this.tickCount,
      this.markDirtyBound
    );

    if (this.tickCount % 500 === 0) {
      this.needsMoodManager.evaluateStrangeMoods(
        this.entities,
        this.workshopManager,
        this.tickCount,
        this.rng,
        this.alerts,
        () => {
          this.paused = true;
          this.pauseReason = 'Strange Mood';
        }
      );
    }

    const occupiedSet = new Set<number>();
    let aliveCount = 0;
    let anyActiveJob = this.jobManager.getActiveJobsCount() > 0;
    for (let i = 0; i < this.entities.length; i++) {
      const e = this.entities[i];
      if (e.hpPct > 0) {
        aliveCount += 1;
        if (this.grid.inBounds(e.x, e.y, e.z)) {
          occupiedSet.add(this.grid.index(e.x, e.y, e.z));
        }
        if (e.activeJobId !== undefined) {
          anyActiveJob = true;
        }
      }
    }

    const hasSafeZoneAlert =
      this.militaryManager.isSafeZoneAlert() &&
      this.roomManager.getZones().some((z) => z.kind === 'safe_zone');

    const workerViews: JobWorkerEntity[] | null = anyActiveJob
      ? this.entities.map((e) => this.asWorkerView(e))
      : null;

    for (let i = 0; i < this.entities.length; i++) {
      this.updateSettler(
        this.entities[i],
        occupiedSet,
        hasSafeZoneAlert,
        workerViews,
        workerViews ? workerViews[i] : undefined
      );
    }

    this.combatManager.stepTick(
      this.entities,
      this.tickCount,
      this.roomManager,
      this.itemStore,
      this.laborManager,
      this.needsMoodManager,
      this.alerts,
      this.onSettlerDeathBound
    );

    this.wildlifeManager.stepTick(
      this.grid,
      this.surfaceZ,
      this.tickCount,
      this.rng,
      this.entities,
      this.itemStore,
      this.combatManager,
      this.laborManager,
      this.needsMoodManager,
      this.alerts,
      this.onSettlerDeathBound
    );

    const dipMod = this.politicsManager.getDiplomacyModifier();

    this.militaryManager.stepTick(
      this.grid,
      this.surfaceZ,
      this.tickCount,
      this.rng,
      this.entities,
      this.workshopManager.getCreatedWealthMk(),
      this.itemStore,
      this.roomManager,
      this.combatManager,
      this.wildlifeManager,
      this.laborManager,
      this.needsMoodManager,
      this.regionGraph,
      this.alerts,
      this.markDirtyBound,
      this.onSettlerDeathBound,
      (modal, reason) => {
        this.needsMoodManager.setAutoPauseModal(modal);
        this.paused = true;
        this.pauseReason = reason;
      },
      dipMod
    );

    this.tradeManager.stepTick(
      this.grid,
      this.tickCount,
      this.rng,
      this.militaryManager.hasActiveSiege(),
      this.workshopManager.getCreatedWealthMk(),
      aliveCount,
      this.roomManager,
      this.alerts,
      (modal, reason) => {
        this.needsMoodManager.setAutoPauseModal(modal);
        this.paused = true;
        this.pauseReason = reason;
      },
      (count) => this.spawnMigrantWave(count),
      dipMod
    );

    this.visitorManager.stepVisitors({
      tick: this.tickCount,
      roomManager: this.roomManager,
      socialManager: this.socialManager,
      rng: this.socialRng,
      nextUnitId: () => this.getNextSocietyUnitId(),
      settlers: this.entities,
      needsMoodManager: this.needsMoodManager,
      onPetition: (petition) => {
        this.politicsManager.addPetition(petition, this.alerts, (modal, reason) => {
          this.needsMoodManager.setAutoPauseModal(modal);
          this.paused = true;
          this.pauseReason = reason;
        });
      },
      onVisitorArrived: (visitor) => {
        this.alerts.unshift({
          id: `visitor-${this.tickCount}-${visitor.unitId}`,
          tick: this.tickCount,
          severity: 'info',
          text: `${visitor.name} (${visitor.role} of ${visitor.factionName}) arrived.`,
          x: visitor.x,
          y: visitor.y,
          z: visitor.z,
        });
      },
    });

    for (const shade of this.socialManager.getShades()) {
      if (shade.buried || shade.memorialized) continue;
      const deadEntity = this.entities.find((e) => e.id === shade.unitId);
      const deadInTomb =
        deadEntity !== undefined &&
        this.roomManager.getZoneAt(deadEntity.x, deadEntity.y, deadEntity.z)?.kind === 'tomb';
      const corpseInTomb =
        !deadInTomb &&
        this.itemStore.getAllItems().some(
          (it) =>
            it.kind === ItemKind.CORPSE &&
            it.deceasedUnitId === shade.unitId &&
            this.roomManager.getZoneAt(it.x, it.y, it.z)?.kind === 'tomb'
        );
      if (deadInTomb || corpseInTomb) {
        this.socialManager.dismissShadeForUnit(shade.unitId, 'buried');
      }
    }

    const socialViews = this.entities.map((s) => {
      const zone = s.hpPct > 0 ? this.roomManager.getZoneAt(s.x, s.y, s.z) : undefined;
      const isSocialZone =
        zone !== undefined &&
        (zone.kind === 'tavern' ||
          zone.kind === 'meeting_hall' ||
          zone.kind === 'dining_hall' ||
          zone.kind === 'temple' ||
          zone.kind === 'guildhall');
      return {
        id: s.id,
        name: s.name,
        x: s.x,
        y: s.y,
        z: s.z,
        hpPct: s.hpPct,
        rest: s.rest,
        task: s.task,
        pauseTicks: s.pauseTicks,
        inSocialZone: isSocialZone,
        zoneKind: zone?.kind,
        _entity: s,
      };
    });

    this.socialManager.stepSocialTick(
      socialViews,
      this.needsMoodManager,
      this.tickCount,
      this.socialRng,
      this.alerts,
      {
        onBrawl: (ev) => {
          this.politicsManager.reportCrime({
            kind: ev.crimeKind,
            accusedUnitId: ev.accusedUnitId,
            accusedName: ev.accusedName,
            victimName: ev.victimName,
            tick: ev.tick,
            alerts: this.alerts,
            onAutoPause: (modal, reason) => {
              this.needsMoodManager.setAutoPauseModal(modal);
              this.paused = true;
              this.pauseReason = reason;
            },
          });
        },
        onShadeHaunting: (shade) => {
          this.needsMoodManager.setAutoPauseModal({
            hook: 'SHADE_HAUNTING',
            title: 'Restless Shade Haunting',
            detail: `${shade.name}'s Restless Shade haunts the fortress! Bury them in a Tomb or engrave a Memorial Slab.`,
            x: shade.x,
            y: shade.y,
            z: shade.z,
          });
          this.paused = true;
          this.pauseReason = 'Restless Shade Haunting';
        },
      }
    );

    for (const v of socialViews) {
      if (v.pauseTicks !== undefined) {
        v._entity.pauseTicks = v.pauseTicks;
      }
      v._entity.task = v.task;
    }

    const politicsSettlers = this.buildPoliticsSettlers();
    this.politicsManager.stepPolitics({
      tick: this.tickCount,
      settlers: politicsSettlers,
      createdWealthMk: this.workshopManager.getCreatedWealthMk(),
      socialManager: this.socialManager,
      visitorManager: this.visitorManager,
      roomManager: this.roomManager,
      needsMoodManager: this.needsMoodManager,
      rng: this.socialRng,
      alerts: this.alerts,
      laborManager: this.laborManager,
      onAutoPause: (modal, reason) => {
        this.needsMoodManager.setAutoPauseModal(modal);
        this.paused = true;
        this.pauseReason = reason;
      },
    });
    for (const ps of politicsSettlers) {
      if (ps.isResident) {
        this.visitorManager.syncResidentState(ps.id, { x: ps.x, y: ps.y, z: ps.z });
      } else {
        const ent = this.entities.find((e) => e.id === ps.id);
        if (ent && ent.hpPct > 0) {
          ent.x = ps.x;
          ent.y = ps.y;
          ent.z = ps.z;
          ent.xFp = ps.x * 256;
          ent.yFp = ps.y * 256;
          ent.task = ps.task;
        }
      }
    }

    let digCount = 0;
    for (const j of this.jobManager.getJobs()) {
      if (j.kind === 'designation') digCount += 1;
    }
    this.designatedDigCount = digCount;

    if (this.tickCount % 20 === 0) {
      let food = 0;
      let drink = 0;
      for (const it of this.itemStore.getItemsIterable()) {
        if (it.forbidden) continue;
        if (it.kind === ItemKind.FOOD) food += it.stackCount;
        else if (it.kind === ItemKind.DRINK) drink += it.stackCount;
      }
      if (food > 0 || drink > 0) {
        this.foodCount = food;
        this.drinkCount = drink;
      }
    }

    const elapsed = performance.now() - t0;
    this.lastTickMs = Number(elapsed.toFixed(3));
    this.avgTickMs =
      this.tickCount === 1
        ? this.lastTickMs
        : Number((this.avgTickMs * 0.9 + this.lastTickMs * 0.1).toFixed(3));
  }

  private asWorkerView(s: SettlerEntity): JobWorkerEntity {
    return {
      id: s.id,
      x: s.x,
      y: s.y,
      z: s.z,
      xFp: s.xFp,
      yFp: s.yFp,
      hpPct: s.hpPct,
      pauseTicks: s.pauseTicks,
      task: s.task,
      targetX: s.targetX,
      targetY: s.targetY,
      targetZ: s.targetZ,
      facing: s.facing,
      badge: s.badge,
      activeJobId: s.activeJobId,
      carriedItemId: s.carriedItemId,
      path: this.settlerPaths.get(s.id),
    };
  }

  private syncFromWorkerView(s: SettlerEntity, w: JobWorkerEntity): void {
    s.x = w.x;
    s.y = w.y;
    s.z = w.z;
    s.xFp = w.xFp;
    s.yFp = w.yFp;
    s.hpPct = w.hpPct;
    s.pauseTicks = w.pauseTicks;
    s.task = w.task;
    s.targetX = w.targetX;
    s.targetY = w.targetY;
    s.targetZ = w.targetZ;
    s.facing = w.facing;
    s.badge = w.badge;
    s.activeJobId = w.activeJobId;
    s.carriedItemId = w.carriedItemId;
    if (w.path) {
      this.settlerPaths.set(s.id, w.path);
    } else {
      this.settlerPaths.delete(s.id);
    }
  }

  private updateSettler(
    s: SettlerEntity,
    occupiedSet: Set<number>,
    hasSafeZoneAlert: boolean,
    workerViews: JobWorkerEntity[] | null,
    prebuiltView?: JobWorkerEntity
  ): void {
    if (s.hpPct <= 0) return;

    const needsRes = this.needsMoodManager.stepNeedsAndThoughts(
      s,
      this.grid,
      this.itemStore,
      this.roomManager,
      this.tickCount,
      this.rng,
      this.alerts,
      this.recoverSeedsBound
    );
    if (needsRes.died) {
      s.task = 'Deceased';
      s.badge = 0;
      this.releaseSettlerResources(s, s.x, s.y, s.z);
      this.itemStore.spawnItem({
        kind: ItemKind.CORPSE,
        materialId: 1,
        label: `${s.name} Corpse`,
        x: s.x,
        y: s.y,
        z: s.z,
        stackCount: 1,
        deceasedUnitId: s.id,
      });
      this.socialManager.recordDeath(
        s.id,
        s.name,
        s.x,
        s.y,
        s.z,
        this.tickCount,
        this.needsMoodManager,
        this.alerts
      );
      return;
    }

    const mental = this.needsMoodManager.getState(s.id);
    if (mental.strangeMood) {
      this.needsMoodManager.stepStrangeMood(
        s,
        this.workshopManager,
        this.itemStore,
        this.laborManager,
        this.tickCount,
        this.rng,
        this.alerts
      );
      return;
    }

    if (mental.breakdown !== 'none') {
      s.badge = SpriteId.BADGE_IDLE;
      s.task = `Breakdown (${mental.breakdown})`;
      return;
    }

    if (s.pauseTicks > 0) {
      s.pauseTicks -= 1;
      s.badge = SpriteId.BADGE_IDLE;
      return;
    }

    if (this.combatManager.isUnconscious(s.id) || this.combatManager.isStunned(s.id)) {
      s.badge = SpriteId.BADGE_IDLE;
      return;
    }

    if (this.militaryManager.isSoldierOnDuty(s.id) || hasSafeZoneAlert) {
      return;
    }

    if (this.combatManager.hasArmOrHandFracture(s.id)) {
      s.task = 'Injured (Arm/Hand Fracture)';
      s.badge = SpriteId.BADGE_IDLE;
      return;
    }

    if (
      s.task.startsWith('Arresting ') ||
      s.task.startsWith('Escorting ') ||
      s.task.startsWith('Escorted to Stockade')
    ) {
      return;
    }

    if (workerViews && prebuiltView) {
      const w = prebuiltView;
      if (w.activeJobId !== undefined) {
        const job = this.jobManager.getJob(w.activeJobId);
        if (job) {
          this.jobManager.stepWorkerJob(
            this.grid,
            w,
            job,
            this.regionGraph,
            this.itemStore,
            this.stockpileManager,
            this.laborManager,
            workerViews,
            occupiedSet,
            this.alerts,
            this.rng,
            this.tickCount,
            this.markDirtyBound,
            this.onDesignationCompletedBound
          );
          this.syncFromWorkerView(s, w);
          return;
        }
        w.activeJobId = undefined;
        w.path = undefined;
      }

      if (this.jobManager.getActiveJobsCount() > 0) {
        const assigned = this.jobManager.assignNextJobForWorker(
          this.grid,
          w,
          this.regionGraph,
          this.itemStore,
          this.stockpileManager,
          this.laborManager,
          occupiedSet,
          this.tickCount
        );
        if (assigned) {
          this.jobManager.stepWorkerJob(
            this.grid,
            w,
            assigned,
            this.regionGraph,
            this.itemStore,
            this.stockpileManager,
            this.laborManager,
            workerViews,
            occupiedSet,
            this.alerts,
            this.rng,
            this.tickCount,
            this.markDirtyBound,
            this.onDesignationCompletedBound
          );
          this.syncFromWorkerView(s, w);
          return;
        }
      }

      this.syncFromWorkerView(s, w);
    }

    // M4: Two-step Furniture Install
    if (
      this.laborManager.isLaborEnabled(s.id, LaborId.CONSTRUCTION) ||
      this.laborManager.isLaborEnabled(s.id, LaborId.HAUL_GOODS)
    ) {
      const pendingFurn = this.roomManager.findPendingFurnitureInstall(this.itemStore, s.id);
      if (pendingFurn) {
        const { furniture, item } = pendingFurn;
        if (s.x !== furniture.x || s.y !== furniture.y || s.z !== furniture.z) {
          s.z = furniture.z;
          this.stepTowards(s, furniture.x, furniture.y);
          s.task = `Installing ${furniture.kind}`;
        } else {
          this.roomManager.stepFurnitureInstall(
            this.grid,
            furniture,
            item,
            s.id,
            this.itemStore
          );
          s.task = `Installing ${furniture.kind}`;
        }
        return;
      }
    }

    // M4: Workshop Order Execution
    const wsOrder = this.workshopManager.findWorkableOrderForSettler(
      s.id,
      this.laborManager,
      this.itemStore
    );
    if (wsOrder) {
      const { workshop, order, recipe } = wsOrder;
      const stand = this.workshopManager.getPassableTileForWorkshop(workshop);
      if (s.x !== stand.x || s.y !== stand.y || s.z !== stand.z) {
        s.z = stand.z;
        this.stepTowards(s, stand.x, stand.y);
        s.task = `Heading to ${workshop.label}`;
      } else {
        if (!s.skills) s.skills = {};
        const speedMult = this.needsMoodManager.getWorkSpeedMultiplier(s.id, s.rest);
        const workResult = this.workshopManager.stepWorkshopWork(
          workshop,
          order,
          recipe,
          s.id,
          s.name,
          s.skills,
          mental.skillXp,
          speedMult,
          this.itemStore,
          this.laborManager,
          this.rng,
          this.alerts,
          this.tickCount,
          this.recoverSeedsBound
        );
        if (workResult === 'completed') {
          const outCount = recipe.outputs.reduce((sum, o) => sum + o.count, 0) || 1;
          this.politicsManager.recordCraftProgress(
            recipe.id,
            outCount,
            this.buildPoliticsSettlers(),
            this.needsMoodManager,
            this.tickCount,
            this.alerts
          );
        }
        s.task = `Crafting ${recipe.label}`;
      }
      return;
    }

    // M4: Farming Plant / Harvest
    if (this.laborManager.isLaborEnabled(s.id, LaborId.FARMING)) {
      const farmTask = this.farmManager.findFarmTaskForSettler(
        s.id,
        this.tickCount,
        this.itemStore
      );
      if (farmTask) {
        const { plot, tile, action, cropId } = farmTask;
        if (s.x !== tile.x || s.y !== tile.y || s.z !== plot.z) {
          s.z = plot.z;
          this.stepTowards(s, tile.x, tile.y);
          s.task = `${action === 'harvest' ? 'Harvesting' : 'Planting'} ${cropId}`;
        } else {
          if (!s.skills) s.skills = {};
          this.farmManager.stepFarmTask(
            this.grid,
            plot,
            tile,
            action,
            cropId,
            s.id,
            s.skills,
            mental.skillXp,
            this.itemStore,
            this.laborManager,
            this.markDirtyBound
          );
          s.task = `${action === 'harvest' ? 'Harvesting' : 'Planting'} ${cropId}`;
        }
        return;
      }
    }

    // Patrol / wander around walkable tiles
    s.badge = 0;
    s.task =
      s.z === this.surfaceZ
        ? 'Patrolling outpost'
        : `Tending Z${s.z - this.surfaceZ}`;
    if (s.x === s.targetX && s.y === s.targetY) {
      s.pauseTicks = this.rng.nextInt(4, 14);
      const nx = Math.max(1, Math.min(MAP_WIDTH - 2, s.x + this.rng.nextInt(-4, 4)));
      const ny = Math.max(1, Math.min(MAP_HEIGHT - 2, s.y + this.rng.nextInt(-4, 4)));
      if (this.isWalkable(nx, ny, s.z)) {
        s.targetX = nx;
        s.targetY = ny;
      }
      return;
    }

    this.stepTowards(s, s.targetX, s.targetY);
  }

  private stepTowards(s: SettlerEntity, tx: number, ty: number): void {
    const dx = Math.sign(tx - s.x);
    const dy = Math.sign(ty - s.y);
    const nx = s.x + dx;
    const ny = s.y + dy;

    if (dx !== 0) s.facing = dx > 0 ? 1 : 3;
    else if (dy !== 0) s.facing = dy > 0 ? 2 : 0;

    if (this.isWalkable(nx, ny, s.z)) {
      s.x = nx;
      s.y = ny;
      s.xFp = s.x * 256;
      s.yFp = s.y * 256;
    } else if (dx !== 0 && this.isWalkable(s.x + dx, s.y, s.z)) {
      s.x += dx;
      s.xFp = s.x * 256;
    } else if (dy !== 0 && this.isWalkable(s.x, s.y + dy, s.z)) {
      s.y += dy;
      s.yFp = s.y * 256;
    } else {
      s.targetX = s.x;
      s.targetY = s.y;
      s.pauseTicks = 5;
    }
  }

  private isWalkable(x: number, y: number, z: number): boolean {
    return (
      isTileWalkable(this.grid, x, y, z) &&
      !this.workshopManager.isBlockedTile(x, y, z) &&
      !this.roomManager.isBlockedTile(x, y, z)
    );
  }

  private applyDesignation(
    tool: 'dig' | 'build' | 'zone' | 'stockpile',
    rect: TileRect,
    z: number,
    subTool?: string,
    priority: DesignationPriority = 4
  ): void {
    const x0 = Math.max(0, Math.min(MAP_WIDTH - 1, Math.min(rect.x0, rect.x1)));
    const x1 = Math.max(0, Math.min(MAP_WIDTH - 1, Math.max(rect.x0, rect.x1)));
    const y0 = Math.max(0, Math.min(MAP_HEIGHT - 1, Math.min(rect.y0, rect.y1)));
    const y1 = Math.max(0, Math.min(MAP_HEIGHT - 1, Math.max(rect.y0, rect.y1)));
    const targetZ = Math.max(this.minZ, Math.min(this.maxZ, Math.floor(z)));
    const markDirty = (tx: number, ty: number, tz: number) =>
      this.markTileDirty(tx, ty, tz);

    let marked = 0;

    if (tool === 'stockpile') {
      if (subTool === 'delete') {
        for (let y = y0; y <= y1; y++) {
          for (let x = x0; x <= x1; x++) {
            const idx = this.grid.index(x, y, targetZ);
            if (this.stockpileManager.getZoneAt(x, y, targetZ)) {
              this.grid.overlay[idx] = 0;
              markDirty(x, y, targetZ);
            }
          }
        }
        marked = this.stockpileManager.deleteZonesInRect(rect, targetZ, markDirty);
      } else {
        const zone = this.stockpileManager.createOrReplaceZone(
          this.grid,
          { x0, y0, x1, y1 },
          targetZ,
          subTool,
          markDirty
        );
        if (zone) {
          const ov = overlayIdForStockpileMask(zone.categoriesMask);
          for (const tIdx of zone.tiles) {
            this.grid.overlay[tIdx] = ov;
          }
          this.selectedStockpileId = zone.id;
          marked = zone.tiles.length;
        }
      }
    } else if (tool === 'zone') {
      if (subTool === 'farm_plot') {
        const plot = this.farmManager.createPlot(
          this.grid,
          { x0, y0, x1, y1 },
          targetZ,
          markDirty,
          this.alerts,
          this.tickCount
        );
        if (plot) {
          marked = plot.tiles.length;
          this.laborDirty = true;
        }
      } else if (subTool && (ZONE_KINDS as readonly string[]).includes(subTool)) {
        const rz = this.roomManager.createZone(
          this.grid,
          subTool as ZoneKind,
          { x0, y0, x1, y1 },
          targetZ,
          markDirty
        );
        if (rz) {
          marked = rz.tiles.length;
        }
      } else {
        for (let y = y0; y <= y1; y++) {
          for (let x = x0; x <= x1; x++) {
            if (this.isWalkable(x, y, targetZ)) {
              const idx = this.grid.index(x, y, targetZ);
              this.grid.overlay[idx] = SpriteId.CURSOR_SELECT;
              markDirty(x, y, targetZ);
              marked += 1;
            }
          }
        }
      }
    } else {
      const workerViews = this.entities.map((e) => this.asWorkerView(e));
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          const idx = this.grid.index(x, y, targetZ);
          if (tool === 'dig') {
            if (subTool === 'cancel') {
              if (
                this.jobManager.cancelDesignationAt(
                  this.grid,
                  x,
                  y,
                  targetZ,
                  this.itemStore,
                  this.stockpileManager,
                  workerViews,
                  this.tickCount,
                  markDirty
                )
              ) {
                this.prioritizedTiles.delete(idx);
              }
            } else if (subTool === 'forbid') {
              this.grid.flags[idx] ^= TileFlag.FORBIDDEN;
              const isForbid = (this.grid.flags[idx] & TileFlag.FORBIDDEN) !== 0;
              this.itemStore.setForbiddenAt(x, y, targetZ, isForbid);
              markDirty(x, y, targetZ);
              marked += 1;
            } else {
              const desig = resolveDesignationType(subTool);
              const job = this.jobManager.enqueueDesignation(
                this.grid,
                x,
                y,
                targetZ,
                desig,
                priority,
                this.tickCount,
                markDirty
              );
              if (job) {
                marked += 1;
                this.laborDirty = true;
              }
            }
          } else if (tool === 'build' && this.isWalkable(x, y, targetZ)) {
            this.grid.shape[idx] = TileShape.CONSTRUCTED_FLOOR;
            this.grid.materialId[idx] = MaterialId.DRESSED_STONE;
            this.grid.flags[idx] |= TileFlag.CONSTRUCTED;
            this.regionGraph.onTileOpened(this.grid, x, y, targetZ);
            markDirty(x, y, targetZ);
            marked += 1;
          }
        }
      }
      for (let i = 0; i < this.entities.length; i++) {
        this.syncFromWorkerView(this.entities[i], workerViews[i]);
      }
    }

    this.designatedDigCount = this.jobManager
      .getJobs()
      .filter((j) => j.kind === 'designation').length;

    if (marked > 0) {
      this.alerts = [
        {
          id: `desig-${this.tickCount}-${marked}`,
          tick: this.tickCount,
          severity: 'info',
          text: `${(subTool ?? tool).toUpperCase()} designated (${marked} tiles) at Z${targetZ - this.surfaceZ}`,
          x: Math.floor((x0 + x1) / 2),
          y: Math.floor((y0 + y1) / 2),
          z: targetZ,
        },
        ...this.alerts.slice(0, 5),
      ];
    }
  }

  private inspectAt(x: number, y: number, z: number): void {
    const tx = Math.max(0, Math.min(MAP_WIDTH - 1, Math.floor(x)));
    const ty = Math.max(0, Math.min(MAP_HEIGHT - 1, Math.floor(y)));
    const tz = Math.max(this.minZ, Math.min(this.maxZ, Math.floor(z)));

    const entity = this.entities.find(
      (e) => e.z === tz && e.x === tx && e.y === ty
    );
    if (entity) {
      this.inspectedEntityId = entity.id;
      this.inspectedTile = null;
      return;
    }

    const raider = this.militaryManager.getRaiderAt(tx, ty, tz);
    if (raider) {
      this.inspectedEntityId = raider.id;
      this.inspectedTile = null;
      return;
    }

    const wild = this.wildlifeManager.getAnimalAt(tx, ty, tz);
    if (wild) {
      this.inspectedEntityId = wild.id;
      this.inspectedTile = null;
      return;
    }

    const trader = this.tradeManager
      .getTraders()
      .find((t) => t.z === tz && t.x === tx && t.y === ty);
    if (trader) {
      this.inspectedEntityId = trader.id;
      this.inspectedTile = null;
      return;
    }

    this.inspectedEntityId = null;
    this.inspectedTile = { x: tx, y: ty, z: tz };
    const zone = this.stockpileManager.getZoneAt(tx, ty, tz);
    if (zone) {
      this.selectedStockpileId = zone.id;
    }
  }

  private applyContextAction(
    actionId: string,
    x: number,
    y: number,
    z: number,
    _entityId?: number
  ): void {
    const tx = Math.max(0, Math.min(MAP_WIDTH - 1, Math.floor(x)));
    const ty = Math.max(0, Math.min(MAP_HEIGHT - 1, Math.floor(y)));
    const tz = Math.max(this.minZ, Math.min(this.maxZ, Math.floor(z)));
    const idx = this.grid.index(tx, ty, tz);

    if (actionId === 'cancel_designation') {
      this.applyDesignation('dig', { x0: tx, y0: ty, x1: tx, y1: ty }, tz, 'cancel');
    } else if (actionId === 'inspect') {
      this.inspectAt(tx, ty, tz);
    } else if (actionId === 'forbid_toggle') {
      this.grid.flags[idx] ^= TileFlag.FORBIDDEN;
      this.itemStore.setForbiddenAt(
        tx,
        ty,
        tz,
        (this.grid.flags[idx] & TileFlag.FORBIDDEN) !== 0
      );
      this.markTileDirty(tx, ty, tz);
    } else if (actionId === 'prioritize_job') {
      if (this.grid.designation[idx] !== DesignationType.NONE) {
        this.prioritizedTiles.add(idx);
        this.jobManager.setTilePriority(tx, ty, tz, 1);
        const desig = this.grid.designation[idx];
        this.grid.overlay[idx] = packOverlay(
          OVERLAY_DESIGNATION_BASE + desig,
          false,
          false,
          1
        );
        this.markTileDirty(tx, ty, tz);
        this.alerts = [
          {
            id: `prio-${this.tickCount}-${idx}`,
            tick: this.tickCount,
            severity: 'info',
            text: `Prioritized job at (${tx}, ${ty}, Z${tz - this.surfaceZ})`,
            x: tx,
            y: ty,
            z: tz,
          },
          ...this.alerts.slice(0, 5),
        ];
      }
    } else if (actionId === 'dismantle_cart') {
      if (this.grid.materialId[idx] === MaterialId.SUPPLY_CART) {
        this.grid.shape[idx] = TileShape.FLOOR;
        this.grid.materialId[idx] = MaterialId.TIMBER_PLANK;
        this.grid.overlay[idx] = 0;
        this.grid.flags[idx] &= ~TileFlag.CONSTRUCTED;
        this.regionGraph.onTileOpened(this.grid, tx, ty, tz);
        this.itemStore.spawnDismantledCartLogs(tx, ty, tz);
        this.markTileDirty(tx, ty, tz);
        this.alerts = [
          {
            id: `cart-${this.tickCount}-${idx}`,
            tick: this.tickCount,
            severity: 'info',
            text: 'Expedition Supply Cart dismantled into 3 Timber Logs',
            x: tx,
            y: ty,
            z: tz,
          },
          ...this.alerts.slice(0, 5),
        ];
      }
    }
  }

  private markTileDirty(x: number, y: number, z: number): void {
    if (this.dirtyFullSlices.has(z) || !this.sentSlices.has(z)) return;
    const cx = Math.floor(x / CHUNK_SIZE);
    const cy = Math.floor(y / CHUNK_SIZE);
    const key = `${z}:${cx}:${cy}`;
    let set = this.dirtyCells.get(key);
    if (!set) {
      set = new Set<number>();
      this.dirtyCells.set(key, set);
    }
    const lx = x % CHUNK_SIZE;
    const ly = y % CHUNK_SIZE;
    set.add(ly * CHUNK_SIZE + lx);
  }

  private buildInspected(): InspectedTarget | null {
    if (this.inspectedEntityId !== null) {
      const e = this.entities.find((item) => item.id === this.inspectedEntityId);
      if (e) {
        const laborRec = this.laborManager.getRecord(e.id);
        const mental = this.needsMoodManager.getState(e.id);
        const carried =
          e.carriedItemId !== undefined
            ? this.itemStore.getItem(e.carriedItemId)?.label ?? null
            : null;
        return {
          kind: 'entity',
          id: e.id,
          name: e.name,
          role: e.role,
          task: e.task,
          x: e.x,
          y: e.y,
          z: e.z,
          hpPct: e.hpPct,
          thirstPct: Math.max(0, Math.round(100 - (e.thirst / 7500) * 100)),
          hungerPct: Math.max(0, Math.round(100 - (e.hunger / 10000) * 100)),
          restPct: Math.max(0, Math.round(100 - (e.rest / 20000) * 100)),
          moodLabel: this.needsMoodManager.getMoodLabel(e.id),
          equippedTool: laborRec?.equippedTool ?? null,
          carriedItem: carried,
          assignedLabors: this.laborManager.getAssignedLaborNames(e.id),
          stress: mental.stress,
          temperament: mental.temperament,
          breakdown: mental.breakdown,
          strangeMood: mental.strangeMood
            ? {
                kind: mental.strangeMood.kind,
                demands: mental.strangeMood.demands.map(
                  (d) => `${d.label}${d.fulfilled ? ' (OK)' : ''}`
                ),
                deadlineTick: mental.strangeMood.deadlineTick,
              }
            : null,
          recentThoughts: mental.recentThoughts.slice(0, 6).map((t) => ({
            label: t.label,
            delta: t.delta,
          })),
          topSkills: getTopSkillsForEntity(e.skills, mental.skillXp, 4),
          traits: this.socialManager.getTraits(e.id),
          relationships: this.socialManager.getRelationships(e.id),
          officeLabel: this.politicsManager.getOfficeLabelForUnit(e.id),
          residencyStatus: 'settler',
          entityKind: 'settler',
          bloodPct: this.combatManager.getBloodPct(e.id),
          wounds: this.combatManager.getWoundSummaries(e.id),
          squadName: this.militaryManager.getSquadNameForUnit(e.id),
        };
      }

      const raider = this.militaryManager
        .getRaiders()
        .find((r) => r.id === this.inspectedEntityId);
      if (raider) {
        return {
          kind: 'entity',
          id: raider.id,
          name: raider.label,
          role: 'Ashfang Raider',
          task: raider.isRanged ? 'Skirmishing' : 'Raiding',
          x: raider.x,
          y: raider.y,
          z: raider.z,
          hpPct: raider.hpPct,
          thirstPct: 100,
          hungerPct: 100,
          restPct: 100,
          moodLabel: 'Hostile',
          entityKind: 'raider',
          bloodPct: this.combatManager.getBloodPct(raider.id),
          wounds: this.combatManager.getWoundSummaries(raider.id),
        };
      }

      const wild = this.wildlifeManager.getAnimalById(this.inspectedEntityId);
      if (wild) {
        return {
          kind: 'entity',
          id: wild.id,
          name: wild.label,
          role: `Wildlife (${wild.category})`,
          task: wild.fleeing ? 'Fleeing' : wild.aggressive ? 'Stalking' : 'Roaming',
          x: wild.x,
          y: wild.y,
          z: wild.z,
          hpPct: wild.hpPct,
          thirstPct: 100,
          hungerPct: 100,
          restPct: 100,
          moodLabel: wild.aggressive ? 'Aggressive' : 'Wild',
          entityKind: 'wildlife',
          bloodPct: this.combatManager.getBloodPct(wild.id),
          wounds: this.combatManager.getWoundSummaries(wild.id),
        };
      }

      const trader = this.tradeManager
        .getTraders()
        .find((t) => t.id === this.inspectedEntityId);
      if (trader) {
        return {
          kind: 'entity',
          id: trader.id,
          name: trader.name,
          role: trader.isPackBeast ? 'Pack Beast' : 'Caravan Merchant',
          task: 'Trading at Trade Post',
          x: trader.x,
          y: trader.y,
          z: trader.z,
          hpPct: trader.hpPct,
          thirstPct: 100,
          hungerPct: 100,
          restPct: 100,
          moodLabel: 'Neutral',
          entityKind: 'trader',
        };
      }
    }

    if (this.inspectedTile !== null) {
      const { x, y, z } = this.inspectedTile;
      const idx = this.grid.index(x, y, z);
      const shape = this.grid.shape[idx];
      const mat = this.grid.materialId[idx];
      const flags = this.grid.flags[idx];
      const desig = this.grid.designation[idx];
      const overlay = this.grid.overlay[idx];

      const flagNames: string[] = [];
      if (flags & TileFlag.OUTSIDE) flagNames.push('Outside');
      if (flags & TileFlag.LIGHT_ABOVE_GROUND) flagNames.push('Lit');
      if (flags & TileFlag.SMOOTHED) flagNames.push('Smoothed');
      if (flags & TileFlag.ENGRAVED) flagNames.push('Engraved');
      if (flags & TileFlag.CONSTRUCTED) flagNames.push('Constructed');
      if (flags & TileFlag.FORBIDDEN) flagNames.push('Forbidden');

      const desigLabels: Record<number, string> = {
        [DesignationType.NONE]: 'None',
        [DesignationType.MINE]: 'Mine Queued',
        [DesignationType.CHANNEL]: 'Channel Queued',
        [DesignationType.RAMP]: 'Ramp Queued',
        [DesignationType.STAIR_UP]: 'Stairs Up Queued',
        [DesignationType.STAIR_DOWN]: 'Stairs Down Queued',
        [DesignationType.STAIR_UP_DOWN]: 'Stair Queued',
        [DesignationType.REMOVE_STAIR_RAMP]: 'Remove Stair/Ramp Queued',
        [DesignationType.CHOP]: 'Chop Queued',
        [DesignationType.GATHER]: 'Gather Queued',
        [DesignationType.SMOOTH]: 'Smooth Queued',
        [DesignationType.ENGRAVE]: 'Engrave Queued',
        [DesignationType.CARVE_SLIT]: 'Carve Slit Queued',
        [DesignationType.REMOVE_CONSTRUCTION]: 'Remove Construction Queued',
        [DesignationType.FORBID]: 'Forbid',
        [DesignationType.DUMP]: 'Dump Queued',
        [DesignationType.MELT]: 'Melt Queued',
      };

      const zone = this.stockpileManager.getZoneAt(x, y, z);
      const ws = this.workshopManager.getWorkshopAt(x, y, z);
      const roomZone = this.roomManager.getZoneAt(x, y, z);
      const farmPlot = this.farmManager.getPlotAt(x, y, z);

      return {
        kind: 'tile',
        x,
        y,
        z,
        shapeName: SHAPE_NAMES[shape] ?? `Shape ${shape}`,
        materialName: MATERIAL_NAMES[mat] ?? `Material ${mat}`,
        flagsLabel: flagNames.length > 0 ? flagNames.join(' · ') : 'Subterranean',
        designationLabel: desigLabels[desig] ?? 'None',
        overlayLabel: overlay > 0 ? `Overlay #${unpackOverlayBase(overlay)}` : 'None',
        items: this.itemStore.toSummariesAt(x, y, z),
        stockpileId: zone?.id ?? null,
        miasmaLevel: this.stockpileManager.getMiasmaLevel(x, y, z),
        regionId: this.grid.regionId[idx],
        workshopId: ws?.id ?? null,
        roomZoneId: roomZone?.id ?? null,
        farmPlotId: farmPlot?.id ?? null,
      };
    }

    return null;
  }

  private formatCalendarLabel(): string {
    const totalDays = Math.floor(this.tickCount / TICKS_PER_DAY);
    const year = Math.floor(totalDays / (DAYS_PER_MONTH * MONTHS_PER_YEAR)) + 1;
    const dayOfYear = totalDays % (DAYS_PER_MONTH * MONTHS_PER_YEAR);
    const monthIdx = Math.floor(dayOfYear / DAYS_PER_MONTH);
    const dayOfMonth = (dayOfYear % DAYS_PER_MONTH) + 1;
    const season = SEASON_NAMES[Math.floor(monthIdx / 3)];
    return `Yr ${year} · ${MONTH_NAMES[monthIdx]} ${dayOfMonth} · ${season.slice(0, 3)}`;
  }

  private packTileOverlay(x: number, y: number, z: number, idx: number): number {
    const raw = this.grid.overlay[idx];
    const base = unpackOverlayBase(raw);
    const priority = unpackOverlayPriority(raw);
    const hasItem = this.itemStore.hasItemAt(x, y, z);
    const hasMiasma = this.stockpileManager.getMiasmaLevel(x, y, z) > 0;
    return packOverlay(base, hasItem, hasMiasma, priority);
  }

  flushFrameDelta(includeSnapshot: boolean): Extract<WorkerOutMessage, { type: 'FRAME_DELTA' }> {
    const chunks: DirtyChunkDiff[] = [];

    for (const z of this.dirtyFullSlices) {
      for (let cy = 0; cy < CHUNKS_PER_AXIS; cy++) {
        for (let cx = 0; cx < CHUNKS_PER_AXIS; cx++) {
          const buffer = new ArrayBuffer(FULL_CHUNK_BYTES);
          const matView = new Uint16Array(buffer, 0, CHUNK_TILES);
          const flagsView = new Uint8Array(buffer, 2048, CHUNK_TILES);
          const overlayView = new Uint16Array(buffer, 3072, CHUNK_TILES);

          const baseX = cx * CHUNK_SIZE;
          const baseY = cy * CHUNK_SIZE;
          for (let ly = 0; ly < CHUNK_SIZE; ly++) {
            for (let lx = 0; lx < CHUNK_SIZE; lx++) {
              const localIdx = ly * CHUNK_SIZE + lx;
              const gx = baseX + lx;
              const gy = baseY + ly;
              const idx = this.grid.index(gx, gy, z);
              matView[localIdx] = packVisualTileCode(
                this.grid.shape[idx],
                this.grid.materialId[idx]
              );
              flagsView[localIdx] = this.grid.flags[idx];
              overlayView[localIdx] = this.packTileOverlay(gx, gy, z, idx);
            }
          }

          chunks.push({
            z,
            cx,
            cy,
            mode: ChunkDiffMode.FullChunk,
            cellCount: CHUNK_TILES,
            buffer,
          });
        }
      }
    }
    this.dirtyFullSlices.clear();

    for (const [key, localIndices] of this.dirtyCells.entries()) {
      const [zStr, cxStr, cyStr] = key.split(':');
      const z = Number(zStr);
      const cx = Number(cxStr);
      const cy = Number(cyStr);
      const cellCount = localIndices.size;
      if (cellCount === 0) continue;

      const buffer = new ArrayBuffer(SPARSE_CELL_BYTES * cellCount);
      const view = new DataView(buffer);
      let i = 0;
      const baseX = cx * CHUNK_SIZE;
      const baseY = cy * CHUNK_SIZE;
      for (const localIdx of localIndices) {
        const lx = localIdx % CHUNK_SIZE;
        const ly = Math.floor(localIdx / CHUNK_SIZE);
        const gx = baseX + lx;
        const gy = baseY + ly;
        const idx = this.grid.index(gx, gy, z);
        const off = i * SPARSE_CELL_BYTES;
        view.setUint16(off + 0, localIdx, true);
        view.setUint16(
          off + 2,
          packVisualTileCode(this.grid.shape[idx], this.grid.materialId[idx]),
          true
        );
        view.setUint8(off + 4, this.grid.flags[idx]);
        view.setUint8(off + 5, 0);
        view.setUint16(off + 6, this.packTileOverlay(gx, gy, z, idx), true);
        i += 1;
      }

      chunks.push({
        z,
        cx,
        cy,
        mode: ChunkDiffMode.SparseCells,
        cellCount,
        buffer,
      });
    }
    this.dirtyCells.clear();

    const animals = this.wildlifeManager.getAnimals();
    const raiders = this.militaryManager.getRaiders();
    const traders = this.tradeManager.getTraders();
    const totalEntities =
      this.entities.length + animals.length + raiders.length + traders.length;

    const recordsBuffer = new ArrayBuffer(totalEntities * ENTITY_RECORD_BYTES);
    const recordsView = new DataView(recordsBuffer);
    let idleCount = 0;
    let recIdx = 0;

    for (const e of this.entities) {
      if (e.badge === SpriteId.BADGE_IDLE) idleCount += 1;
      writeEntityRecord(recordsView, recIdx++, {
        id: e.id,
        sprite: e.sprite,
        xFp: e.xFp,
        yFp: e.yFp,
        z: e.z,
        kind: EntityKind.SETTLER,
        facing: e.facing,
        selected: this.inspectedEntityId === e.id,
        hostile: false,
        hpPct: e.hpPct,
        status: e.badge === SpriteId.BADGE_IDLE ? 1 : 0,
        badge: e.badge,
      });
    }

    for (const a of animals) {
      writeEntityRecord(recordsView, recIdx++, {
        id: a.id,
        sprite: a.sprite,
        xFp: a.xFp,
        yFp: a.yFp,
        z: a.z,
        kind: EntityKind.WILDLIFE,
        facing: a.facing,
        selected: this.inspectedEntityId === a.id,
        hostile: a.aggressive,
        hpPct: a.hpPct,
        status: 0,
        badge: 0,
      });
    }

    for (const r of raiders) {
      writeEntityRecord(recordsView, recIdx++, {
        id: r.id,
        sprite: r.sprite,
        xFp: r.xFp,
        yFp: r.yFp,
        z: r.z,
        kind: EntityKind.RAIDER,
        facing: r.facing,
        selected: this.inspectedEntityId === r.id,
        hostile: true,
        hpPct: r.hpPct,
        status: 0,
        badge: 0,
      });
    }

    for (const t of traders) {
      writeEntityRecord(recordsView, recIdx++, {
        id: t.id,
        sprite: t.sprite,
        xFp: t.xFp,
        yFp: t.yFp,
        z: t.z,
        kind: t.isPackBeast ? EntityKind.PACK_BEAST : EntityKind.TRADER,
        facing: t.facing,
        selected: this.inspectedEntityId === t.id,
        hostile: false,
        hpPct: t.hpPct,
        status: 0,
        badge: 0,
      });
    }

    const removedIds = [
      ...this.wildlifeManager.drainRemovedIds(),
      ...this.militaryManager.drainRemovedIds(),
      ...this.tradeManager.drainRemovedIds(),
    ];
    const removedIdsBuffer = new ArrayBuffer(removedIds.length * 4);
    if (removedIds.length > 0) {
      const remView = new DataView(removedIdsBuffer);
      for (let i = 0; i < removedIds.length; i++) {
        remView.setUint32(i * 4, removedIds[i] >>> 0, true);
      }
    }

    let metaUpserts: EntityMetaEntry[] | undefined;
    if (this.metaDirty) {
      metaUpserts = this.entities.map((e) => ({
        id: e.id,
        name: e.name,
        role: e.role,
        kind: EntityKind.SETTLER,
      }));
      this.metaDirty = false;
    }

    const entities: EntityDelta = {
      count: totalEntities,
      recordsBuffer,
      removedIdsBuffer,
      metaUpserts,
    };

    const stockpiles = includeSnapshot
      ? this.stockpileManager.toSummaries(this.itemStore)
      : undefined;
    const selectedStockpile =
      includeSnapshot && this.selectedStockpileId !== null
        ? stockpiles?.find((z) => z.id === this.selectedStockpileId) ?? null
        : null;

    const brokerHolder = includeSnapshot
      ? this.politicsManager.getOfficeHolder('broker')
      : undefined;
    const bookkeeperHolder = includeSnapshot
      ? this.politicsManager.getOfficeHolder('bookkeeper')
      : undefined;
    const hasAppraiser = includeSnapshot
      ? brokerHolder?.unitId !== null && brokerHolder?.unitId !== undefined
        ? true
        : bookkeeperHolder?.unitId !== null && bookkeeperHolder?.unitId !== undefined
          ? true
          : this.entities.some(
              (e) => e.hpPct > 0 && (e.skills?.[SkillId.APPRAISAL] ?? 0) > 0
            )
      : false;
    const dipMod = includeSnapshot ? this.politicsManager.getDiplomacyModifier() : 0;
    const tradeDipMod = includeSnapshot
      ? this.politicsManager.getDiplomacyModifier(this.tradeManager.getActiveCaravanFactionId())
      : 0;

    const snapshot: UiSnapshot | undefined = includeSnapshot
      ? {
          tick: this.tickCount,
          calendarLabel: this.formatCalendarLabel(),
          speed: this.speed,
          paused: this.paused,
          speedSeq: this.lastSpeedSeq,
          pauseReason: this.pauseReason,
          activeZ: this.activeZ,
          surfaceZ: this.surfaceZ,
          minZ: this.minZ,
          maxZ: this.maxZ,
          population: this.entities.filter((e) => e.hpPct > 0).length,
          idleCount,
          foodCount: this.foodCount,
          drinkCount: this.drinkCount,
          designatedDigCount: this.designatedDigCount,
          alerts: this.alerts,
          inspected: this.buildInspected(),
          perf: {
            lastTickMs: this.lastTickMs,
            avgTickMs: this.avgTickMs,
          },
          autoLaborEnabled: this.laborManager.isAutoLaborEnabled(),
          settlers: this.laborManager.toSnapshotStates(),
          stockpiles,
          activeJobsCount: this.jobManager.getActiveJobsCount(),
          miasmaTileCount: this.stockpileManager.getMiasmaTileCount(),
          selectedStockpile,
          workshops: this.workshopManager.toSummaries(this.itemStore),
          standingOrders: this.workshopManager.getStandingOrders(),
          zones: this.roomManager.toZoneSummaries(),
          farmPlots: this.farmManager.toSummaries(),
          relics: this.needsMoodManager.getRelics(),
          kitchenPermissions: this.workshopManager.getKitchenPermissions(),
          createdWealthMk: this.workshopManager.getCreatedWealthMk(),
          currentSeason: getSeasonForTick(this.tickCount),
          autoPauseModal: this.needsMoodManager.getAutoPauseModal(),
          squads: this.militaryManager.getSquads(),
          safeZoneAlert: this.militaryManager.isSafeZoneAlert(),
          combatLog: this.combatManager.getCombatLog(),
          trade: this.tradeManager.toSummary(this.grid, this.itemStore, hasAppraiser, tradeDipMod),
          wildlifeCount: animals.length,
          raiderCount: raiders.length,
          society: {
            offices: this.politicsManager.getOffices(),
            mandates: this.politicsManager.getMandates(),
            petitions: this.politicsManager.getPetitions(),
            crimes: this.politicsManager.getCrimes(),
            visitors: this.visitorManager.getVisitors(),
            shades: this.socialManager.getShades(),
            notableBonds: this.socialManager.getNotableBonds(),
            chronicle: this.politicsManager.getChronicle(),
            unrest: this.politicsManager.getUnrest(),
            diplomacyModifier: dipMod,
            mayorElectionEligible:
              this.entities.filter((e) => e.hpPct > 0).length +
                this.visitorManager.getResidents().length >=
              OFFICE_META.mayor.minPopulation,
            hasGuardroomCell: this.politicsManager.hasGuardroomCell(this.roomManager),
            availableMemorialSlabs: this.roomManager
              .getFurniture()
              .filter(
                (f) =>
                  f.installed &&
                  f.kind === 'memorial_slab' &&
                  !this.socialManager.isSlabDedicated(f.id)
              ).length,
          },
        }
      : undefined;

    return {
      type: 'FRAME_DELTA',
      tick: this.tickCount,
      chunks,
      entities,
      snapshot,
    };
  }

  private releaseSettlerResources(s: SettlerEntity, x: number, y: number, z: number): void {
    for (const ws of this.workshopManager.getWorkshops()) {
      if (ws.assignedWorkerId === s.id) {
        ws.assignedWorkerId = undefined;
      }
      if (ws.claimedByUnitId === s.id) {
        ws.claimedByUnitId = undefined;
      }
    }

    if (s.activeJobId !== undefined) {
      const job = this.jobManager.getJob(s.activeJobId);
      if (job) {
        const w = this.asWorkerView(s);
        this.jobManager.abortJob(
          job,
          this.itemStore,
          this.stockpileManager,
          [w],
          this.tickCount,
          false
        );
        this.syncFromWorkerView(s, w);
      } else {
        s.activeJobId = undefined;
      }
    }

    if (s.carriedItemId !== undefined) {
      this.itemStore.moveItem(s.carriedItemId, x, y, z);
      s.carriedItemId = undefined;
    }
    this.settlerPaths.delete(s.id);
  }

  private handleSettlerDeath(unitId: number, x: number, y: number, z: number): void {
    const s = this.entities.find((e) => e.id === unitId);
    if (!s) return;
    s.hpPct = 0;
    s.task = 'Deceased';
    s.badge = 0;

    this.releaseSettlerResources(s, x, y, z);
    this.itemStore.spawnItem({
      kind: ItemKind.CORPSE,
      materialId: 1,
      label: `${s.name} Corpse`,
      x,
      y,
      z,
      stackCount: 1,
      deceasedUnitId: s.id,
    });
    this.socialManager.recordDeath(
      s.id,
      s.name,
      x,
      y,
      z,
      this.tickCount,
      this.needsMoodManager,
      this.alerts
    );

    this.alerts.unshift({
      id: `death-${this.tickCount}-${unitId}`,
      tick: this.tickCount,
      severity: 'critical',
      text: `${s.name} has died!`,
      x,
      y,
      z,
    });
    this.needsMoodManager.setAutoPauseModal({
      hook: 'SETTLER_DIED',
      title: 'Settler Died',
      detail: `${s.name} (${s.role}) perished at (${x}, ${y}, Z${z - this.surfaceZ}).`,
      x,
      y,
      z,
    });
    this.paused = true;
    this.pauseReason = 'Settler Died';
  }

  spawnMigrantWave(count: number): SettlerEntity[] {
    const livingPop = this.entities.filter((e) => e.hpPct > 0).length;
    const allowed = Math.max(0, Math.min(count, MAX_SETTLERS_CAP - livingPop));
    if (allowed <= 0) return [];

    const migrantRoles = [
      { role: 'Miner', sprite: SpriteId.SETTLER_MINER },
      { role: 'Woodwright', sprite: SpriteId.SETTLER_WOODWRIGHT },
      { role: 'Stonecutter', sprite: SpriteId.SETTLER_STONECUTTER },
      { role: 'Crossbowman', sprite: SpriteId.SETTLER_MINER },
      { role: 'Medic', sprite: SpriteId.SETTLER_WOODWRIGHT },
    ];
    const migrantNames = [
      'Durin', 'Helga', 'Torin', 'Bryn', 'Garrick',
      'Vesper', 'Roric', 'Nora', 'Thane', 'Astrid',
    ];

    let maxId = this.getNextSocietyUnitId() - 1;
    const spawned: SettlerEntity[] = [];

    for (let i = 0; i < allowed; i++) {
      maxId += 1;
      const rm = migrantRoles[(maxId + i) % migrantRoles.length];
      const name = `${migrantNames[(maxId + i) % migrantNames.length]} Cragkin`;
      const mx = Math.max(2, Math.min(MAP_WIDTH - 3, 2 + (i % 5)));
      const my = Math.max(2, Math.min(MAP_HEIGHT - 3, 45 + (i % 6)));
      const skills = this.defaultSkillsForRole(rm.role);
      if (rm.role === 'Medic') skills[SkillId.MEDICINE] = 2;
      if (rm.role === 'Crossbowman') skills[SkillId.CROSSBOW_COMBAT] = 2;

      this.laborManager.registerSettler(maxId, name, rm.role, skills, maxId % 3);
      const traits = this.socialManager.assignTraits(maxId, this.seed);
      this.needsMoodManager.setTraits(maxId, traits);
      const settler: SettlerEntity = {
        id: maxId,
        name,
        role: rm.role,
        sprite: rm.sprite,
        x: mx,
        y: my,
        z: this.surfaceZ,
        xFp: mx * 256,
        yFp: my * 256,
        facing: 1,
        hpPct: 100,
        thirst: 150,
        hunger: 150,
        rest: 150,
        task: 'Arrived in Migrant Wave',
        badge: 0,
        targetX: mx,
        targetY: my,
        targetZ: this.surfaceZ,
        workProgress: 0,
        pauseTicks: 0,
        skills: skills as Record<number, number>,
      };
      this.entities.push(settler);
      spawned.push(settler);
    }

    this.laborDirty = true;
    this.metaDirty = true;
    this.alerts.unshift({
      id: `migrants-${this.tickCount}`,
      tick: this.tickCount,
      severity: 'info',
      text: `${spawned.length} Cragkin migrants arrived!`,
      x: spawned[0]?.x ?? 4,
      y: spawned[0]?.y ?? 48,
      z: this.surfaceZ,
    });
    return spawned;
  }

  checkCavernBreachAt(x: number, y: number, z: number): boolean {
    if (z >= 37 || z < 0) return false;

    let breached = false;
    for (let dz = -1; dz <= 1; dz++) {
      const nz = z + dz;
      if (nz < 0 || nz >= 36) continue;
      for (let dy = -1; dy <= 1; dy++) {
        const ny = y + dy;
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx;
          if (!this.grid.inBounds(nx, ny, nz)) continue;
          const nIdx = this.grid.index(nx, ny, nz);
          if (
            this.grid.shape[nIdx] !== TileShape.WALL &&
            (this.grid.flags[nIdx] & TileFlag.REVEALED) === 0
          ) {
            this.floodRevealCavern(nx, ny, nz);
            if (isTileWalkable(this.grid, x, y, z)) {
              this.regionGraph.onTileOpened(this.grid, x, y, z);
            }
            const layer: 1 | 2 = nz >= 20 ? 1 : 2;
            if (!this.breachedCavernLayers.has(layer)) {
              this.breachedCavernLayers.add(layer);
              const layerName =
                layer === 1 ? 'Upper Fungal Cavern' : 'Deep Echo Cavern';
              const zRel = nz - this.surfaceZ;
              this.alerts.unshift({
                id: `cavern-breach-${layer}-${this.tickCount}`,
                tick: this.tickCount,
                severity: 'warn',
                text: `Cavern Breached! (${layerName} at Z${zRel})`,
                x: nx,
                y: ny,
                z: nz,
              });
              this.needsMoodManager.setAutoPauseModal({
                hook: 'CAVERN_BREACHED',
                title: 'Cavern Breached!',
                detail: `Miners have broken into the ${layerName} at (${nx}, ${ny}, Z${zRel}).`,
                x: nx,
                y: ny,
                z: nz,
              });
              this.paused = true;
              this.pauseReason = 'Cavern Breached!';
              this.metaDirty = true;
            }
            breached = true;
          }
        }
      }
    }
    return breached;
  }

  private floodRevealCavern(startX: number, startY: number, startZ: number): void {
    const sliceTiles = MAP_WIDTH * MAP_HEIGHT;
    const totalTiles = sliceTiles * MAP_DEPTH;
    const visited = new Uint8Array(totalTiles);
    const startIdx = this.grid.index(startX, startY, startZ);
    const queue: number[] = [startIdx];
    visited[startIdx] = 1;
    let head = 0;

    while (head < queue.length) {
      const curIdx = queue[head++];
      const cz = Math.floor(curIdx / sliceTiles);
      const rem = curIdx % sliceTiles;
      const cy = Math.floor(rem / MAP_WIDTH);
      const cx = rem % MAP_WIDTH;

      if ((this.grid.flags[curIdx] & TileFlag.REVEALED) === 0) {
        this.grid.flags[curIdx] |= TileFlag.REVEALED;
        this.markTileDirty(cx, cy, cz);
      }

      for (let dz = -1; dz <= 1; dz++) {
        const nz = cz + dz;
        if (nz < 0 || nz >= 36) continue;
        for (let dy = -1; dy <= 1; dy++) {
          const ny = cy + dy;
          for (let dx = -1; dx <= 1; dx++) {
            if (dx === 0 && dy === 0 && dz === 0) continue;
            const nx = cx + dx;
            if (!this.grid.inBounds(nx, ny, nz)) continue;
            const nIdx = this.grid.index(nx, ny, nz);
            if ((this.grid.flags[nIdx] & TileFlag.REVEALED) === 0) {
              this.grid.flags[nIdx] |= TileFlag.REVEALED;
              this.markTileDirty(nx, ny, nz);
            }
            if (
              visited[nIdx] === 0 &&
              this.grid.shape[nIdx] !== TileShape.WALL
            ) {
              visited[nIdx] = 1;
              queue.push(nIdx);
            }
          }
        }
      }
    }
  }
}
