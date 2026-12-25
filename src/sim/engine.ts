import {
  CHUNK_SIZE,
  CHUNK_TILES,
  CHUNKS_PER_AXIS,
  DAYS_PER_MONTH,
  DesignationType,
  ENTITY_RECORD_BYTES,
  FULL_CHUNK_BYTES,
  MAP_DEPTH,
  MAP_HEIGHT,
  MAP_WIDTH,
  MATERIAL_NAMES,
  MONTH_NAMES,
  MONTHS_PER_YEAR,
  MaterialId,
  PROTOCOL_VERSION,
  SEASON_NAMES,
  SHAPE_NAMES,
  SPARSE_CELL_BYTES,
  SpriteId,
  TICKS_PER_DAY,
  TileFlag,
  TileShape,
  packVisualTileCode,
} from '../shared/constants';
import {
  ChunkDiffMode,
  type DirtyChunkDiff,
  type EntityDelta,
  type SimCommand,
  type WorkerOutMessage,
  writeEntityRecord,
} from '../shared/protocol';
import { Mulberry32 } from '../shared/rng';
import type {
  EntityMetaEntry,
  InspectedTarget,
  SimSpeed,
  TileRect,
  UiAlert,
  UiSnapshot,
} from '../shared/types';
import { WorldGrid } from './world/WorldGrid';

