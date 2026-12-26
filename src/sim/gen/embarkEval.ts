import {
  BIOME_NAMES,
  BiomeId,
  type FactionIdValue,
  WorldCellFlag,
} from '../../shared/constants';
import type {
  EmbarkFilter,
  EmbarkSitePreview,
  WorldCell,
} from '../../shared/types';

export function getSelectedWorldCells(
  cells: readonly WorldCell[],
  width: number,
  height: number,
  wx: number,
  wy: number,
  cursorSize: 2 | 3
): { cx: number; cy: number; selected: WorldCell[] } {
  const cx = Math.max(0, Math.min(width - cursorSize, Math.floor(wx)));
  const cy = Math.max(0, Math.min(height - cursorSize, Math.floor(wy)));
  const selected: WorldCell[] = [];

  for (let dy = 0; dy < cursorSize; dy++) {
    for (let dx = 0; dx < cursorSize; dx++) {
      selected.push(cells[(cy + dy) * width + (cx + dx)]);
    }
  }
  return { cx, cy, selected };
}

function isPassableWorldCell(c: WorldCell): boolean {
  return c.biomeId !== BiomeId.OCEAN && c.biomeId !== BiomeId.MOUNTAIN_PEAK;
}

function computeReachableFactions(
  cells: readonly WorldCell[],
  width: number,
  height: number,
  starts: readonly WorldCell[]
): FactionIdValue[] {
  const visited = new Uint8Array(cells.length);
  const queue: number[] = [];
  const found = new Set<FactionIdValue>();

  for (const s of starts) {
    if (!isPassableWorldCell(s)) continue;
    const idx = s.wy * width + s.wx;
    if (!visited[idx]) {
      visited[idx] = 1;
      queue.push(idx);
    }
  }

  let head = 0;
  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ];

  while (head < queue.length) {
    const currIdx = queue[head++];
    const c = cells[currIdx];
    if (c.ownerFactionId >= 0 && c.ownerFactionId <= 3) {
      found.add(c.ownerFactionId as FactionIdValue);
    }

    for (const [dx, dy] of dirs) {
      const nx = c.wx + dx;
      const ny = c.wy + dy;
      if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
      const nIdx = ny * width + nx;
      if (visited[nIdx]) continue;
      const nc = cells[nIdx];
      if (!isPassableWorldCell(nc)) continue;
      visited[nIdx] = 1;
      queue.push(nIdx);
    }
  }

  return Array.from(found).sort((a, b) => a - b);
}

