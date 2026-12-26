import {
  MAP_HEIGHT,
  MAP_WIDTH,
  SLICE_TILES,
  TOTAL_TILES,
  TileShape,
} from '../../shared/constants';
import type { WorldGrid } from '../world/WorldGrid';
import {
  canStepRamp,
  canStepRampDown,
  canStepStair,
  isWalkable,
  isWalkableShape,
} from '../world/geometry';

export interface Coord3D {
  x: number;
  y: number;
  z: number;
}

const HORIZ_DIRS: ReadonlyArray<[number, number]> = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
];

export function getWalkableNeighbors(
  grid: WorldGrid,
  x: number,
  y: number,
  z: number,
  out: Coord3D[] = []
): Coord3D[] {
  out.length = 0;
  if (!isWalkable(grid, x, y, z)) return out;

  // 8-way horizontal on same z
  for (const [dx, dy] of HORIZ_DIRS) {
    const nx = x + dx;
    const ny = y + dy;
    if (isWalkable(grid, nx, ny, z)) {
      out.push({ x: nx, y: ny, z });
    }
  }

  // Ramp up: (x, y, z) -> (nx, ny, z + 1)
  if (grid.shape[grid.index(x, y, z)] === TileShape.RAMP && z + 1 < grid.depth) {
    for (const [dx, dy] of HORIZ_DIRS) {
      const nx = x + dx;
      const ny = y + dy;
      if (canStepRamp(grid, x, y, z, nx, ny)) {
        out.push({ x: nx, y: ny, z: z + 1 });
      }
    }
  }

  // Ramp down: (x, y, z) -> (nx, ny, z - 1)
  if (z - 1 >= 0) {
    for (const [dx, dy] of HORIZ_DIRS) {
      const nx = x + dx;
      const ny = y + dy;
      if (canStepRampDown(grid, x, y, z, nx, ny)) {
        out.push({ x: nx, y: ny, z: z - 1 });
      }
    }
  }

  // Stairs up/down
  if (z + 1 < grid.depth && canStepStair(grid, x, y, z, z + 1)) {
    out.push({ x, y, z: z + 1 });
  }
  if (z - 1 >= 0 && canStepStair(grid, x, y, z, z - 1)) {
    out.push({ x, y, z: z - 1 });
  }

  return out;
}

export class RegionGraph {
  private nextRegionId = 1;
  private bfsQueue = new Int32Array(TOTAL_TILES);

  private allocRegionId(): number {
    if (this.nextRegionId >= 65535) {
      this.nextRegionId = 1;
    }
    return this.nextRegionId++;
  }

  rebuildAll(grid: WorldGrid): void {
    grid.regionId.fill(0);
    this.nextRegionId = 1;
    const neighbors: Coord3D[] = [];

    for (let z = 0; z < grid.depth; z++) {
      for (let y = 0; y < grid.height; y++) {
        for (let x = 0; x < grid.width; x++) {
          const startIdx = grid.index(x, y, z);
          if (grid.regionId[startIdx] !== 0) continue;
          if (!isWalkableShape(grid.shape[startIdx])) continue;

          const regId = this.allocRegionId();
          let head = 0;
          let tail = 0;
          this.bfsQueue[tail++] = startIdx;
          grid.regionId[startIdx] = regId;

          while (head < tail) {
            const curIdx = this.bfsQueue[head++];
            const cz = Math.floor(curIdx / SLICE_TILES);
            const rem = curIdx % SLICE_TILES;
            const cy = Math.floor(rem / MAP_WIDTH);
            const cx = rem % MAP_WIDTH;

            getWalkableNeighbors(grid, cx, cy, cz, neighbors);
            for (let i = 0; i < neighbors.length; i++) {
              const n = neighbors[i];
              const nIdx = grid.index(n.x, n.y, n.z);
              if (grid.regionId[nIdx] === 0) {
                grid.regionId[nIdx] = regId;
                this.bfsQueue[tail++] = nIdx;
              }
            }
          }
        }
      }
    }
  }

  areConnected(
    grid: WorldGrid,
    x1: number,
    y1: number,
    z1: number,
    x2: number,
    y2: number,
    z2: number
  ): boolean {
    if (!grid.inBounds(x1, y1, z1) || !grid.inBounds(x2, y2, z2)) return false;
    const r1 = grid.regionId[grid.index(x1, y1, z1)];
    if (r1 === 0) return false;
    const r2 = grid.regionId[grid.index(x2, y2, z2)];
    return r1 === r2;
  }

