import {
  MAP_WIDTH,
  SLICE_TILES,
  TRAFFIC_WEIGHTS,
  TileShape,
  type TrafficCostValue,
} from '../../shared/constants';
import type { WorldGrid } from '../world/WorldGrid';
import { isWalkable } from '../world/geometry';
import { type Coord3D, getWalkableNeighbors } from './regionGraph';

class MinHeap {
  private nodes: number[] = [];
  private scores: number[] = [];

  get size(): number {
    return this.nodes.length;
  }

  push(node: number, fScore: number): void {
    this.nodes.push(node);
    this.scores.push(fScore);
    this.bubbleUp(this.nodes.length - 1);
  }

  pop(): number {
    const top = this.nodes[0];
    const lastNode = this.nodes.pop()!;
    const lastScore = this.scores.pop()!;
    if (this.nodes.length > 0) {
      this.nodes[0] = lastNode;
      this.scores[0] = lastScore;
      this.sinkDown(0);
    }
    return top;
  }

  private bubbleUp(i: number): void {
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (this.scores[i] >= this.scores[p]) break;
      const tn = this.nodes[i];
      const ts = this.scores[i];
      this.nodes[i] = this.nodes[p];
      this.scores[i] = this.scores[p];
      this.nodes[p] = tn;
      this.scores[p] = ts;
      i = p;
    }
  }

  private sinkDown(i: number): void {
    const len = this.nodes.length;
    while (true) {
      const l = (i << 1) + 1;
      const r = l + 1;
      let smallest = i;
      if (l < len && this.scores[l] < this.scores[smallest]) smallest = l;
      if (r < len && this.scores[r] < this.scores[smallest]) smallest = r;
      if (smallest === i) break;
      const tn = this.nodes[i];
      const ts = this.scores[i];
      this.nodes[i] = this.nodes[smallest];
      this.scores[i] = this.scores[smallest];
      this.nodes[smallest] = tn;
      this.scores[smallest] = ts;
      i = smallest;
    }
  }
}

function chebyshevHeuristic(
  x: number,
  y: number,
  z: number,
  gx: number,
  gy: number,
  gz: number
): number {
  return Math.max(Math.abs(x - gx), Math.abs(y - gy), Math.abs(z - gz));
}

/**
 * Weighted 3D A* pathfinder with binary min-heap, admissible Chebyshev heuristic,
 * TRAFFIC_WEIGHTS[grid.traffic[idx]], +3 unit-occupied penalty, and +4 RIVER_FORD penalty.
 */
export function findPath3D(
  grid: WorldGrid,
  start: Coord3D,
  goal: Coord3D,
  occupiedSet?: Set<number>,
  maxNodes = 2000
): Coord3D[] | null {
  if (!isWalkable(grid, start.x, start.y, start.z)) return null;
  if (!isWalkable(grid, goal.x, goal.y, goal.z)) return null;

  if (start.x === goal.x && start.y === goal.y && start.z === goal.z) {
    return [];
  }

  const startIdx = grid.index(start.x, start.y, start.z);
  const goalIdx = grid.index(goal.x, goal.y, goal.z);

  const open = new MinHeap();
  const gScore = new Map<number, number>();
  const cameFrom = new Map<number, number>();
  const closed = new Set<number>();
  const neighbors: Coord3D[] = [];

  gScore.set(startIdx, 0);
  open.push(startIdx, chebyshevHeuristic(start.x, start.y, start.z, goal.x, goal.y, goal.z));

  let expanded = 0;

  while (open.size > 0 && expanded < maxNodes) {
    const curIdx = open.pop();
    if (curIdx === goalIdx) {
      const path: Coord3D[] = [];
      let trace = goalIdx;
      while (trace !== startIdx) {
        const tz = Math.floor(trace / SLICE_TILES);
        const rem = trace % SLICE_TILES;
        const ty = Math.floor(rem / MAP_WIDTH);
        const tx = rem % MAP_WIDTH;
        path.push({ x: tx, y: ty, z: tz });
        const prev = cameFrom.get(trace);
        if (prev === undefined) break;
        trace = prev;
      }
      path.reverse();
      return path;
    }

    if (closed.has(curIdx)) continue;
    closed.add(curIdx);
    expanded++;

    const cz = Math.floor(curIdx / SLICE_TILES);
    const rem = curIdx % SLICE_TILES;
    const cy = Math.floor(rem / MAP_WIDTH);
    const cx = rem % MAP_WIDTH;
    const curG = gScore.get(curIdx) ?? Infinity;

    getWalkableNeighbors(grid, cx, cy, cz, neighbors);
    for (let i = 0; i < neighbors.length; i++) {
      const n = neighbors[i];
      const nIdx = grid.index(n.x, n.y, n.z);
      if (closed.has(nIdx)) continue;

      const trafficVal = grid.traffic[nIdx] as TrafficCostValue;
      let stepCost = TRAFFIC_WEIGHTS[trafficVal] ?? 2;
      if (occupiedSet?.has(nIdx)) stepCost += 3;
      if (grid.shape[nIdx] === TileShape.RIVER_FORD) stepCost += 4;

      const tentativeG = curG + stepCost;
      const prevG = gScore.get(nIdx);
      if (prevG === undefined || tentativeG < prevG) {
        cameFrom.set(nIdx, curIdx);
        gScore.set(nIdx, tentativeG);
        const f = tentativeG + chebyshevHeuristic(n.x, n.y, n.z, goal.x, goal.y, goal.z);
        open.push(nIdx, f);
      }
    }
  }

  return null;
}
