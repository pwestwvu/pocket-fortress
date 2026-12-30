import {
  DesignationType,
  type DesignationTypeValue,
  FUEL_MATERIALS,
  GEM_MATERIALS,
  ItemKind,
  LaborId,
  type LaborIdValue,
  MAP_DEPTH,
  MAP_HEIGHT,
  MAP_WIDTH,
  MaterialId,
  ORE_MATERIALS,
  OVERLAY_DESIGNATION_BASE,
  SHRUB_MATERIALS,
  SLICE_TILES,
  SOIL_MATERIALS,
  SpriteId,
  StockpileCategory,
  TileFlag,
  TileShape,
  packOverlay,
} from '../../shared/constants';
import type { Mulberry32 } from '../../shared/rng';
import type { DesignationPriority, UiAlert } from '../../shared/types';
import type { ItemStore } from '../items/itemStore';
import type { LaborManager } from '../labors/laborManager';
import { findPath3D } from '../path/astar3d';
import type { Coord3D, RegionGraph } from '../path/regionGraph';
import type { RoomManager } from '../rooms/roomManager';
import type { StockpileManager } from '../stockpiles/stockpileManager';
import type { WorldGrid } from '../world/WorldGrid';
import {
  type FallableEntity,
  type MarkDirtyFn,
  applyFalling,
  checkStructuralCollapse,
  isWalkable,
  recomputeLightColumn,
} from '../world/geometry';

export type JobStage =
  | 'queued'
  | 'prefilter'
  | 'reserved'
  | 'fetching'
  | 'working'
  | 'completed'
  | 'aborted';

export interface SimJob {
  id: number;
  kind: 'designation' | 'haul';
  designationType: DesignationTypeValue;
  laborId: LaborIdValue;
  label: string;
  stage: JobStage;
  priority: DesignationPriority;
  x: number;
  y: number;
  z: number;
  standX: number;
  standY: number;
  standZ: number;
  itemId?: number;
  destX?: number;
  destY?: number;
  destZ?: number;
  destTileIdx?: number;
  destContainerId?: number;
  assignedUnitId?: number;
  retryAfterTick: number;
  workProgress: number;
  workRequired: number;
  createdAtTick: number;
  pickedUp?: boolean;
}

export interface JobWorkerEntity extends FallableEntity {
  facing: number;
  badge: number;
  activeJobId?: number;
  carriedItemId?: number;
  path?: Coord3D[];
}

export function resolveDesignationType(subTool?: string): DesignationTypeValue {
  switch (subTool) {
    case 'channel':
      return DesignationType.CHANNEL;
    case 'ramp':
      return DesignationType.RAMP;
    case 'stair_up':
      return DesignationType.STAIR_UP;
    case 'stair_down':
      return DesignationType.STAIR_DOWN;
    case 'stair':
    case 'stair_up_down':
      return DesignationType.STAIR_UP_DOWN;
    case 'remove_stair_ramp':
      return DesignationType.REMOVE_STAIR_RAMP;
    case 'chop':
      return DesignationType.CHOP;
    case 'gather':
      return DesignationType.GATHER;
    case 'smooth':
      return DesignationType.SMOOTH;
    case 'engrave':
      return DesignationType.ENGRAVE;
    case 'carve_slit':
      return DesignationType.CARVE_SLIT;
    case 'remove_construction':
      return DesignationType.REMOVE_CONSTRUCTION;
    case 'forbid':
      return DesignationType.FORBID;
    case 'dump':
      return DesignationType.DUMP;
    case 'melt':
      return DesignationType.MELT;
    default:
      return DesignationType.MINE;
  }
}

export function laborForDesignation(desig: DesignationTypeValue): LaborIdValue {
  switch (desig) {
    case DesignationType.CHOP:
      return LaborId.WOODCUTTING;
    case DesignationType.GATHER:
      return LaborId.HERBALISM;
    case DesignationType.SMOOTH:
    case DesignationType.ENGRAVE:
    case DesignationType.CARVE_SLIT:
      return LaborId.STONE_DETAILING;
    case DesignationType.REMOVE_CONSTRUCTION:
      return LaborId.CONSTRUCTION;
    default:
      return LaborId.MINING;
  }
}