export function evaluateEmbarkSite(
  cells: readonly WorldCell[],
  width: number,
  height: number,
  wx: number,
  wy: number,
  cursorSize: 2 | 3
): EmbarkSitePreview {
  const { cx, cy, selected } = getSelectedWorldCells(
    cells,
    width,
    height,
    wx,
    wy,
    cursorSize
  );

  const validCells = selected.filter(isPassableWorldCell);
  const biomeSet = new Set<string>();
  let minElev = Infinity;
  let maxElev = -Infinity;
  let sumElev = 0;
  let sumTemp = 0;
  let sumRain = 0;
  let sumSav = 0;

  for (const c of selected) {
    biomeSet.add(BIOME_NAMES[c.biomeId] ?? `Biome ${c.biomeId}`);
    if (c.elevation < minElev) minElev = c.elevation;
    if (c.elevation > maxElev) maxElev = c.elevation;
    sumElev += c.elevation;
    sumTemp += c.temperature;
    sumRain += c.rainfall;
    sumSav += c.savagery;
  }

  const count = Math.max(1, selected.length);
  const avgElevation = Math.round(sumElev / count);
  const avgTemperature = Math.round(sumTemp / count);
  const avgRainfall = Math.round(sumRain / count);
  const avgSavagery = Math.round(sumSav / count);

  if (validCells.length === 0) {
    return {
      wx: cx,
      wy: cy,
      cursorSize,
      valid: false,
      rejectReason: 'NO_VALID_LAND',
      rejectMessage: 'No valid valley or flat land for camp',
      biomes: Array.from(biomeSet),
      relief: 'Impassable',
      hasRiver: false,
      treeCover: 'None',
      soilDepth: 'None',
      shallowMetals: false,
      deepMetals: false,
      fluxStone: false,
      savageryLabel:
        avgSavagery < 35 ? 'Calm' : avgSavagery < 70 ? 'Moderate' : 'Savage',
      avgElevation,
      avgTemperature,
      avgRainfall,
      reachableFactions: [],
    };
  }

  const elevRange = maxElev - minElev;
  const relief: EmbarkSitePreview['relief'] =
    elevRange < 25 ? 'Flat' : elevRange < 60 ? 'Rolling' : 'Steep';

  const hasRiver = validCells.some((c) => c.riverFlow > 0);
  const treeCells = validCells.filter((c) => (c.flags & WorldCellFlag.HAS_TREES) !== 0).length;
  const hasForestOrSwamp = validCells.some(
    (c) => c.biomeId === BiomeId.FOREST || c.biomeId === BiomeId.SWAMP
  );
  const treeCover: EmbarkSitePreview['treeCover'] =
    hasForestOrSwamp || treeCells >= Math.ceil(validCells.length / 2)
      ? 'Dense'
      : treeCells > 0
        ? 'Sparse'
        : 'None';

  const validDrainAvg =
    validCells.reduce((acc, c) => acc + c.drainage, 0) / validCells.length;
  const allRocky = validCells.every((c) => c.biomeId === BiomeId.ROCKY_WASTELAND);
  const soilLayers = allRocky
    ? 0
    : Math.max(0, Math.min(4, Math.round((100 - validDrainAvg) / 25)));
  const soilDepth: EmbarkSitePreview['soilDepth'] =
    soilLayers === 0 ? 'None' : soilLayers <= 2 ? 'Shallow' : 'Deep';

  const shallowMetals = validCells.some(
    (c) => (c.flags & WorldCellFlag.SHALLOW_METALS) !== 0
  );
  const deepMetals = validCells.some(
    (c) => (c.flags & WorldCellFlag.DEEP_METALS) !== 0
  );
  const fluxStone = validCells.some(
    (c) => (c.flags & WorldCellFlag.FLUX_STONE) !== 0
  );

  const savageryLabel: EmbarkSitePreview['savageryLabel'] =
    avgSavagery < 35 ? 'Calm' : avgSavagery < 70 ? 'Moderate' : 'Savage';

  const reachableFactions = computeReachableFactions(
    cells,
    width,
    height,
    validCells
  );

  return {
    wx: cx,
    wy: cy,
    cursorSize,
    valid: true,
    biomes: Array.from(biomeSet),
    relief,
    hasRiver,
    treeCover,
    soilDepth,
    shallowMetals,
    deepMetals,
    fluxStone,
    savageryLabel,
    avgElevation,
    avgTemperature,
    avgRainfall,
    reachableFactions,
  };
}

export function findMatchingSites(
  cells: readonly WorldCell[],
  width: number,
  height: number,
  cursorSize: 2 | 3,
  filter: EmbarkFilter
): EmbarkSitePreview[] {
  const matches: Array<{ preview: EmbarkSitePreview; score: number }> = [];

  for (let wy = 0; wy <= height - cursorSize; wy++) {
    for (let wx = 0; wx <= width - cursorSize; wx++) {
      const preview = evaluateEmbarkSite(cells, width, height, wx, wy, cursorSize);
      if (!preview.valid) continue;

      if (filter.river && !preview.hasRiver) continue;
      if (filter.trees && filter.trees !== 'any') {
        if (filter.trees === 'dense' && preview.treeCover !== 'Dense') continue;
        if (filter.trees === 'sparse' && preview.treeCover === 'None') continue;
      }
      if (filter.soil && filter.soil !== 'any') {
        if (filter.soil === 'deep' && preview.soilDepth !== 'Deep') continue;
        if (filter.soil === 'shallow' && preview.soilDepth === 'None') continue;
      }
      if (filter.shallowMetals && !preview.shallowMetals) continue;
      if (filter.deepMetals && !preview.deepMetals) continue;
      if (filter.fluxStone && !preview.fluxStone) continue;
      if (filter.savagery && filter.savagery !== 'any') {
        if (preview.savageryLabel.toLowerCase() !== filter.savagery) continue;
      }

      let score = preview.reachableFactions.length * 3;
      if (preview.hasRiver) score += 4;
      if (preview.shallowMetals) score += 2;
      if (preview.deepMetals) score += 2;
      if (preview.fluxStone) score += 2;
      if (preview.treeCover === 'Dense') score += 2;
      if (preview.relief === 'Flat') score += 2;
      matches.push({ preview, score });
    }
  }

  matches.sort((a, b) => b.score - a.score);
  return matches.map((m) => m.preview);
}
