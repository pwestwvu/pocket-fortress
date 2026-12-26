import {
  ItemKind,
  ItemQuality,
  MAP_DEPTH,
  MAP_HEIGHT,
  MAP_WIDTH,
  MaterialId,
  TileFlag,
  TileShape,
} from '../../shared/constants';
import type { UiAlert } from '../../shared/types';
import type { WorldGrid } from './WorldGrid';

export interface FallableEntity {
  id: number;
  x: number;
  y: number;
  z: number;
  xFp: number;
  yFp: number;
  hpPct: number;
  pauseTicks: number;
  task: string;
  targetX: number;
  targetY: number;
  targetZ: number;
}

export interface FallableItem {
  id: number;
  kind: number;
  quality: number;
  x: number;
  y: number;
  z: number;
}

export type MarkDirtyFn = (x: number, y: number, z: number) => void;

export function isWalkableShape(shape: number): boolean {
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

export function isWalkable(
  grid: WorldGrid,
  x: number,
  y: number,
  z: number
): boolean {
  if (!grid.inBounds(x, y, z)) return false;
  return isWalkableShape(grid.shape[grid.index(x, y, z)]);
}

export function isSolidBlockingShape(shape: number): boolean {
  return (
    shape === TileShape.WALL ||
    shape === TileShape.TREE_TRUNK ||
    shape === TileShape.FORTIFICATION
  );
}

export function isOpaqueToSky(shape: number): boolean {
  return (
    shape !== TileShape.OPEN_SPACE &&
    shape !== TileShape.STAIR_DOWN &&
    shape !== TileShape.STAIR_UP_DOWN
  );
}

/**
 * Ramp traversal up: stepping from (x, y, z) [RAMP] to (nx, ny, z + 1)
 * succeeds iff (x, y, z + 1) is OPEN_SPACE, (nx, ny, z) is WALL or TREE_TRUNK,
 * and (nx, ny, z + 1) is walkable.
 */
export function canStepRamp(
  grid: WorldGrid,
  x: number,
  y: number,
  z: number,
  nx: number,
  ny: number
): boolean {
  const dx = Math.abs(nx - x);
  const dy = Math.abs(ny - y);
  if (dx > 1 || dy > 1 || (dx === 0 && dy === 0)) return false;
  if (!grid.inBounds(x, y, z) || !grid.inBounds(nx, ny, z + 1)) return false;

  const curShape = grid.shape[grid.index(x, y, z)];
  if (curShape !== TileShape.RAMP) return false;

  const aboveShape = grid.shape[grid.index(x, y, z + 1)];
  if (aboveShape !== TileShape.OPEN_SPACE) return false;

  const backingShape = grid.shape[grid.index(nx, ny, z)];
  if (backingShape !== TileShape.WALL && backingShape !== TileShape.TREE_TRUNK) {
    return false;
  }

  return isWalkable(grid, nx, ny, z + 1);
}

/**
 * Ramp traversal down: stepping from (x, y, z) [walkable] to (nx, ny, z - 1) [RAMP].
 */
export function canStepRampDown(
  grid: WorldGrid,
  x: number,
  y: number,
  z: number,
  nx: number,
  ny: number
): boolean {
  return canStepRamp(grid, nx, ny, z - 1, x, y);
}

/**
 * Stair traversal: vertical transit (x, y, z) <-> (x, y, nz) where |nz - z| === 1.
 */
export function canStepStair(
  grid: WorldGrid,
  x: number,
  y: number,
  z: number,
  nz: number
): boolean {
  if (!grid.inBounds(x, y, z) || !grid.inBounds(x, y, nz)) return false;
  const dz = nz - z;
  if (dz === 1) {
    const cur = grid.shape[grid.index(x, y, z)];
    const nxt = grid.shape[grid.index(x, y, nz)];
    const curUp = cur === TileShape.STAIR_UP || cur === TileShape.STAIR_UP_DOWN;
    const nxtDown = nxt === TileShape.STAIR_DOWN || nxt === TileShape.STAIR_UP_DOWN;
    return curUp && nxtDown;
  }
  if (dz === -1) {
    const cur = grid.shape[grid.index(x, y, z)];
    const nxt = grid.shape[grid.index(x, y, nz)];
    const curDown = cur === TileShape.STAIR_DOWN || cur === TileShape.STAIR_UP_DOWN;
    const nxtUp = nxt === TileShape.STAIR_UP || nxt === TileShape.STAIR_UP_DOWN;
    return curDown && nxtUp;
  }
  return false;
}

/**
 * Top-down sky raycast updating TileFlag.OUTSIDE and permanently setting
 * TileFlag.LIGHT_ABOVE_GROUND when struck by sky.
 */
export function recomputeLightColumn(
  grid: WorldGrid,
  x: number,
  y: number,
  maxZ: number = MAP_DEPTH - 1,
  markDirty?: MarkDirtyFn
): void {
  if (x < 0 || x >= grid.width || y < 0 || y >= grid.height) return;
  const topZ = Math.min(grid.depth - 1, maxZ);
  let lit = true;

  for (let z = topZ; z >= 0; z--) {
    const idx = grid.index(x, y, z);
    const prevFlags = grid.flags[idx];
    let nextFlags = prevFlags;

    if (lit) {
      nextFlags |= TileFlag.OUTSIDE | TileFlag.LIGHT_ABOVE_GROUND;
    } else {
      nextFlags &= ~TileFlag.OUTSIDE;
      // LIGHT_ABOVE_GROUND is permanent once set
    }

    if (nextFlags !== prevFlags) {
      grid.flags[idx] = nextFlags;
      markDirty?.(x, y, z);
    }

    if (lit && isOpaqueToSky(grid.shape[idx])) {
      lit = false;
    }
  }
}

function findLandingZ(grid: WorldGrid, x: number, y: number, startZ: number): number {
  let nz = startZ;
  while (nz > 0 && grid.shape[grid.index(x, y, nz)] === TileShape.OPEN_SPACE) {
    nz--;
  }
  const landShape = grid.shape[grid.index(x, y, nz)];
  if (isSolidBlockingShape(landShape)) {
    return Math.min(startZ, nz + 1);
  }
  return nz;
}

/**
 * Drops unsupported entities and items over OPEN_SPACE until solid/walkable
 * (TREE_CANOPY catches). dropZ >= 2 inflicts blunt trauma (hpPct + pauseTicks stun).
 */
export function applyFalling(
  grid: WorldGrid,
  entities: FallableEntity[],
  items: FallableItem[],
  markDirty?: MarkDirtyFn
): number {
  let fellCount = 0;

  for (const e of entities) {
    if (!grid.inBounds(e.x, e.y, e.z)) continue;
    const idx = grid.index(e.x, e.y, e.z);
    if (grid.shape[idx] !== TileShape.OPEN_SPACE) continue;

    const landedZ = findLandingZ(grid, e.x, e.y, e.z);
    const dropZ = e.z - landedZ;
    if (dropZ <= 0) continue;

    e.z = landedZ;
    e.targetX = e.x;
    e.targetY = e.y;
    e.targetZ = landedZ;
    fellCount++;

    if (dropZ >= 2) {
      const damage = Math.min(95, (dropZ - 1) * 18);
      e.hpPct = Math.max(1, e.hpPct - damage);
      e.pauseTicks = Math.max(e.pauseTicks, 15 + (dropZ - 2) * 10);
      e.task = 'Stunned by fall';
    }
    markDirty?.(e.x, e.y, landedZ);
  }

  for (const item of items) {
    if (!grid.inBounds(item.x, item.y, item.z)) continue;
    const idx = grid.index(item.x, item.y, item.z);
    if (grid.shape[idx] !== TileShape.OPEN_SPACE) continue;

    const landedZ = findLandingZ(grid, item.x, item.y, item.z);
    if (landedZ < item.z) {
      item.z = landedZ;
      fellCount++;
    }
  }

  return fellCount;
}

function isPreservedInCollapse(item: FallableItem): boolean {
  return (
    item.kind === ItemKind.BOULDER ||
    item.kind === ItemKind.GEM ||
    item.kind === ItemKind.CORPSE ||
    item.quality === ItemQuality.RELIC
  );
}

/**
 * Connectivity-based structural collapse check from neighbors of removed support (x, y, z).
 * Bounded BFS to Map Ground Anchor (z === 0 bedrock or map-edge natural rock).
 * Detaches floating islands, drops them, stuns units (30 ticks), crushes fragile items,
 * preserves boulders/gems/relics/corpses, and emits 'warn'/'critical' alert.
 */
export function checkStructuralCollapse(
  grid: WorldGrid,
  x: number,
  y: number,
  z: number,
  entities: FallableEntity[],
  items: FallableItem[],
  alerts: UiAlert[],
  markDirty?: MarkDirtyFn,
  tick = 0
): number {
  const MAX_BFS = 4096;
  const dirs: ReadonlyArray<[number, number, number]> = [
    [1, 0, 0],
    [-1, 0, 0],
    [0, 1, 0],
    [0, -1, 0],
    [0, 0, 1],
    [0, 0, -1],
  ];

  const globallyChecked = new Set<number>();
  let totalCollapsed = 0;

  for (const [ox, oy, oz] of dirs) {
    const sx = x + ox;
    const sy = y + oy;
    const sz = z + oz;
    if (!grid.inBounds(sx, sy, sz)) continue;
    const sIdx = grid.index(sx, sy, sz);
    if (globallyChecked.has(sIdx)) continue;
    if (grid.shape[sIdx] === TileShape.OPEN_SPACE) continue;

    // BFS from (sx, sy, sz)
    const queue: number[] = [sIdx];
    const component: number[] = [];
    const visited = new Set<number>([sIdx]);
    let anchored = false;
    let head = 0;

    while (head < queue.length) {
      const curIdx = queue[head++];
      component.push(curIdx);
      globallyChecked.add(curIdx);

      const cz = Math.floor(curIdx / (MAP_WIDTH * MAP_HEIGHT));
      const rem = curIdx % (MAP_WIDTH * MAP_HEIGHT);
      const cy = Math.floor(rem / MAP_WIDTH);
      const cx = rem % MAP_WIDTH;

      const curShape = grid.shape[curIdx];
      const curFlags = grid.flags[curIdx];
      const isEdge =
        cx === 0 || cx === grid.width - 1 || cy === 0 || cy === grid.height - 1;
      const isNaturalRockEdge =
        isEdge &&
        curShape === TileShape.WALL &&
        (curFlags & TileFlag.CONSTRUCTED) === 0;

      if (cz === 0 || isNaturalRockEdge) {
        anchored = true;
        break;
      }

      if (component.length >= MAX_BFS) {
        // Large connected landmass: treat as anchored
        anchored = true;
        break;
      }

      for (const [dx, dy, dz] of dirs) {
        const nx = cx + dx;
        const ny = cy + dy;
        const nz = cz + dz;
        if (!grid.inBounds(nx, ny, nz)) continue;
        const nIdx = grid.index(nx, ny, nz);
        if (visited.has(nIdx)) continue;
        if (grid.shape[nIdx] === TileShape.OPEN_SPACE) continue;
        visited.add(nIdx);
        queue.push(nIdx);
      }
    }

    if (anchored || component.length === 0) continue;

    // Floating island detected! Sort bottom-up by z.
    component.sort((a, b) => a - b);
    const affectedColumns = new Set<number>();
    const collapsedCoords = new Set<number>(component);
    let stunnedAny = false;

    // Stun units standing on or directly above collapsed tiles
    for (const e of entities) {
      const eIdx = grid.inBounds(e.x, e.y, e.z) ? grid.index(e.x, e.y, e.z) : -1;
      const belowIdx =
        e.z > 0 && grid.inBounds(e.x, e.y, e.z - 1)
          ? grid.index(e.x, e.y, e.z - 1)
          : -1;
      if (collapsedCoords.has(eIdx) || collapsedCoords.has(belowIdx)) {
        e.pauseTicks = Math.max(e.pauseTicks, 30);
        e.task = 'Stunned by collapse';
        stunnedAny = true;
      }
    }

    // Crush fragile items on collapsed tiles; preserve boulders/gems/relics/corpses
    for (let i = items.length - 1; i >= 0; i--) {
      const it = items[i];
      if (!grid.inBounds(it.x, it.y, it.z)) continue;
      const itIdx = grid.index(it.x, it.y, it.z);
      if (collapsedCoords.has(itIdx)) {
        if (!isPreservedInCollapse(it)) {
          items.splice(i, 1);
        }
      }
    }

    // Detach tiles and drop them downward
    for (const cIdx of component) {
      const cz = Math.floor(cIdx / (MAP_WIDTH * MAP_HEIGHT));
      const rem = cIdx % (MAP_WIDTH * MAP_HEIGHT);
      const cy = Math.floor(rem / MAP_WIDTH);
      const cx = rem % MAP_WIDTH;

      const mat = grid.materialId[cIdx];
      grid.shape[cIdx] = TileShape.OPEN_SPACE;
      grid.materialId[cIdx] = MaterialId.AIR;
      grid.flags[cIdx] &= ~(TileFlag.CONSTRUCTED | TileFlag.SMOOTHED | TileFlag.ENGRAVED);
      grid.overlay[cIdx] = 0;
      markDirty?.(cx, cy, cz);
      affectedColumns.add(cy * MAP_WIDTH + cx);

      // Drop rubble onto landing surface below
      if (cz > 0) {
        const landZ = findLandingZ(grid, cx, cy, cz - 1);
        const landIdx = grid.index(cx, cy, landZ);
        if (grid.shape[landIdx] === TileShape.OPEN_SPACE) {
          grid.shape[landIdx] = TileShape.FLOOR;
          grid.materialId[landIdx] = mat || MaterialId.SPECKLE_GRANITE;
          grid.flags[landIdx] |= TileFlag.REVEALED;
          markDirty?.(cx, cy, landZ);
        }
      }
    }

    for (const colKey of affectedColumns) {
      const cy = Math.floor(colKey / MAP_WIDTH);
      const cx = colKey % MAP_WIDTH;
      recomputeLightColumn(grid, cx, cy, grid.depth - 1, markDirty);
    }

    applyFalling(grid, entities, items, markDirty);
    totalCollapsed += component.length;

    const severity: 'warn' | 'critical' =
      stunnedAny || component.length >= 4 ? 'critical' : 'warn';
    alerts.unshift({
      id: `collapse-${tick}-${x}-${y}-${z}`,
      tick,
      severity,
      text: `Structural collapse! ${component.length} tile${component.length === 1 ? '' : 's'} gave way`,
      x,
      y,
      z,
    });
    if (alerts.length > 6) alerts.length = 6;
  }

  return totalCollapsed;
}