export function canDesignateTile(
  grid: WorldGrid,
  x: number,
  y: number,
  z: number,
  desig: DesignationTypeValue
): boolean {
  if (!grid.inBounds(x, y, z)) return false;
  const idx = grid.index(x, y, z);
  const shape = grid.shape[idx];
  const mat = grid.materialId[idx];
  const flags = grid.flags[idx];

  switch (desig) {
    case DesignationType.MINE:
      return (
        (shape === TileShape.WALL && mat !== MaterialId.BEDROCK) ||
        shape === TileShape.TREE_TRUNK
      );
    case DesignationType.CHANNEL:
      return (
        (shape === TileShape.FLOOR || shape === TileShape.WALL) &&
        mat !== MaterialId.BEDROCK
      );
    case DesignationType.RAMP:
      return shape === TileShape.WALL && mat !== MaterialId.BEDROCK;
    case DesignationType.STAIR_UP:
    case DesignationType.STAIR_DOWN:
    case DesignationType.STAIR_UP_DOWN:
      return (
        (shape === TileShape.WALL || shape === TileShape.FLOOR) &&
        mat !== MaterialId.BEDROCK
      );
    case DesignationType.REMOVE_STAIR_RAMP:
      return (
        shape === TileShape.RAMP ||
        shape === TileShape.STAIR_UP ||
        shape === TileShape.STAIR_DOWN ||
        shape === TileShape.STAIR_UP_DOWN
      );
    case DesignationType.CHOP:
      return shape === TileShape.TREE_TRUNK;
    case DesignationType.GATHER:
      return (
        (SHRUB_MATERIALS as readonly number[]).includes(mat) ||
        grid.overlay[idx] === SpriteId.SHRUB_BERRY
      );
    case DesignationType.SMOOTH:
      return (
        (shape === TileShape.WALL || shape === TileShape.FLOOR) &&
        mat !== MaterialId.BEDROCK &&
        (flags & TileFlag.SMOOTHED) === 0
      );
    case DesignationType.ENGRAVE:
      return (
        (shape === TileShape.WALL || shape === TileShape.FLOOR) &&
        mat !== MaterialId.BEDROCK &&
        (flags & TileFlag.SMOOTHED) !== 0 &&
        (flags & TileFlag.ENGRAVED) === 0
      );
    case DesignationType.CARVE_SLIT:
      return shape === TileShape.WALL && mat !== MaterialId.BEDROCK;
    case DesignationType.REMOVE_CONSTRUCTION:
      return (flags & TileFlag.CONSTRUCTED) !== 0;
    case DesignationType.FORBID:
      return true;
    default:
      return false;
  }
}

export class JobManager {
  private nextJobId = 1;
  private jobs = new Map<number, SimJob>();
  private tileToJobId = new Map<number, number>();

  clear(): void {
    this.nextJobId = 1;
    this.jobs.clear();
    this.tileToJobId.clear();
  }

  getJobs(): SimJob[] {
    return Array.from(this.jobs.values());
  }

  getJob(id: number): SimJob | undefined {
    return this.jobs.get(id);
  }

  getActiveJobsCount(): number {
    return this.jobs.size;
  }

  getDemandByLabor(): Partial<Record<LaborIdValue, number>> {
    const demand: Partial<Record<LaborIdValue, number>> = {};
    for (const job of this.jobs.values()) {
      demand[job.laborId] = (demand[job.laborId] ?? 0) + 1;
    }
    return demand;
  }

  getPriorityAt(grid: WorldGrid, x: number, y: number, z: number): number {
    const idx = grid.index(x, y, z);
    const jId = this.tileToJobId.get(idx);
    if (jId === undefined) return 4;
    return this.jobs.get(jId)?.priority ?? 4;
  }

  setTilePriority(x: number, y: number, z: number, priority: DesignationPriority): boolean {
    const idx = z * MAP_WIDTH * MAP_HEIGHT + y * MAP_WIDTH + x;
    const jId = this.tileToJobId.get(idx);
    if (jId === undefined) return false;
    const job = this.jobs.get(jId);
    if (!job) return false;
    job.priority = priority;
    return true;
  }

  enqueueDesignation(
    grid: WorldGrid,
    x: number,
    y: number,
    z: number,
    desig: DesignationTypeValue,
    priority: DesignationPriority,
    tick: number,
    markDirty?: MarkDirtyFn
  ): SimJob | null {
    if (!canDesignateTile(grid, x, y, z, desig)) return null;
    const idx = grid.index(x, y, z);

    // Cancel any existing designation job on this tile
    const existingId = this.tileToJobId.get(idx);
    if (existingId !== undefined) {
      const existing = this.jobs.get(existingId);
      if (existing) {
        existing.designationType = desig;
        existing.laborId = laborForDesignation(desig);
        existing.priority = priority;
        grid.designation[idx] = desig;
        grid.overlay[idx] = packOverlay(
          OVERLAY_DESIGNATION_BASE + desig,
          false,
          false,
          priority
        );
        markDirty?.(x, y, z);
        return existing;
      }
    }

    grid.designation[idx] = desig;
    grid.overlay[idx] = packOverlay(
      OVERLAY_DESIGNATION_BASE + desig,
      false,
      false,
      priority
    );
    markDirty?.(x, y, z);

    const job: SimJob = {
      id: this.nextJobId++,
      kind: 'designation',
      designationType: desig,
      laborId: laborForDesignation(desig),
      label: `Desig #${desig}`,
      stage: 'queued',
      priority,
      x,
      y,
      z,
      standX: x,
      standY: y,
      standZ: z,
      retryAfterTick: 0,
      workProgress: 0,
      workRequired: desig === DesignationType.ENGRAVE ? 8 : 5,
      createdAtTick: tick,
    };
    this.jobs.set(job.id, job);
    this.tileToJobId.set(idx, job.id);
    return job;
  }

