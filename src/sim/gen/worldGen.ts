import {
  BIOME_NAMES,
  BiomeId,
  type BiomeIdValue,
  WORLD_CELL_BYTES,
  WorldCellFlag,
} from '../../shared/constants';
import { writeWorldCell } from '../../shared/protocol';
import { Mulberry32, splitMix32 } from '../../shared/rng';
import type { WorldCell } from '../../shared/types';

export interface GeneratedWorldGrid {
  seed: number;
  size: 'tiny' | 'small';
  width: 17 | 33;
  height: 17 | 33;
  cells: WorldCell[];
  gridBuffer: ArrayBuffer;
}

const DIRS_8: readonly [number, number][] = [
  [0, -1],
  [1, -1],
  [1, 0],
  [1, 1],
  [0, 1],
  [-1, 1],
  [-1, 0],
  [-1, -1],
];

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function smoothstep(t: number): number {
  return t * t * (3 - 2 * t);
}

class ValueNoise2D {
  private readonly perm: Uint8Array;
  private readonly vals: Float32Array;

  constructor(seed: number) {
    const rng = new Mulberry32(seed);
    this.perm = new Uint8Array(256);
    this.vals = new Float32Array(256);
    for (let i = 0; i < 256; i++) {
      this.perm[i] = i;
      this.vals[i] = rng.next();
    }
    for (let i = 255; i > 0; i--) {
      const j = rng.nextInt(0, i);
      const tmp = this.perm[i];
      this.perm[i] = this.perm[j];
      this.perm[j] = tmp;
    }
  }

  private hash(ix: number, iy: number): number {
    const x = ix & 255;
    const y = iy & 255;
    return this.vals[this.perm[(this.perm[x] + y) & 255]];
  }

  sample(x: number, y: number): number {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = smoothstep(x - ix);
    const fy = smoothstep(y - iy);

    const v00 = this.hash(ix, iy);
    const v10 = this.hash(ix + 1, iy);
    const v01 = this.hash(ix, iy + 1);
    const v11 = this.hash(ix + 1, iy + 1);

    return lerp(lerp(v00, v10, fx), lerp(v01, v11, fx), fy);
  }

  fbm(x: number, y: number, octaves = 4): number {
    let sum = 0;
    let amp = 0.5;
    let freq = 1;
    let norm = 0;
    for (let i = 0; i < octaves; i++) {
      sum += this.sample(x * freq, y * freq) * amp;
      norm += amp;
      amp *= 0.5;
      freq *= 2.02;
    }
    return sum / norm;
  }
}

export function classifyBiome(
  elevation: number,
  temperature: number,
  rainfall: number,
  drainage: number
): BiomeIdValue {
  if (elevation < 100) return BiomeId.OCEAN;
  if (elevation >= 300) return BiomeId.MOUNTAIN_PEAK;

  if (temperature <= -5) {
    return drainage >= 75 ? BiomeId.GLACIER : BiomeId.TUNDRA;
  }

  if (rainfall < 10) {
    if (drainage < 33) return BiomeId.BADLANDS;
    if (drainage < 66) return BiomeId.ROCKY_WASTELAND;
    return BiomeId.SAND_DESERT;
  }

  if (rainfall <= 32) {
    if (drainage >= 50) return BiomeId.HIGHLAND_HILLS;
    return temperature < 65 ? BiomeId.GRASSLAND : BiomeId.SAVANNA;
  }

  if (rainfall <= 65) {
    return drainage < 50 ? BiomeId.FRESHWATER_MARSH : BiomeId.SHRUBLAND;
  }

  return drainage < 50 ? BiomeId.SWAMP : BiomeId.FOREST;
}

export function packWorldGridBuffer(cells: readonly WorldCell[]): ArrayBuffer {
  const buffer = new ArrayBuffer(cells.length * WORLD_CELL_BYTES);
  const view = new DataView(buffer);
  for (let i = 0; i < cells.length; i++) {
    writeWorldCell(view, i, cells[i]);
  }
  return buffer;
}