interface SettlerEntity {
  id: number;
  name: string;
  role: string;
  sprite: number;
  x: number;
  y: number;
  z: number;
  xFp: number;
  yFp: number;
  facing: number;
  hpPct: number;
  thirst: number;
  hunger: number;
  rest: number;
  task: string;
  badge: number;
  targetX: number;
  targetY: number;
  targetZ: number;
  workProgress: number;
  pauseTicks: number;
}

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
  private rng = new Mulberry32(1337);
  private seed = 1337;
  private tickCount = 0;
  private speed: SimSpeed = 1;
  private paused = false;
  private pauseReason: string | null = null;
  private surfaceZ = 3;
  private minZ = 0;
  private maxZ = 4;
  private activeZ = 3;

  private entities: SettlerEntity[] = [];
  private metaDirty = true;
  private inspectedEntityId: number | null = null;
  private inspectedTile: { x: number; y: number; z: number } | null = null;

  private alerts: UiAlert[] = [];
  private foodCount = 42;
  private drinkCount = 60;
  private designatedDigCount = 0;

  private dirtyFullSlices = new Set<number>();
  private dirtyCells = new Map<string, Set<number>>();

  private lastTickMs = 0;
  private avgTickMs = 0;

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

  initWorld(seed: number, _scenario: 'm0_diorama' | 'fortress'): WorkerOutMessage[] {
    this.seed = seed | 0;
    this.rng = new Mulberry32(this.seed);
    this.tickCount = 0;
    this.speed = 1;
    this.paused = false;
    this.pauseReason = null;
    this.surfaceZ = 3;
    this.minZ = 0;
    this.maxZ = 4;
    this.activeZ = 3;
    this.foodCount = 42;
    this.drinkCount = 60;
    this.designatedDigCount = 0;
    this.inspectedEntityId = null;
    this.inspectedTile = null;
    this.dirtyFullSlices.clear();
    this.dirtyCells.clear();

    this.grid.clear();
    this.buildM0Diorama();
    this.spawnInitialSettlers();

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

    // Send initial visible slice (surfaceZ and surfaceZ - 1) plus all diorama slices
    for (let z = this.minZ; z <= this.maxZ; z++) {
      this.dirtyFullSlices.add(z);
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

  private spawnInitialSettlers(): void {
    this.entities = SETTLER_ROSTER.map((entry, idx) => ({
      id: idx + 1,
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
    }));
    this.metaDirty = true;
  }

  handleCommand(cmd: SimCommand): WorkerOutMessage[] {
    switch (cmd.type) {
      case 'INIT_WORLD':
        return this.initWorld(cmd.seed, cmd.scenario);

      case 'SET_SPEED': {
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
          this.dirtyFullSlices.add(this.activeZ);
          if (this.activeZ - 1 >= this.minZ) {
            this.dirtyFullSlices.add(this.activeZ - 1);
          }
        }
        return [this.flushFrameDelta(true)];
      }

      case 'ISSUE_DESIGNATION': {
        this.applyDesignation(cmd.tool, cmd.rect, cmd.z, cmd.subTool);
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

      case 'REQUEST_SAVE': {
        const payload = JSON.stringify({
          version: 1,
          seed: this.seed,
          tick: this.tickCount,
          activeZ: this.activeZ,
          surfaceZ: this.surfaceZ,
        });
        const bytes = new TextEncoder().encode(payload);
        return [
          {
            type: 'SAVE_EXPORT',
            slotId: cmd.slotId,
            compressedBuffer: bytes.buffer,
          },
        ];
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

  stepSingleTick(): void {
    const t0 = performance.now();
    this.tickCount += 1;

    for (const settler of this.entities) {
      this.updateSettler(settler);
    }

    // Periodic food/drink/needs drift
    if (this.tickCount % 60 === 0) {
      for (const s of this.entities) {
        s.thirst = Math.min(2500, s.thirst + 60);
        s.hunger = Math.min(4000, s.hunger + 40);
        s.rest = Math.min(5000, s.rest + 35);
      }
    }

    const elapsed = performance.now() - t0;
    this.lastTickMs = Number(elapsed.toFixed(3));
    this.avgTickMs =
      this.tickCount === 1
        ? this.lastTickMs
        : Number((this.avgTickMs * 0.9 + this.lastTickMs * 0.1).toFixed(3));
  }

  private updateSettler(s: SettlerEntity): void {
    if (s.pauseTicks > 0) {
      s.pauseTicks -= 1;
      s.badge = SpriteId.BADGE_IDLE;
      return;
    }

    // Check if there is a dig designation near this settler on their z-level
    if (this.designatedDigCount > 0) {
      const target = this.findNearestDigAdjacent(s.x, s.y, s.z);
      if (target) {
        s.badge = SpriteId.BADGE_PICK;
        if (s.x === target.standX && s.y === target.standY && s.z === target.z) {
          s.task = `Mining (${target.digX}, ${target.digY})`;
          s.workProgress += 1;
          if (s.workProgress >= 5) {
            this.completeDigTile(target.digX, target.digY, target.z);
            s.workProgress = 0;
          }
          return;
        }
        s.task = `Heading to dig (${target.digX}, ${target.digY})`;
        this.stepTowards(s, target.standX, target.standY);
        return;
      }
    }

    // Patrol / wander around walkable tiles
    s.badge = 0;
    s.task = s.z === this.surfaceZ ? 'Patrolling outpost' : `Tending Z${s.z - this.surfaceZ}`;
    if (s.x === s.targetX && s.y === s.targetY) {
      s.pauseTicks = this.rng.nextInt(4, 14);
      const nx = Math.max(38, Math.min(58, s.x + this.rng.nextInt(-4, 4)));
      const ny = Math.max(40, Math.min(54, s.y + this.rng.nextInt(-4, 4)));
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
    if (!this.grid.inBounds(x, y, z)) return false;
    const shape = this.grid.shape[this.grid.index(x, y, z)];
    return (
      shape === TileShape.FLOOR ||
      shape === TileShape.CONSTRUCTED_FLOOR ||
      shape === TileShape.RAMP ||
      shape === TileShape.STAIR_UP ||
      shape === TileShape.STAIR_DOWN ||
      shape === TileShape.STAIR_UP_DOWN ||
      shape === TileShape.RIVER_FORD
    );
  }

  private findNearestDigAdjacent(
    sx: number,
    sy: number,
    sz: number
  ): { digX: number; digY: number; standX: number; standY: number; z: number } | null {
    let best: { digX: number; digY: number; standX: number; standY: number; z: number; dist: number } | null = null;
    for (let y = 1; y < MAP_HEIGHT - 1; y++) {
      for (let x = 1; x < MAP_WIDTH - 1; x++) {
        const idx = this.grid.index(x, y, sz);
        if (this.grid.designation[idx] !== DesignationType.MINE) continue;
        // Find adjacent walkable stand tile
        const dirs = [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ];
        for (const [ox, oy] of dirs) {
          const ax = x + ox;
          const ay = y + oy;
          if (!this.isWalkable(ax, ay, sz)) continue;
          const dist = Math.abs(ax - sx) + Math.abs(ay - sy);
          if (!best || dist < best.dist) {
            best = { digX: x, digY: y, standX: ax, standY: ay, z: sz, dist };
          }
        }
      }
    }
    return best;
  }

  private completeDigTile(x: number, y: number, z: number): void {
    const idx = this.grid.index(x, y, z);
    if (this.grid.designation[idx] === DesignationType.NONE) return;
    this.grid.designation[idx] = DesignationType.NONE;
    this.designatedDigCount = Math.max(0, this.designatedDigCount - 1);
    if (this.grid.shape[idx] === TileShape.WALL && this.grid.materialId[idx] !== MaterialId.BEDROCK) {
      this.grid.shape[idx] = TileShape.FLOOR;
      this.grid.overlay[idx] = 0;
    } else if (this.grid.shape[idx] === TileShape.TREE_TRUNK) {
      this.grid.shape[idx] = TileShape.FLOOR;
      this.grid.materialId[idx] = MaterialId.GRASS_TURF;
      this.grid.overlay[idx] = 0;
    } else {
      this.grid.overlay[idx] = 0;
    }
    this.markTileDirty(x, y, z);
  }

  private applyDesignation(
    tool: 'dig' | 'build' | 'zone' | 'stockpile',
    rect: TileRect,
    z: number,
    subTool?: string
  ): void {
    const x0 = Math.max(0, Math.min(MAP_WIDTH - 1, Math.min(rect.x0, rect.x1)));
    const x1 = Math.max(0, Math.min(MAP_WIDTH - 1, Math.max(rect.x0, rect.x1)));
    const y0 = Math.max(0, Math.min(MAP_HEIGHT - 1, Math.min(rect.y0, rect.y1)));
    const y1 = Math.max(0, Math.min(MAP_HEIGHT - 1, Math.max(rect.y0, rect.y1)));
    const targetZ = Math.max(this.minZ, Math.min(this.maxZ, Math.floor(z)));

    let marked = 0;
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const idx = this.grid.index(x, y, targetZ);
        if (tool === 'dig') {
          if (subTool === 'cancel') {
            if (this.grid.designation[idx] !== DesignationType.NONE) {
              this.grid.designation[idx] = DesignationType.NONE;
              this.grid.overlay[idx] = 0;
              this.designatedDigCount = Math.max(0, this.designatedDigCount - 1);
              this.markTileDirty(x, y, targetZ);
            }
          } else if (
            (this.grid.shape[idx] === TileShape.WALL &&
              this.grid.materialId[idx] !== MaterialId.BEDROCK) ||
            this.grid.shape[idx] === TileShape.TREE_TRUNK
          ) {
            if (this.grid.designation[idx] === DesignationType.NONE) {
              this.designatedDigCount += 1;
            }
            this.grid.designation[idx] = DesignationType.MINE;
            this.grid.overlay[idx] = SpriteId.DESIGNATION_DIG;
            this.markTileDirty(x, y, targetZ);
            marked += 1;
          }
        } else if (tool === 'stockpile' && this.isWalkable(x, y, targetZ)) {
          this.grid.overlay[idx] = SpriteId.STOCKPILE_STONE;
          this.markTileDirty(x, y, targetZ);
          marked += 1;
        }
      }
    }

    if (marked > 0) {
      this.alerts = [
        {
          id: `desig-${this.tickCount}-${marked}`,
          tick: this.tickCount,
          severity: 'info',
          text: `${tool.toUpperCase()} designated (${marked} tiles) at Z${targetZ - this.surfaceZ}`,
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
      (e) => e.z === tz && Math.abs(e.x - tx) <= 0 && Math.abs(e.y - ty) <= 0
    );
    if (entity) {
      this.inspectedEntityId = entity.id;
      this.inspectedTile = null;
      return;
    }

    this.inspectedEntityId = null;
    this.inspectedTile = { x: tx, y: ty, z: tz };
  }

  private applyContextAction(
    actionId: string,
    x: number,
    y: number,
    z: number,
    _entityId?: number
  ): void {
    if (actionId === 'cancel_designation') {
      this.applyDesignation('dig', { x0: x, y0: y, x1: x, y1: y }, z, 'cancel');
    } else if (actionId === 'inspect') {
      this.inspectAt(x, y, z);
    }
  }

  private markTileDirty(x: number, y: number, z: number): void {
    if (this.dirtyFullSlices.has(z)) return;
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
          moodLabel: 'Steady',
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
      if (flags & TileFlag.CONSTRUCTED) flagNames.push('Constructed');

      return {
        kind: 'tile',
        x,
        y,
        z,
        shapeName: SHAPE_NAMES[shape] ?? `Shape ${shape}`,
        materialName: MATERIAL_NAMES[mat] ?? `Material ${mat}`,
        flagsLabel: flagNames.length > 0 ? flagNames.join(' · ') : 'Subterranean',
        designationLabel: desig === DesignationType.MINE ? 'Mine Queued' : 'None',
        overlayLabel: overlay > 0 ? `Overlay #${overlay}` : 'None',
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
              const idx = this.grid.index(baseX + lx, baseY + ly, z);
              matView[localIdx] = packVisualTileCode(
                this.grid.shape[idx],
                this.grid.materialId[idx]
              );
              flagsView[localIdx] = this.grid.flags[idx];
              overlayView[localIdx] = this.grid.overlay[idx];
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
        const idx = this.grid.index(baseX + lx, baseY + ly, z);
        const off = i * SPARSE_CELL_BYTES;
        view.setUint16(off + 0, localIdx, true);
        view.setUint16(
          off + 2,
          packVisualTileCode(this.grid.shape[idx], this.grid.materialId[idx]),
          true
        );
        view.setUint8(off + 4, this.grid.flags[idx]);
        view.setUint8(off + 5, 0);
        view.setUint16(off + 6, this.grid.overlay[idx], true);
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

    const recordsBuffer = new ArrayBuffer(this.entities.length * ENTITY_RECORD_BYTES);
    const recordsView = new DataView(recordsBuffer);
    let idleCount = 0;
    this.entities.forEach((e, idx) => {
      if (e.badge === SpriteId.BADGE_IDLE) idleCount += 1;
      writeEntityRecord(recordsView, idx, {
        id: e.id,
        sprite: e.sprite,
        xFp: e.xFp,
        yFp: e.yFp,
        z: e.z,
        kind: 1,
        facing: e.facing,
        selected: this.inspectedEntityId === e.id,
        hostile: false,
        hpPct: e.hpPct,
        status: e.badge === SpriteId.BADGE_IDLE ? 1 : 0,
        badge: e.badge,
      });
    });

    const removedIdsBuffer = new ArrayBuffer(0);
    let metaUpserts: EntityMetaEntry[] | undefined;
    if (this.metaDirty) {
      metaUpserts = this.entities.map((e) => ({
        id: e.id,
        name: e.name,
        role: e.role,
        kind: 1,
      }));
      this.metaDirty = false;
    }

    const entities: EntityDelta = {
      count: this.entities.length,
      recordsBuffer,
      removedIdsBuffer,
      metaUpserts,
    };

    const snapshot: UiSnapshot | undefined = includeSnapshot
      ? {
          tick: this.tickCount,
          calendarLabel: this.formatCalendarLabel(),
          speed: this.speed,
          paused: this.paused,
          pauseReason: this.pauseReason,
          activeZ: this.activeZ,
          surfaceZ: this.surfaceZ,
          minZ: this.minZ,
          maxZ: this.maxZ,
          population: this.entities.length,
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
}