  cancelDesignationAt(
    grid: WorldGrid,
    x: number,
    y: number,
    z: number,
    itemStore: ItemStore,
    stockpileManager: StockpileManager,
    workers: JobWorkerEntity[],
    tick: number,
    markDirty?: MarkDirtyFn
  ): boolean {
    if (!grid.inBounds(x, y, z)) return false;
    const idx = grid.index(x, y, z);
    const hadDesig = grid.designation[idx] !== DesignationType.NONE;
    grid.designation[idx] = DesignationType.NONE;
    grid.overlay[idx] = 0;

    const jobId = this.tileToJobId.get(idx);
    if (jobId !== undefined) {
      const job = this.jobs.get(jobId);
      if (job) {
        this.abortJob(job, itemStore, stockpileManager, workers, tick, true);
      }
      this.tileToJobId.delete(idx);
    }

    if (hadDesig) {
      markDirty?.(x, y, z);
    }
    return hadDesig;
  }

  abortJob(
    job: SimJob,
    itemStore: ItemStore,
    stockpileManager: StockpileManager,
    workers: JobWorkerEntity[],
    nowTick: number,
    removeCompletely = false
  ): void {
    job.stage = 'aborted';

    // Atomic release of item and stockpile slot locks
    itemStore.releaseAllByJob(job.id);
    stockpileManager.releaseSlotByJob(job.id);

    if (job.assignedUnitId !== undefined) {
      const worker = workers.find((w) => w.id === job.assignedUnitId);
      if (worker) {
        if (worker.carriedItemId !== undefined) {
          itemStore.moveItem(worker.carriedItemId, worker.x, worker.y, worker.z);
          worker.carriedItemId = undefined;
        }
        worker.activeJobId = undefined;
        worker.path = undefined;
        worker.badge = 0;
      }
    }

    job.assignedUnitId = undefined;
    job.pickedUp = false;

    if (removeCompletely) {
      this.jobs.delete(job.id);
      if (job.kind === 'designation') {
        const idx = job.z * MAP_WIDTH * MAP_HEIGHT + job.y * MAP_WIDTH + job.x;
        if (this.tileToJobId.get(idx) === job.id) {
          this.tileToJobId.delete(idx);
        }
      }
    } else {
      job.stage = 'queued';
      job.retryAfterTick = nowTick + 30;
    }
  }

  generateHaulingJobs(
    grid: WorldGrid,
    itemStore: ItemStore,
    stockpileManager: StockpileManager,
    tick: number,
    roomManager?: RoomManager
  ): void {
    const tombZones = roomManager
      ? roomManager.getZones().filter((z) => z.kind === 'tomb')
      : [];
    if (stockpileManager.getZones().length === 0 && tombZones.length === 0) return;

    const existingHaulItemIds = new Set<number>();
    for (const job of this.jobs.values()) {
      if (job.kind === 'haul' && job.itemId !== undefined) {
        existingHaulItemIds.add(job.itemId);
      }
    }

    for (const item of itemStore.getAllItems()) {
      if (item.forbidden || item.reservedByJobId !== undefined) continue;
      if (existingHaulItemIds.has(item.id)) continue;

      if (
        item.kind === ItemKind.CORPSE &&
        item.deceasedUnitId !== undefined &&
        tombZones.length > 0
      ) {
        if (roomManager?.getZoneAt(item.x, item.y, item.z)?.kind === 'tomb') {
          continue;
        }
        let tombDest: { x: number; y: number; z: number; tileIdx: number } | null = null;
        for (const tz of tombZones) {
          for (const tIdx of tz.tiles) {
            const rem = tIdx % SLICE_TILES;
            const ty = Math.floor(rem / MAP_WIDTH);
            const tx = rem % MAP_WIDTH;
            if (isWalkable(grid, tx, ty, tz.z)) {
              tombDest = { x: tx, y: ty, z: tz.z, tileIdx: tIdx };
              break;
            }
          }
          if (tombDest) break;
        }
        if (tombDest) {
          const job: SimJob = {
            id: this.nextJobId++,
            kind: 'haul',
            designationType: DesignationType.NONE,
            laborId: LaborId.BURIAL_REFUSE,
            label: `Bury ${item.label}`,
            stage: 'queued',
            priority: 4,
            x: item.x,
            y: item.y,
            z: item.z,
            standX: item.x,
            standY: item.y,
            standZ: item.z,
            itemId: item.id,
            destX: tombDest.x,
            destY: tombDest.y,
            destZ: tombDest.z,
            destTileIdx: tombDest.tileIdx,
            retryAfterTick: 0,
            workProgress: 0,
            workRequired: 1,
            createdAtTick: tick,
          };
          this.jobs.set(job.id, job);
          existingHaulItemIds.add(item.id);
          continue;
        }
      }

      if (stockpileManager.isItemStoredInMatchingZone(itemStore, item)) continue;

      const dest = stockpileManager.findDestinationForItem(grid, itemStore, item);
      if (!dest) continue;

      const laborId: LaborIdValue =
        item.kind === ItemKind.REFUSE || item.kind === ItemKind.CORPSE
          ? LaborId.BURIAL_REFUSE
          : item.kind === ItemKind.BOULDER ||
              item.kind === ItemKind.LOG ||
              item.kind === ItemKind.ORE
            ? LaborId.HAUL_HEAVY
            : LaborId.HAUL_GOODS;

      const job: SimJob = {
        id: this.nextJobId++,
        kind: 'haul',
        designationType: DesignationType.NONE,
        laborId,
        label: `Haul ${item.label}`,
        stage: 'queued',
        priority: 4,
        x: item.x,
        y: item.y,
        z: item.z,
        standX: item.x,
        standY: item.y,
        standZ: item.z,
        itemId: item.id,
        destX: dest.x,
        destY: dest.y,
        destZ: dest.z,
        destTileIdx: dest.tileIdx,
        destContainerId: dest.containerId,
        retryAfterTick: 0,
        workProgress: 0,
        workRequired: 1,
        createdAtTick: tick,
      };
      this.jobs.set(job.id, job);
      existingHaulItemIds.add(item.id);
    }
  }