function buildWorldCandidate(
  seed: number,
  size: 'tiny' | 'small'
): { width: 17 | 33; height: 17 | 33; cells: WorldCell[] } {
  const width: 17 | 33 = size === 'tiny' ? 17 : 33;
  const height: 17 | 33 = size === 'tiny' ? 17 : 33;

  const elevNoise = new ValueNoise2D(splitMix32(seed ^ 0x1a2b3c4d));
  const rainNoise = new ValueNoise2D(splitMix32(seed ^ 0x2b3c4d5e));
  const drainNoise = new ValueNoise2D(splitMix32(seed ^ 0x3c4d5e6f));
  const savNoise = new ValueNoise2D(splitMix32(seed ^ 0x4d5e6f70));
  const tempNoise = new ValueNoise2D(splitMix32(seed ^ 0x5e6f7081));
  const rng = new Mulberry32(splitMix32(seed ^ 0x6f708192));

  const total = width * height;
  const elev = new Float32Array(total);
  const rain = new Float32Array(total);
  const drain = new Float32Array(total);
  const sav = new Float32Array(total);
  const temp = new Float32Array(total);

  const scale = width === 17 ? 0.22 : 0.14;

  // 1. Fractal elevation, drainage, savagery, base rainfall
  for (let wy = 0; wy < height; wy++) {
    for (let wx = 0; wx < width; wx++) {
      const idx = wy * width + wx;
      const nx = wx * scale;
      const ny = wy * scale;

      const eRaw = elevNoise.fbm(nx, ny, 4);
      // Gentle ocean rim on outer edges while keeping interior rich
      const dx = (wx / (width - 1)) * 2 - 1;
      const dy = (wy / (height - 1)) * 2 - 1;
      const edgeDist = Math.max(Math.abs(dx), Math.abs(dy));
      const rimDrop = edgeDist > 0.78 ? (edgeDist - 0.78) * 320 : 0;

      // Ridge boost for mountain chains
      const ridge = 1 - Math.abs(elevNoise.fbm(nx * 1.4 + 13.7, ny * 1.4 + 7.3, 3) * 2 - 1);
      const rawElev = eRaw * 310 + ridge * 135 - 45 - rimDrop;
      elev[idx] = clamp(Math.round(rawElev), 0, 400);

      drain[idx] = clamp(Math.round(drainNoise.fbm(nx * 1.3 + 5, ny * 1.3 + 9, 4) * 125 - 12), 0, 100);
      sav[idx] = clamp(Math.round(savNoise.fbm(nx * 1.5 + 21, ny * 1.5 + 3, 4) * 120 - 10), 0, 100);
      rain[idx] = clamp(Math.round(rainNoise.fbm(nx * 1.2 + 31, ny * 1.2 + 17, 4) * 115 - 8), 0, 100);
    }
  }

  // 2. West-to-east prevailing winds & orographic rain shadow
  for (let wy = 0; wy < height; wy++) {
    let windMoisture = 45;
    for (let wx = 0; wx < width; wx++) {
      const idx = wy * width + wx;
      const e = elev[idx];
      if (e < 100) {
        windMoisture = Math.min(95, windMoisture + 18);
        rain[idx] = clamp(Math.round(lerp(rain[idx], windMoisture, 0.5)), 0, 100);
      } else {
        let oroBonus = 0;
        if (e >= 240) {
          oroBonus = Math.round((e - 240) * 0.28);
          windMoisture = Math.max(6, windMoisture - Math.round((e - 220) * 0.35));
        } else {
          windMoisture = Math.max(10, windMoisture - 2);
        }
        rain[idx] = clamp(Math.round(rain[idx] * 0.6 + windMoisture * 0.4 + oroBonus), 0, 100);
      }
    }
  }

  // 3. Temperature: latitude curve minus 0.15 per elevation unit above sea level (100)
  for (let wy = 0; wy < height; wy++) {
    const latNorm = wy / (height - 1); // 0 = cold north, 1 = warm south
    const baseLatTemp = lerp(-10, 88, latNorm);
    for (let wx = 0; wx < width; wx++) {
      const idx = wy * width + wx;
      const e = elev[idx];
      const elevPenalty = e > 100 ? (e - 100) * 0.15 : 0;
      const jitter = (tempNoise.fbm(wx * 0.2, wy * 0.2, 2) - 0.5) * 24;
      temp[idx] = clamp(Math.round(baseLatTemp - elevPenalty + jitter), -20, 100);
    }
  }

  // 4. Steepest-descent static river/brook routing
  const riverAccum = new Uint16Array(total);
  const riverOutDir = new Int8Array(total).fill(-1);

  // Collect highland sources
  const sources: number[] = [];
  for (let wy = 1; wy < height - 1; wy++) {
    for (let wx = 1; wx < width - 1; wx++) {
      const idx = wy * width + wx;
      if (elev[idx] >= 140 && rain[idx] >= 32) {
        sources.push(idx);
      }
    }
  }
  // Sort highest to lowest
  sources.sort((a, b) => elev[b] - elev[a]);

  for (const startIdx of sources) {
    // Limit source density so rivers look natural rather than covering every tile
    if (riverAccum[startIdx] > 0 || rng.next() > 0.35) continue;

    let curr = startIdx;
    const visited = new Set<number>();
    for (let step = 0; step < total; step++) {
      if (visited.has(curr)) break;
      visited.add(curr);
      riverAccum[curr] += 1;

      if (elev[curr] < 100) break; // Reached ocean

      const cx = curr % width;
      const cy = Math.floor(curr / width);
      let bestDir = -1;
      let bestNext = -1;
      let bestElev = elev[curr];

      for (let d = 0; d < DIRS_8.length; d++) {
        const nx = cx + DIRS_8[d][0];
        const ny = cy + DIRS_8[d][1];
        if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
        const nIdx = ny * width + nx;
        if (elev[nIdx] < bestElev && !visited.has(nIdx)) {
          bestElev = elev[nIdx];
          bestDir = d;
          bestNext = nIdx;
        }
      }

      if (bestNext === -1) break; // Basin lake / local minimum
      riverOutDir[curr] = bestDir;
      curr = bestNext;
    }
  }

  // 5. Build WorldCell[] with 14-biome classification & resource flags
  const cells: WorldCell[] = new Array(total);
  for (let wy = 0; wy < height; wy++) {
    for (let wx = 0; wx < width; wx++) {
      const idx = wy * width + wx;
      const e = Math.round(elev[idx]) || 0;
      const t = Math.round(temp[idx]) || 0;
      const r = Math.round(rain[idx]) || 0;
      const d = Math.round(drain[idx]) || 0;
      const s = Math.round(sav[idx]) || 0;

      const biomeId = classifyBiome(e, t, r, d);
      const isEmbarkable = biomeId !== BiomeId.OCEAN && biomeId !== BiomeId.MOUNTAIN_PEAK;
      const riverFlow: 0 | 1 | 2 =
        biomeId === BiomeId.OCEAN
          ? 0
          : riverAccum[idx] >= 3
            ? 2
            : riverAccum[idx] >= 1
              ? 1
              : 0;

      let flags = 0;
      if (isEmbarkable) {
        const strataRoll = rng.next();
        if (strataRoll < 0.78 || e >= 150) flags |= WorldCellFlag.SHALLOW_METALS;
        if (e >= 120 || rng.next() < 0.65) flags |= WorldCellFlag.DEEP_METALS;
        if (d >= 35 || rng.next() < 0.55) flags |= WorldCellFlag.FLUX_STONE;
        if (
          biomeId === BiomeId.FOREST ||
          biomeId === BiomeId.SWAMP ||
          biomeId === BiomeId.FRESHWATER_MARSH ||
          biomeId === BiomeId.SHRUBLAND ||
          biomeId === BiomeId.HIGHLAND_HILLS ||
          biomeId === BiomeId.SAVANNA ||
          (biomeId === BiomeId.GRASSLAND && rng.next() < 0.6) ||
          (biomeId === BiomeId.TUNDRA && (r >= 15 || rng.next() < 0.45)) ||
          (biomeId === BiomeId.GLACIER && r >= 20 && rng.next() < 0.35) ||
          (biomeId === BiomeId.BADLANDS && r >= 5 && rng.next() < 0.3)
        ) {
          flags |= WorldCellFlag.HAS_TREES;
        }
      }

      const strataProfileId =
        ((e >= 220 ? 1 : 0) | ((d >= 50 ? 1 : 0) << 1) | (rng.nextInt(0, 15) << 2)) & 0xff;

      cells[idx] = {
        wx,
        wy,
        elevation: e,
        temperature: t,
        rainfall: r,
        drainage: d,
        savagery: s,
        biomeId,
        riverFlow,
        riverOutDir: biomeId === BiomeId.OCEAN ? -1 : riverOutDir[idx],
        strataProfileId,
        ownerFactionId: -1,
        flags,
        siteId: 0,
      };
    }
  }

  return { width, height, cells };
}