  onTileOpened(grid: WorldGrid, x: number, y: number, z: number): void {
    if (!grid.inBounds(x, y, z)) return;
    const idx = grid.index(x, y, z);
    if (!isWalkableShape(grid.shape[idx])) {
      this.onTileClosed(grid, x, y, z);
      return;
    }

    const neighbors = getWalkableNeighbors(grid, x, y, z);
    const distinctRegions = new Set<number>();
    for (const n of neighbors) {
      const r = grid.regionId[grid.index(n.x, n.y, n.z)];
      if (r !== 0) distinctRegions.add(r);
    }

    if (distinctRegions.size === 0) {
      grid.regionId[idx] = this.allocRegionId();
      return;
    }

    const iter = distinctRegions.values();
    const targetRegion = iter.next().value as number;
    grid.regionId[idx] = targetRegion;

    if (distinctRegions.size === 1) return;

    // Union other adjacent regions into targetRegion
    const tmpNeighbors: Coord3D[] = [];
    for (const n of neighbors) {
      const nIdx = grid.index(n.x, n.y, n.z);
      const nReg = grid.regionId[nIdx];
      if (nReg !== 0 && nReg !== targetRegion) {
        let head = 0;
        let tail = 0;
        this.bfsQueue[tail++] = nIdx;
        grid.regionId[nIdx] = targetRegion;

        while (head < tail) {
          const curIdx = this.bfsQueue[head++];
          const cz = Math.floor(curIdx / SLICE_TILES);
          const rem = curIdx % SLICE_TILES;
          const cy = Math.floor(rem / MAP_WIDTH);
          const cx = rem % MAP_WIDTH;
          getWalkableNeighbors(grid, cx, cy, cz, tmpNeighbors);
          for (let i = 0; i < tmpNeighbors.length; i++) {
            const nn = tmpNeighbors[i];
            const nnIdx = grid.index(nn.x, nn.y, nn.z);
            if (grid.regionId[nnIdx] === nReg) {
              grid.regionId[nnIdx] = targetRegion;
              this.bfsQueue[tail++] = nnIdx;
            }
          }
        }
      }
    }
  }

  onTileClosed(grid: WorldGrid, x: number, y: number, z: number): void {
    if (!grid.inBounds(x, y, z)) return;
    const idx = grid.index(x, y, z);
    const oldRegion = grid.regionId[idx];
    grid.regionId[idx] = 0;
    if (oldRegion === 0) return;

    // Collect previously connected walkable neighbors
    const adj: Coord3D[] = [];
    for (const [dx, dy] of HORIZ_DIRS) {
      const nx = x + dx;
      const ny = y + dy;
      if (isWalkable(grid, nx, ny, z)) adj.push({ x: nx, y: ny, z });
      if (z + 1 < grid.depth && isWalkable(grid, nx, ny, z + 1)) {
        adj.push({ x: nx, y: ny, z: z + 1 });
      }
      if (z - 1 >= 0 && isWalkable(grid, nx, ny, z - 1)) {
        adj.push({ x: nx, y: ny, z: z - 1 });
      }
    }
    if (z + 1 < grid.depth && isWalkable(grid, x, y, z + 1)) {
      adj.push({ x, y, z: z + 1 });
    }
    if (z - 1 >= 0 && isWalkable(grid, x, y, z - 1)) {
      adj.push({ x, y, z: z - 1 });
    }

    const sameRegionAdj = adj.filter(
      (n) => grid.regionId[grid.index(n.x, n.y, n.z)] === oldRegion
    );
    if (sameRegionAdj.length <= 1) return;

    // Bounded 64-step local BFS from first neighbor to see if all others are still locally connected
    const anchor = sameRegionAdj[0];
    const anchorIdx = grid.index(anchor.x, anchor.y, anchor.z);
    const localVisited = new Set<number>([anchorIdx]);
    const localQueue: number[] = [anchorIdx];
    const targetSet = new Set<number>(
      sameRegionAdj.slice(1).map((n) => grid.index(n.x, n.y, n.z))
    );
    const tmpNeighbors: Coord3D[] = [];
    let head = 0;
    let steps = 0;

    while (head < localQueue.length && steps < 64 && targetSet.size > 0) {
      const curIdx = localQueue[head++];
      steps++;
      const cz = Math.floor(curIdx / SLICE_TILES);
      const rem = curIdx % SLICE_TILES;
      const cy = Math.floor(rem / MAP_WIDTH);
      const cx = rem % MAP_WIDTH;
      getWalkableNeighbors(grid, cx, cy, cz, tmpNeighbors);
      for (let i = 0; i < tmpNeighbors.length; i++) {
        const nn = tmpNeighbors[i];
        const nnIdx = grid.index(nn.x, nn.y, nn.z);
        if (!localVisited.has(nnIdx)) {
          localVisited.add(nnIdx);
          targetSet.delete(nnIdx);
          localQueue.push(nnIdx);
        }
      }
    }

    if (targetSet.size === 0) {
      // All neighbors still connected locally; no split
      return;
    }

    // Relabel any neighbor that is genuinely disconnected from anchor
    for (const remIdx of targetSet) {
      if (grid.regionId[remIdx] !== oldRegion) continue;
      const visited = new Set<number>([remIdx]);
      let qHead = 0;
      let qTail = 0;
      this.bfsQueue[qTail++] = remIdx;
      let reachedAnchor = false;

      while (qHead < qTail) {
        const curIdx = this.bfsQueue[qHead++];
        if (curIdx === anchorIdx) {
          reachedAnchor = true;
          break;
        }
        const cz = Math.floor(curIdx / SLICE_TILES);
        const rem = curIdx % SLICE_TILES;
        const cy = Math.floor(rem / MAP_WIDTH);
        const cx = rem % MAP_WIDTH;
        getWalkableNeighbors(grid, cx, cy, cz, tmpNeighbors);
        for (let i = 0; i < tmpNeighbors.length; i++) {
          const nn = tmpNeighbors[i];
          const nnIdx = grid.index(nn.x, nn.y, nn.z);
          if (!visited.has(nnIdx) && grid.regionId[nnIdx] === oldRegion) {
            visited.add(nnIdx);
            this.bfsQueue[qTail++] = nnIdx;
          }
        }
      }

      if (!reachedAnchor) {
        const newReg = this.allocRegionId();
        for (let i = 0; i < qTail; i++) {
          grid.regionId[this.bfsQueue[i]] = newReg;
        }
      }
    }
  }