  private findAccessTile(
    grid: WorldGrid,
    regionGraph: RegionGraph,
    worker: JobWorkerEntity,
    tx: number,
    ty: number,
    tz: number
  ): Coord3D | null {
    if (isWalkable(grid, tx, ty, tz) && regionGraph.areConnected(grid, worker.x, worker.y, worker.z, tx, ty, tz)) {
      return { x: tx, y: ty, z: tz };
    }

    const dirs: ReadonlyArray<[number, number]> = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ];
    let best: Coord3D | null = null;
    let bestDist = Infinity;
    for (const [dx, dy] of dirs) {
      const ax = tx + dx;
      const ay = ty + dy;
      if (!isWalkable(grid, ax, ay, tz)) continue;
      if (!regionGraph.areConnected(grid, worker.x, worker.y, worker.z, ax, ay, tz)) {
        continue;
      }
      const d = Math.abs(ax - worker.x) + Math.abs(ay - worker.y);
      if (d < bestDist) {
        bestDist = d;
        best = { x: ax, y: ay, z: tz };
      }
    }
    return best;
  }

  assignNextJobForWorker(
    grid: WorldGrid,
    worker: JobWorkerEntity,
    regionGraph: RegionGraph,
    itemStore: ItemStore,
    stockpileManager: StockpileManager,
    laborManager: LaborManager,
    occupiedSet: Set<number>,
    tick: number
  ): SimJob | null {
    const candidates = Array.from(this.jobs.values())
      .filter(
        (j) =>
          j.stage === 'queued' &&
          j.assignedUnitId === undefined &&
          tick >= j.retryAfterTick &&
          laborManager.isLaborEnabled(worker.id, j.laborId)
      )
      .sort((a, b) => {
        if (a.priority !== b.priority) return a.priority - b.priority;
        const da =
          Math.abs(a.x - worker.x) +
          Math.abs(a.y - worker.y) +
          Math.abs(a.z - worker.z) * 4;
        const db =
          Math.abs(b.x - worker.x) +
          Math.abs(b.y - worker.y) +
          Math.abs(b.z - worker.z) * 4;
        return da - db || b.createdAtTick - a.createdAtTick;
      });

    for (const job of candidates) {
      // Stage 2: REACHABILITY_PREFILTER (O(1) regionId check)
      job.stage = 'prefilter';

      if (job.kind === 'haul' && job.itemId !== undefined) {
        const item = itemStore.getItem(job.itemId);
        if (!item || item.forbidden || item.reservedByJobId !== undefined) {
          this.jobs.delete(job.id);
          continue;
        }
        if (
          !regionGraph.areConnected(
            grid,
            worker.x,
            worker.y,
            worker.z,
            item.x,
            item.y,
            item.z
          )
        ) {
          job.stage = 'queued';
          continue;
        }
        const dest = stockpileManager.findDestinationForItem(
          grid,
          itemStore,
          item,
          regionGraph,
          { x: item.x, y: item.y, z: item.z }
        );
        if (!dest) {
          job.stage = 'queued';
          continue;
        }

        // Stage 3: RESERVED
        if (!itemStore.reserveItem(item.id, job.id)) {
          job.stage = 'queued';
          continue;
        }
        if (!stockpileManager.reserveSlot(dest.tileIdx, job.id)) {
          itemStore.releaseItem(item.id, job.id);
          job.stage = 'queued';
          continue;
        }

        job.destX = dest.x;
        job.destY = dest.y;
        job.destZ = dest.z;
        job.destTileIdx = dest.tileIdx;
        job.destContainerId = dest.containerId;
        job.standX = item.x;
        job.standY = item.y;
        job.standZ = item.z;
        job.assignedUnitId = worker.id;
        job.stage = 'fetching';
        worker.activeJobId = job.id;
        worker.path =
          findPath3D(
            grid,
            { x: worker.x, y: worker.y, z: worker.z },
            { x: item.x, y: item.y, z: item.z },
            occupiedSet
          ) ?? undefined;

        if (!worker.path) {
          this.abortJob(job, itemStore, stockpileManager, [worker], tick, false);
          continue;
        }
        return job;
      }

      // Designation job
      const idx = grid.index(job.x, job.y, job.z);
      if (grid.designation[idx] === DesignationType.NONE) {
        this.jobs.delete(job.id);
        this.tileToJobId.delete(idx);
        continue;
      }
      if ((grid.flags[idx] & TileFlag.FORBIDDEN) !== 0) {
        job.stage = 'queued';
        continue;
      }

      const access = this.findAccessTile(
        grid,
        regionGraph,
        worker,
        job.x,
        job.y,
        job.z
      );
      if (!access) {
        job.stage = 'queued';
        continue;
      }

      // Stage 3: RESERVED
      job.stage = 'reserved';
      job.standX = access.x;
      job.standY = access.y;
      job.standZ = access.z;
      job.assignedUnitId = worker.id;
      worker.activeJobId = job.id;

      const path = findPath3D(
        grid,
        { x: worker.x, y: worker.y, z: worker.z },
        access,
        occupiedSet
      );
      if (!path) {
        this.abortJob(job, itemStore, stockpileManager, [worker], tick, false);
        continue;
      }

      worker.path = path;
      job.stage = path.length === 0 ? 'working' : 'fetching';
      return job;
    }

    return null;
  }

  stepWorkerJob(
    grid: WorldGrid,
    worker: JobWorkerEntity,
    job: SimJob,
    regionGraph: RegionGraph,
    itemStore: ItemStore,
    stockpileManager: StockpileManager,
    laborManager: LaborManager,
    entities: JobWorkerEntity[],
    occupiedSet: Set<number>,
    alerts: UiAlert[],
    rng: Mulberry32,
    tick: number,
    markDirty?: MarkDirtyFn,
    onDesignationCompleted?: (x: number, y: number, z: number) => void
  ): void {
    // Check if labor was locked off mid-job
    if (!laborManager.isLaborEnabled(worker.id, job.laborId)) {
      this.abortJob(job, itemStore, stockpileManager, entities, tick, false);
      return;
    }

    if (job.kind === 'haul') {
      this.stepHaulJob(
        grid,
        worker,
        job,
        itemStore,
        stockpileManager,
        entities,
        occupiedSet,
        tick,
        markDirty
      );
      return;
    }

    // Designation job
    const idx = grid.index(job.x, job.y, job.z);
    if (grid.designation[idx] === DesignationType.NONE) {
      this.abortJob(job, itemStore, stockpileManager, entities, tick, true);
      return;
    }

    worker.badge = SpriteId.BADGE_PICK;

    if (worker.x !== job.standX || worker.y !== job.standY || worker.z !== job.standZ) {
      job.stage = 'fetching';
      if (!worker.path || worker.path.length === 0) {
        worker.path =
          findPath3D(
            grid,
            { x: worker.x, y: worker.y, z: worker.z },
            { x: job.standX, y: job.standY, z: job.standZ },
            occupiedSet
          ) ?? undefined;
        if (!worker.path) {
          this.abortJob(job, itemStore, stockpileManager, entities, tick, false);
          return;
        }
      }
      const nextStep = worker.path.shift();
      if (nextStep && isWalkable(grid, nextStep.x, nextStep.y, nextStep.z)) {
        const dx = Math.sign(nextStep.x - worker.x);
        const dy = Math.sign(nextStep.y - worker.y);
        if (dx !== 0) worker.facing = dx > 0 ? 1 : 3;
        else if (dy !== 0) worker.facing = dy > 0 ? 2 : 0;
        worker.x = nextStep.x;
        worker.y = nextStep.y;
        worker.z = nextStep.z;
        worker.xFp = worker.x * 256;
        worker.yFp = worker.y * 256;
        worker.task = `Heading to (${job.x}, ${job.y})`;
      } else {
        this.abortJob(job, itemStore, stockpileManager, entities, tick, false);
      }
      return;
    }

    // Stage 5: WORKING
    job.stage = 'working';
    worker.task = `Working (${job.x}, ${job.y})`;
    const skill = laborManager.getSkillLevel(
      worker.id,
      job.laborId === LaborId.WOODCUTTING
        ? 1
        : job.laborId === LaborId.HERBALISM
          ? 11
          : 0
    );
    const workRate = 1 + skill * 0.15;
    job.workProgress += workRate;

    if (job.workProgress >= job.workRequired) {
      // Stage 6: COMPLETED
      job.stage = 'completed';
      this.completeDesignationJob(
        grid,
        job,
        regionGraph,
        itemStore,
        entities,
        alerts,
        rng,
        tick,
        markDirty,
        onDesignationCompleted
      );
      worker.activeJobId = undefined;
      worker.path = undefined;
      worker.badge = 0;
      this.jobs.delete(job.id);
      this.tileToJobId.delete(idx);
    }
  }

  private stepHaulJob(
    grid: WorldGrid,
    worker: JobWorkerEntity,
    job: SimJob,
    itemStore: ItemStore,
    stockpileManager: StockpileManager,
    entities: JobWorkerEntity[],
    occupiedSet: Set<number>,
    tick: number,
    markDirty?: MarkDirtyFn
  ): void {
    const item = job.itemId !== undefined ? itemStore.getItem(job.itemId) : undefined;
    if (!item || item.forbidden) {
      this.abortJob(job, itemStore, stockpileManager, entities, tick, true);
      return;
    }

    worker.badge = SpriteId.BADGE_PICK;

    if (!job.pickedUp) {
      if (worker.x === item.x && worker.y === item.y && worker.z === item.z) {
        job.pickedUp = true;
        worker.carriedItemId = item.id;
        worker.task = `Hauling ${item.label}`;
        if (
          job.destX !== undefined &&
          job.destY !== undefined &&
          job.destZ !== undefined
        ) {
          worker.path =
            findPath3D(
              grid,
              { x: worker.x, y: worker.y, z: worker.z },
              { x: job.destX, y: job.destY, z: job.destZ },
              occupiedSet
            ) ?? undefined;
          if (!worker.path) {
            this.abortJob(job, itemStore, stockpileManager, entities, tick, false);
          }
        }
        return;
      }

      if (!worker.path || worker.path.length === 0) {
        worker.path =
          findPath3D(
            grid,
            { x: worker.x, y: worker.y, z: worker.z },
            { x: item.x, y: item.y, z: item.z },
            occupiedSet
          ) ?? undefined;
        if (!worker.path) {
          this.abortJob(job, itemStore, stockpileManager, entities, tick, false);
          return;
        }
      }
      const nextStep = worker.path.shift();
      if (nextStep && isWalkable(grid, nextStep.x, nextStep.y, nextStep.z)) {
        worker.x = nextStep.x;
        worker.y = nextStep.y;
        worker.z = nextStep.z;
        worker.xFp = worker.x * 256;
        worker.yFp = worker.y * 256;
        worker.task = `Fetching ${item.label}`;
      } else {
        this.abortJob(job, itemStore, stockpileManager, entities, tick, false);
      }
      return;
    }

    // Carrying item to destination stockpile
    if (
      job.destX === undefined ||
      job.destY === undefined ||
      job.destZ === undefined
    ) {
      this.abortJob(job, itemStore, stockpileManager, entities, tick, true);
      return;
    }

    if (worker.x === job.destX && worker.y === job.destY && worker.z === job.destZ) {
      // Deposit item
      itemStore.moveItem(item.id, job.destX, job.destY, job.destZ);
      item.containerId = job.destContainerId;
      itemStore.releaseItem(item.id, job.id);
      stockpileManager.releaseSlotByJob(job.id);
      worker.carriedItemId = undefined;
      worker.activeJobId = undefined;
      worker.path = undefined;
      worker.badge = 0;
      job.stage = 'completed';
      this.jobs.delete(job.id);
      markDirty?.(job.destX, job.destY, job.destZ);
      return;
    }

    if (!worker.path || worker.path.length === 0) {
      worker.path =
        findPath3D(
          grid,
          { x: worker.x, y: worker.y, z: worker.z },
          { x: job.destX, y: job.destY, z: job.destZ },
          occupiedSet
        ) ?? undefined;
      if (!worker.path) {
        this.abortJob(job, itemStore, stockpileManager, entities, tick, false);
        return;
      }
    }

    const nextStep = worker.path.shift();
    if (nextStep && isWalkable(grid, nextStep.x, nextStep.y, nextStep.z)) {
      worker.x = nextStep.x;
      worker.y = nextStep.y;
      worker.z = nextStep.z;
      worker.xFp = worker.x * 256;
      worker.yFp = worker.y * 256;
      itemStore.moveItem(item.id, worker.x, worker.y, worker.z);
      worker.task = `Hauling ${item.label}`;
    } else {
      this.abortJob(job, itemStore, stockpileManager, entities, tick, false);
    }
  }

  private completeDesignationJob(
    grid: WorldGrid,
    job: SimJob,
    regionGraph: RegionGraph,
    itemStore: ItemStore,
    entities: JobWorkerEntity[],
    alerts: UiAlert[],
    rng: Mulberry32,
    tick: number,
    markDirty?: MarkDirtyFn,
    onDesignationCompleted?: (x: number, y: number, z: number) => void
  ): void {
    const { x, y, z, designationType: desig } = job;
    const idx = grid.index(x, y, z);
    const prevShape = grid.shape[idx];
    const mat = grid.materialId[idx];

    grid.designation[idx] = DesignationType.NONE;
    grid.overlay[idx] = 0;

    let removedSupport = false;
    let channeledRampBelow = false;

    if (desig === DesignationType.CHANNEL) {
      if (mat !== MaterialId.BEDROCK) {
        grid.shape[idx] = TileShape.OPEN_SPACE;
        grid.materialId[idx] = MaterialId.AIR;
        regionGraph.onTileClosed(grid, x, y, z);
        removedSupport = true;

        if (z - 1 >= 0) {
          const belowIdx = grid.index(x, y, z - 1);
          if (
            grid.shape[belowIdx] === TileShape.WALL &&
            grid.materialId[belowIdx] !== MaterialId.BEDROCK
          ) {
            grid.shape[belowIdx] = TileShape.RAMP;
            grid.flags[belowIdx] |= TileFlag.REVEALED;
            regionGraph.onTileOpened(grid, x, y, z - 1);
            markDirty?.(x, y, z - 1);
            channeledRampBelow = true;
          }
        }
      }
    } else if (desig === DesignationType.RAMP) {
      if (prevShape === TileShape.WALL && mat !== MaterialId.BEDROCK) {
        grid.shape[idx] = TileShape.RAMP;
        regionGraph.onTileOpened(grid, x, y, z);
      }
    } else if (desig === DesignationType.STAIR_UP) {
      if (mat !== MaterialId.BEDROCK) {
        grid.shape[idx] = TileShape.STAIR_UP;
        regionGraph.onTileOpened(grid, x, y, z);
      }
    } else if (desig === DesignationType.STAIR_DOWN) {
      if (mat !== MaterialId.BEDROCK) {
        grid.shape[idx] = TileShape.STAIR_DOWN;
        regionGraph.onTileOpened(grid, x, y, z);
      }
    } else if (desig === DesignationType.STAIR_UP_DOWN) {
      if (mat !== MaterialId.BEDROCK) {
        grid.shape[idx] = TileShape.STAIR_UP_DOWN;
        regionGraph.onTileOpened(grid, x, y, z);
      }
    } else if (desig === DesignationType.REMOVE_STAIR_RAMP) {
      if (
        prevShape === TileShape.RAMP ||
        prevShape === TileShape.STAIR_UP ||
        prevShape === TileShape.STAIR_DOWN ||
        prevShape === TileShape.STAIR_UP_DOWN
      ) {
        grid.shape[idx] = TileShape.FLOOR;
        regionGraph.onTileOpened(grid, x, y, z);
      }
    } else if (
      desig === DesignationType.CHOP ||
      prevShape === TileShape.TREE_TRUNK
    ) {
      grid.shape[idx] = TileShape.FLOOR;
      grid.materialId[idx] =
        mat === MaterialId.LANTERN_CAP || mat === MaterialId.SPORE_STALK
          ? MaterialId.GLOOM_MOSS
          : MaterialId.GRASS_TURF;
      regionGraph.onTileOpened(grid, x, y, z);

      // Clear connected upper trunk & canopy on z + 1..z + 3
      for (let h = 1; h <= 3; h++) {
        const tz = z + h;
        if (tz >= grid.depth) break;
        const tIdx = grid.index(x, y, tz);
        if (grid.shape[tIdx] === TileShape.TREE_TRUNK) {
          grid.shape[tIdx] = TileShape.OPEN_SPACE;
          grid.materialId[tIdx] = MaterialId.AIR;
          markDirty?.(x, y, tz);
          recomputeLightColumn(grid, x, y, MAP_DEPTH - 1, markDirty);
        }
        for (let cy = -2; cy <= 2; cy++) {
          for (let cx = -2; cx <= 2; cx++) {
            const nx = x + cx;
            const ny = y + cy;
            if (!grid.inBounds(nx, ny, tz)) continue;
            const cIdx = grid.index(nx, ny, tz);
            if (grid.shape[cIdx] === TileShape.TREE_CANOPY) {
              grid.shape[cIdx] = TileShape.OPEN_SPACE;
              grid.materialId[cIdx] = MaterialId.AIR;
              markDirty?.(nx, ny, tz);
              recomputeLightColumn(grid, nx, ny, MAP_DEPTH - 1, markDirty);
            }
          }
        }
      }

      // Spawn 3-8 Timber Logs away from logger
      const logCount = rng.nextInt(3, 8);
      for (let i = 0; i < logCount; i++) {
        const lx = Math.max(0, Math.min(MAP_WIDTH - 1, x + ((i % 3) - 1)));
        const ly = Math.max(0, Math.min(MAP_HEIGHT - 1, y + (Math.floor(i / 3) - 1)));
        itemStore.spawnItem({
          kind: ItemKind.LOG,
          category: StockpileCategory.WOOD,
          materialId: mat || MaterialId.IRONBARK_OAK,
          label: 'Timber Log',
          x: lx,
          y: ly,
          z,
          stackCount: 1,
        });
      }
    } else if (desig === DesignationType.GATHER) {
      grid.materialId[idx] = MaterialId.GRASS_TURF;
      grid.overlay[idx] = 0;
      itemStore.spawnItem({
        kind: ItemKind.FOOD,
        category: StockpileCategory.FOOD,
        materialId: mat,
        label: 'Wild Berries',
        x,
        y,
        z,
        stackCount: rng.nextInt(1, 3),
        spoilTicks: 1200,
      });
    } else if (desig === DesignationType.SMOOTH) {
      grid.flags[idx] |= TileFlag.SMOOTHED;
    } else if (desig === DesignationType.ENGRAVE) {
      grid.flags[idx] |= TileFlag.ENGRAVED;
    } else if (desig === DesignationType.CARVE_SLIT) {
      if (prevShape === TileShape.WALL && mat !== MaterialId.BEDROCK) {
        grid.shape[idx] = TileShape.FORTIFICATION;
        regionGraph.onTileClosed(grid, x, y, z);
      }
    } else if (desig === DesignationType.REMOVE_CONSTRUCTION) {
      if ((grid.flags[idx] & TileFlag.CONSTRUCTED) !== 0) {
        grid.flags[idx] &= ~TileFlag.CONSTRUCTED;
        if (prevShape === TileShape.WALL) {
          grid.shape[idx] = TileShape.FLOOR;
          regionGraph.onTileOpened(grid, x, y, z);
        } else if (prevShape === TileShape.CONSTRUCTED_FLOOR) {
          grid.shape[idx] = z > 0 ? TileShape.OPEN_SPACE : TileShape.FLOOR;
          if (grid.shape[idx] === TileShape.OPEN_SPACE) {
            grid.materialId[idx] = MaterialId.AIR;
            regionGraph.onTileClosed(grid, x, y, z);
            removedSupport = true;
          } else {
            regionGraph.onTileOpened(grid, x, y, z);
          }
        }
      }
    } else if (prevShape === TileShape.WALL && mat !== MaterialId.BEDROCK) {
      // MINE
      grid.shape[idx] = TileShape.FLOOR;
      regionGraph.onTileOpened(grid, x, y, z);

      if ((ORE_MATERIALS as readonly number[]).includes(mat)) {
        itemStore.spawnItem({
          kind: ItemKind.ORE,
          category: StockpileCategory.STONE,
          materialId: mat,
          label: 'Raw Ore',
          x,
          y,
          z,
        });
      } else if ((GEM_MATERIALS as readonly number[]).includes(mat)) {
        itemStore.spawnItem({
          kind: ItemKind.GEM,
          category: StockpileCategory.GEMS,
          materialId: mat,
          label: 'Rough Gem',
          x,
          y,
          z,
        });
      } else if ((FUEL_MATERIALS as readonly number[]).includes(mat)) {
        itemStore.spawnItem({
          kind: ItemKind.FUEL,
          category: StockpileCategory.BARS_BLOCKS,
          materialId: mat,
          label: 'Coal Seam',
          x,
          y,
          z,
        });
      } else if ((SOIL_MATERIALS as readonly number[]).includes(mat)) {
        if (rng.next() < 0.15) {
          itemStore.spawnItem({
            kind: ItemKind.BOULDER,
            category: StockpileCategory.STONE,
            materialId: mat,
            label: 'Clay Clod',
            x,
            y,
            z,
          });
        }
      } else if (rng.next() < 0.25) {
        itemStore.spawnItem({
          kind: ItemKind.BOULDER,
          category: StockpileCategory.STONE,
          materialId: mat,
          label: 'Stone Boulder',
          x,
          y,
          z,
        });
      }
    }

    if (desig === DesignationType.CHANNEL && z - 1 >= 0) {
      onDesignationCompleted?.(x, y, z - 1);
    }
    onDesignationCompleted?.(x, y, z);
    markDirty?.(x, y, z);
    this.revealAround(grid, x, y, z, markDirty);
    if (channeledRampBelow && z - 1 >= 0) {
      this.revealAround(grid, x, y, z - 1, markDirty);
    }
    recomputeLightColumn(grid, x, y, MAP_DEPTH - 1, markDirty);

    const allItems = itemStore.getItemsMutable();
    applyFalling(grid, entities, allItems, markDirty);
    if (removedSupport) {
      checkStructuralCollapse(
        grid,
        x,
        y,
        z,
        entities,
        allItems,
        alerts,
        markDirty,
        tick
      );
    }
    itemStore.syncPositionsFromArray(allItems, grid);
  }

  private revealAround(
    grid: WorldGrid,
    x: number,
    y: number,
    z: number,
    markDirty?: MarkDirtyFn
  ): void {
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx;
        const ny = y + dy;
        if (!grid.inBounds(nx, ny, z)) continue;
        const nIdx = grid.index(nx, ny, z);
        if ((grid.flags[nIdx] & TileFlag.REVEALED) === 0) {
          grid.flags[nIdx] |= TileFlag.REVEALED;
          markDirty?.(nx, ny, z);
        }
      }
    }
  }

  serialize(): { nextJobId: number; jobs: SimJob[] } {
    return {
      nextJobId: this.nextJobId,
      jobs: Array.from(this.jobs.values()).map((j) => ({ ...j })),
    };
  }

  restore(data?: { nextJobId?: number; jobs?: SimJob[] }): void {
    this.clear();
    if (!data) return;
    if (typeof data.nextJobId === 'number' && data.nextJobId >= 1) {
      this.nextJobId = data.nextJobId;
    }
    if (Array.isArray(data.jobs)) {
      for (const j of data.jobs) {
        const copy: SimJob = { ...j };
        this.jobs.set(copy.id, copy);
        if (copy.kind === 'designation') {
          const idx = copy.z * MAP_WIDTH * MAP_HEIGHT + copy.y * MAP_WIDTH + copy.x;
          this.tileToJobId.set(idx, copy.id);
        }
        if (copy.id >= this.nextJobId) {
          this.nextJobId = copy.id + 1;
        }
      }
    }
  }
}