function isWorldViable(cells: readonly WorldCell[], width: number, height: number): boolean {
  let embarkableCount = 0;
  const biomesSeen = new Set<number>();
  for (const c of cells) {
    biomesSeen.add(c.biomeId);
    if (c.biomeId !== BiomeId.OCEAN && c.biomeId !== BiomeId.MOUNTAIN_PEAK) {
      embarkableCount += 1;
    }
  }
  if (embarkableCount < Math.floor(cells.length * 0.25)) return false;
  if (biomesSeen.size < 4) return false;

  // Must have at least one valid 2x2 embarkable valley
  for (let y = 0; y < height - 1; y++) {
    for (let x = 0; x < width - 1; x++) {
      const c0 = cells[y * width + x];
      const c1 = cells[y * width + (x + 1)];
      const c2 = cells[(y + 1) * width + x];
      const c3 = cells[(y + 1) * width + (x + 1)];
      if (
        c0.biomeId !== BiomeId.OCEAN &&
        c0.biomeId !== BiomeId.MOUNTAIN_PEAK &&
        c1.biomeId !== BiomeId.OCEAN &&
        c1.biomeId !== BiomeId.MOUNTAIN_PEAK &&
        c2.biomeId !== BiomeId.OCEAN &&
        c2.biomeId !== BiomeId.MOUNTAIN_PEAK &&
        c3.biomeId !== BiomeId.OCEAN &&
        c3.biomeId !== BiomeId.MOUNTAIN_PEAK
      ) {
        return true;
      }
    }
  }
  return false;
}

export function generateWorld(seed: number, size: 'tiny' | 'small'): GeneratedWorldGrid {
  let attemptSeed = seed | 0;
  for (let attempt = 0; attempt < 16; attempt++) {
    const candidate = buildWorldCandidate(attemptSeed, size);
    if (isWorldViable(candidate.cells, candidate.width, candidate.height) || attempt === 15) {
      return {
        seed: seed | 0,
        size,
        width: candidate.width,
        height: candidate.height,
        cells: candidate.cells,
        gridBuffer: packWorldGridBuffer(candidate.cells),
      };
    }
    attemptSeed = splitMix32(attemptSeed + 0x9e3779b9) | 0;
  }
  // Unreachable due to attempt === 15 fallback
  const fallback = buildWorldCandidate(seed | 0, size);
  return {
    seed: seed | 0,
    size,
    width: fallback.width,
    height: fallback.height,
    cells: fallback.cells,
    gridBuffer: packWorldGridBuffer(fallback.cells),
  };
}

export function getBiomeName(biomeId: number): string {
  return BIOME_NAMES[biomeId] ?? 'Unknown';
}