  /**
   * Checks horizontal 3x3 wagon clearance on level sz from (sx, sy) to (tx, ty).
   * Only FLOOR, CONSTRUCTED_FLOOR, and RIVER_FORD are wagon-passable.
   */
  findWagonPath3x3(
    grid: WorldGrid,
    sx: number,
    sy: number,
    sz: number,
    tx: number,
    ty: number
  ): { reachable: boolean; path: Array<{ x: number; y: number }> } {
    if (!isWagonFootprintClear(grid, sx, sy, sz) || !isWagonFootprintClear(grid, tx, ty, sz)) {
      return { reachable: false, path: [] };
    }
    if (sx === tx && sy === ty) {
      return { reachable: true, path: [] };
    }

    const startKey = sy * MAP_WIDTH + sx;
    const goalKey = ty * MAP_WIDTH + tx;
    const parent = new Int32Array(SLICE_TILES).fill(-1);
    const visited = new Uint8Array(SLICE_TILES);
    const queue = new Int32Array(SLICE_TILES);
    let head = 0;
    let tail = 0;

    visited[startKey] = 1;
    queue[tail++] = startKey;

    const dirs: ReadonlyArray<[number, number]> = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ];

    let found = false;
    while (head < tail) {
      const cur = queue[head++];
      if (cur === goalKey) {
        found = true;
        break;
      }
      const cy = Math.floor(cur / MAP_WIDTH);
      const cx = cur % MAP_WIDTH;
      for (const [dx, dy] of dirs) {
        const nx = cx + dx;
        const ny = cy + dy;
        if (nx < 1 || nx >= MAP_WIDTH - 1 || ny < 1 || ny >= MAP_HEIGHT - 1) continue;
        const nKey = ny * MAP_WIDTH + nx;
        if (visited[nKey]) continue;
        if (!isWagonFootprintClear(grid, nx, ny, sz)) continue;
        visited[nKey] = 1;
        parent[nKey] = cur;
        queue[tail++] = nKey;
      }
    }

    if (!found) return { reachable: false, path: [] };

    const path: Array<{ x: number; y: number }> = [];
    let cur = goalKey;
    while (cur !== startKey && cur !== -1) {
      path.push({ x: cur % MAP_WIDTH, y: Math.floor(cur / MAP_WIDTH) });
      cur = parent[cur];
    }
    path.reverse();
    return { reachable: true, path };
  }
}

function isWagonTilePassable(shape: number): boolean {
  return (
    shape === TileShape.FLOOR ||
    shape === TileShape.CONSTRUCTED_FLOOR ||
    shape === TileShape.RIVER_FORD
  );
}

function isWagonFootprintClear(
  grid: WorldGrid,
  cx: number,
  cy: number,
  z: number
): boolean {
  if (z < 0 || z >= grid.depth) return false;
  if (cx < 1 || cx >= grid.width - 1 || cy < 1 || cy >= grid.height - 1) {
    return false;
  }
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const idx = grid.index(cx + dx, cy + dy, z);
      if (!isWagonTilePassable(grid.shape[idx])) return false;
    }
  }
  return true;
}
