import {
  BiomeId,
  EXTRUSIVE_MATERIALS,
  FLUX_STONE_MATERIALS,
  FUEL_MATERIALS,
  GEM_MATERIALS,
  INTRUSIVE_MATERIALS,
  MAP_DEPTH,
  MAP_HEIGHT,
  MAP_WIDTH,
  METAMORPHIC_MATERIALS,
  MaterialId,
  type MaterialIdValue,
  SEDIMENTARY_MATERIALS,
  SHRUB_MATERIALS,
  SpriteId,
  TileFlag,
  TileShape,
} from '../../shared/constants';
import { Mulberry32, splitMix32 } from '../../shared/rng';
import type { CavernAnchor, EmbarkSitePreview, WorldCell } from '../../shared/types';
import type { WorldGrid } from '../world/WorldGrid';

export const SHALLOW_ORE_POOL: readonly MaterialIdValue[] = [
  MaterialId.VERDIGRIS_ORE,
  MaterialId.MALACHITE_ORE,
  MaterialId.TINSTONE_ORE,
  MaterialId.ZINCSPAR_ORE,
  MaterialId.LEADGLANCE_ORE,
  MaterialId.RUSTSPIRE_ORE,
];

export const DEEP_ORE_POOL: readonly MaterialIdValue[] = [
  MaterialId.REDHEMATITE_ORE,
  MaterialId.RUSTSPIRE_ORE,
  MaterialId.NICKELSPAR_ORE,
  MaterialId.GLIMMERVEIN_ORE,
  MaterialId.LEADGLANCE_ORE,
  MaterialId.SUNFLAKE_ORE,
];

export const ABYSSAL_ORE_POOL: readonly MaterialIdValue[] = [
  MaterialId.REDHEMATITE_ORE,
  MaterialId.NICKELSPAR_ORE,
  MaterialId.GLIMMERVEIN_ORE,
  MaterialId.SUNFLAKE_ORE,
  MaterialId.STARVEIN_ORE,
];

export interface LocalMapResult {
  surfaceZ: number;
  clearingCenter: { x: number; y: number; z: number };
  cartPos: { x: number; y: number; z: number };
  treeCount: number;
  shrubCount: number;
  veinTileCount: number;
  gemTileCount: number;
  cavernAnchors: CavernAnchor[];
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function noise2D(x: number, y: number, seed: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);

  const hash = (hx: number, hy: number): number => {
    const h = splitMix32((hx * 374761393 + hy * 668265263 + seed) | 0);
    return (h & 0xffff) / 65535;
  };

  const v00 = hash(ix, iy);
  const v10 = hash(ix + 1, iy);
  const v01 = hash(ix, iy + 1);
  const v11 = hash(ix + 1, iy + 1);
  const a = v00 + (v10 - v00) * sx;
  const b = v01 + (v11 - v01) * sx;
  return a + (b - a) * sy;
}

function pickPrimaryBiome(selectedCells: readonly WorldCell[]): number {
  for (const c of selectedCells) {
    if (c.biomeId !== BiomeId.OCEAN && c.biomeId !== BiomeId.MOUNTAIN_PEAK) {
      return c.biomeId;
    }
  }
  return BiomeId.GRASSLAND;
}

function pickSoilMaterial(biomeId: number, rng: Mulberry32): MaterialIdValue {
  switch (biomeId) {
    case BiomeId.SAND_DESERT:
    case BiomeId.BADLANDS:
      return MaterialId.DUNE_SAND;
    case BiomeId.SWAMP:
    case BiomeId.FRESHWATER_MARSH:
      return rng.next() < 0.6 ? MaterialId.PEAT : MaterialId.RIVER_SILT;
    case BiomeId.SAVANNA:
    case BiomeId.HIGHLAND_HILLS:
      return rng.next() < 0.35 ? MaterialId.POTTERS_CLAY : MaterialId.TOPSOIL_LOAM;
    default:
      return rng.next() < 0.2 ? MaterialId.POTTERS_CLAY : MaterialId.TOPSOIL_LOAM;
  }
}

function pickSurfaceFloorMaterial(biomeId: number, soilMat: MaterialIdValue): MaterialIdValue {
  if (
    biomeId === BiomeId.SAND_DESERT ||
    biomeId === BiomeId.BADLANDS
  ) {
    return MaterialId.DUNE_SAND;
  }
  if (biomeId === BiomeId.ROCKY_WASTELAND) {
    return MaterialId.SILT_SHALE;
  }
  if (biomeId === BiomeId.GLACIER || biomeId === BiomeId.TUNDRA) {
    return soilMat;
  }
  return MaterialId.GRASS_TURF;
}

export function pickBiomeTree(biomeId: number, rng: Mulberry32): MaterialIdValue {
  switch (biomeId) {
    case BiomeId.SAND_DESERT:
      return MaterialId.DUNE_PALM;
    case BiomeId.BADLANDS:
    case BiomeId.ROCKY_WASTELAND:
      return rng.next() < 0.7 ? MaterialId.ASHWOOD_TREE : MaterialId.DUNE_PALM;
    case BiomeId.SAVANNA:
      return rng.pick([
        MaterialId.DUNE_PALM,
        MaterialId.DUNE_PALM,
        MaterialId.ASHWOOD_TREE,
        MaterialId.EMBER_MAPLE,
      ]);
    case BiomeId.TUNDRA:
    case BiomeId.GLACIER:
      return rng.pick([
        MaterialId.GLACIER_SPRUCE,
        MaterialId.GLACIER_SPRUCE,
        MaterialId.FROST_LARCH,
        MaterialId.HIGHLAND_PINE,
      ]);
    case BiomeId.SWAMP:
    case BiomeId.FRESHWATER_MARSH:
      return rng.pick([
        MaterialId.BOG_WILLOW,
        MaterialId.BOG_WILLOW,
        MaterialId.WEEPING_ALDER,
        MaterialId.TIDE_MANGROVE,
      ]);
    case BiomeId.HIGHLAND_HILLS:
      return rng.pick([
        MaterialId.STONEHEART_CEDAR,
        MaterialId.STONEHEART_CEDAR,
        MaterialId.HIGHLAND_PINE,
        MaterialId.SILVER_BIRCH,
        MaterialId.DEEP_IRONWOOD,
      ]);
    default:
      return rng.pick([
        MaterialId.IRONBARK_OAK,
        MaterialId.SILVER_BIRCH,
        MaterialId.SUNAPPLE_TREE,
        MaterialId.EMBER_MAPLE,
        MaterialId.STONEHEART_CEDAR,
        MaterialId.DEEP_IRONWOOD,
      ]);
  }
}

export function generateLocalMap(
  grid: WorldGrid,
  seed: number,
  preview: EmbarkSitePreview,
  selectedCells: readonly WorldCell[]
): LocalMapResult {
  const rng = new Mulberry32(splitMix32(seed ^ 0x8a4d2c1b));
  grid.clear();

  const primaryBiome = pickPrimaryBiome(selectedCells);
  const validCells = selectedCells.filter(
    (c) => c.biomeId !== BiomeId.OCEAN && c.biomeId !== BiomeId.MOUNTAIN_PEAK
  );
  const avgDrain =
    validCells.length > 0
      ? validCells.reduce((s, c) => s + c.drainage, 0) / validCells.length
      : 50;
  const soilDepth =
    primaryBiome === BiomeId.ROCKY_WASTELAND
      ? 0
      : clamp(Math.round((100 - avgDrain) / 25), 0, 4);

  // Staging clearing center at (48, 48)
  const cx = 48;
  const cy = 48;
  const stagingZ = clamp(
    52 + Math.round((preview.avgElevation - 150) / 50),
    51,
    56
  );
  const reliefAmp =
    preview.relief === 'Flat' ? 2 : preview.relief === 'Rolling' ? 4 : 6;

  // 1. Compute smooth surfaceZ in [50..58]
  const surfaceZMap = new Uint8Array(MAP_WIDTH * MAP_HEIGHT);
  for (let y = 0; y < MAP_HEIGHT; y++) {
    for (let x = 0; x < MAP_WIDTH; x++) {
      const distClearing = Math.max(Math.abs(x - cx), Math.abs(y - cy));
      if (distClearing <= 5) {
        surfaceZMap[y * MAP_WIDTH + x] = stagingZ;
      } else {
        const n1 = noise2D(x * 0.06, y * 0.06, seed);
        const n2 = noise2D(x * 0.14 + 19, y * 0.14 + 7, seed + 17) * 0.4;
        const raw = (n1 * 0.72 + n2 * 0.28 - 0.5) * 2 * reliefAmp;
        const blend = clamp((distClearing - 5) / 8, 0, 1);
        const z = Math.round(stagingZ + raw * blend);
        surfaceZMap[y * MAP_WIDTH + x] = clamp(z, 50, 58);
      }
    }
  }

  // Smooth step discontinuities so adjacent tiles differ by at most 1z
  for (let pass = 0; pass < 3; pass++) {
    for (let y = 1; y < MAP_HEIGHT - 1; y++) {
      for (let x = 1; x < MAP_WIDTH - 1; x++) {
        if (Math.max(Math.abs(x - cx), Math.abs(y - cy)) <= 4) continue;
        const idx = y * MAP_WIDTH + x;
        const cur = surfaceZMap[idx];
        const avg = Math.round(
          (surfaceZMap[idx - 1] +
            surfaceZMap[idx + 1] +
            surfaceZMap[idx - MAP_WIDTH] +
            surfaceZMap[idx + MAP_WIDTH]) /
            4
        );
        if (Math.abs(cur - avg) > 1) {
          surfaceZMap[idx] = clamp(cur + Math.sign(avg - cur), 50, 58);
        }
      }
    }
  }

  // 2. Choose stratum rock palettes for this embark site
  let upperSedMat =
    (primaryBiome === BiomeId.BADLANDS || primaryBiome === BiomeId.SAND_DESERT) &&
    rng.next() < 0.6
      ? MaterialId.RED_SANDSTONE
      : rng.pick(SEDIMENTARY_MATERIALS);
  let upperSedAlt = rng.pick(
    SEDIMENTARY_MATERIALS.filter((m) => m !== upperSedMat)
  );
  if (
    preview.fluxStone &&
    !FLUX_STONE_MATERIALS.includes(upperSedMat) &&
    !FLUX_STONE_MATERIALS.includes(upperSedAlt)
  ) {
    upperSedAlt = rng.next() < 0.45 ? MaterialId.CALCITE_SPAR : rng.pick(FLUX_STONE_MATERIALS);
  }
  const upperExtMat = rng.pick(EXTRUSIVE_MATERIALS);
  const useExtrusivePocket = preview.avgElevation >= 200 || rng.next() < 0.35;
  const midMetaMat = rng.pick(METAMORPHIC_MATERIALS);
  const midMetaAlt = rng.pick(
    METAMORPHIC_MATERIALS.filter((m) => m !== midMetaMat)
  );
  const deepIntMat = rng.pick(INTRUSIVE_MATERIALS);
  const deepIntAlt = rng.pick(
    INTRUSIVE_MATERIALS.filter((m) => m !== deepIntMat)
  );
  const soilMat = pickSoilMaterial(primaryBiome, rng);
  const surfaceFloorMat = pickSurfaceFloorMaterial(primaryBiome, soilMat);

  // 3. Fill bedrock, stone strata, soil, surface floor, and open air
  for (let y = 0; y < MAP_HEIGHT; y++) {
    for (let x = 0; x < MAP_WIDTH; x++) {
      const sz = surfaceZMap[y * MAP_WIDTH + x];
      const isExtrusiveZone =
        useExtrusivePocket && noise2D(x * 0.08 + 5, y * 0.08 + 11, seed + 99) > 0.72;

      for (let z = 0; z < MAP_DEPTH; z++) {
        const idx = grid.index(x, y, z);
        if (z === 0) {
          grid.shape[idx] = TileShape.WALL;
          grid.materialId[idx] = MaterialId.BEDROCK;
          grid.flags[idx] = 0;
        } else if (z < sz) {
          grid.shape[idx] = TileShape.WALL;
          grid.flags[idx] = 0;
          const depthBelowSurface = sz - z;
          if (depthBelowSurface <= soilDepth) {
            grid.materialId[idx] = soilMat;
          } else if (z >= 36) {
            // Upper: 80% Sedimentary, 20% Igneous Extrusive
            if (isExtrusiveZone && rng.next() < 0.75) {
              grid.materialId[idx] = upperExtMat;
            } else {
              grid.materialId[idx] = rng.next() < 0.7 ? upperSedMat : upperSedAlt;
            }
          } else if (z >= 18) {
            // Mid: Metamorphic
            grid.materialId[idx] = rng.next() < 0.7 ? midMetaMat : midMetaAlt;
          } else {
            // Deep: Igneous Intrusive
            grid.materialId[idx] = rng.next() < 0.65 ? deepIntMat : deepIntAlt;
          }
        } else if (z === sz) {
          grid.shape[idx] = TileShape.FLOOR;
          grid.materialId[idx] = surfaceFloorMat;
          grid.flags[idx] =
            TileFlag.OUTSIDE | TileFlag.LIGHT_ABOVE_GROUND | TileFlag.REVEALED;
        } else {
          grid.shape[idx] = TileShape.OPEN_SPACE;
          grid.materialId[idx] = MaterialId.AIR;
          grid.flags[idx] =
            TileFlag.OUTSIDE | TileFlag.LIGHT_ABOVE_GROUND | TileFlag.REVEALED;
        }
      }
    }
  }

  // 4. Carve natural RAMP tiles along 1-z elevation steps
  const cardinals = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];
  for (let y = 1; y < MAP_HEIGHT - 1; y++) {
    for (let x = 1; x < MAP_WIDTH - 1; x++) {
      const sz = surfaceZMap[y * MAP_WIDTH + x];
      const idx = grid.index(x, y, sz);
      if (grid.shape[idx] !== TileShape.FLOOR) continue;

      let needsRamp = false;
      for (const [dx, dy] of cardinals) {
        const nsz = surfaceZMap[(y + dy) * MAP_WIDTH + (x + dx)];
        if (nsz === sz + 1) {
          needsRamp = true;
          break;
        }
      }
      if (needsRamp) {
        grid.shape[idx] = TileShape.RAMP;
      }
    }
  }

  // 5. Meandering 12-28-tile Ore Veins & Fuel Veins (depth-stratified rarity + clustering)
  let veinTileCount = 0;
  let hasStarvein = false;
  const veinCount = 8 + (preview.shallowMetals ? 4 : 0) + (preview.deepMetals ? 4 : 0);
  for (let v = 0; v < veinCount; v++) {
    const isFuel = v < 2;
    const isShallow = !isFuel && v % 2 === 0;
    const zMin = isFuel ? 38 : isShallow ? 35 : 2;
    const zMax = isFuel
      ? Math.max(38, stagingZ - soilDepth - 1)
      : isShallow
        ? Math.max(35, stagingZ - soilDepth - 2)
        : 24;
    if (zMax < zMin) continue;

    const vz = rng.nextInt(zMin, zMax);
    let vx = rng.nextInt(8, MAP_WIDTH - 9);
    let vy = rng.nextInt(8, MAP_HEIGHT - 9);
    const len = rng.nextInt(12, 28);

    let mat: MaterialIdValue;
    if (isFuel) {
      mat = rng.pick(FUEL_MATERIALS);
    } else if (isShallow) {
      mat = rng.pick(SHALLOW_ORE_POOL);
    } else if (vz <= 16) {
      const candidate = rng.pick(ABYSSAL_ORE_POOL);
      if (candidate === MaterialId.STARVEIN_ORE) {
        if (!hasStarvein && (preview.deepMetals || rng.next() < 0.45)) {
          mat = MaterialId.STARVEIN_ORE;
          hasStarvein = true;
        } else {
          mat = rng.pick(DEEP_ORE_POOL);
        }
      } else {
        mat = candidate;
      }
    } else {
      mat = rng.pick(DEEP_ORE_POOL);
    }

    let dirX = rng.next() < 0.5 ? 1 : -1;
    let dirY = rng.next() < 0.5 ? 1 : -1;

    for (let step = 0; step < len; step++) {
      if (vx < 2 || vx >= MAP_WIDTH - 2 || vy < 2 || vy >= MAP_HEIGHT - 2) break;
      const idx = grid.index(vx, vy, vz);
      if (grid.shape[idx] === TileShape.WALL && grid.materialId[idx] !== MaterialId.BEDROCK) {
        grid.materialId[idx] = mat;
        veinTileCount += 1;
      }
      if (rng.next() < 0.45 && vx + 1 < MAP_WIDTH - 2) {
        const idx2 = grid.index(vx + 1, vy, vz);
        if (grid.shape[idx2] === TileShape.WALL && grid.materialId[idx2] !== MaterialId.BEDROCK) {
          grid.materialId[idx2] = mat;
          veinTileCount += 1;
        }
      }
      if (rng.next() < 0.25 && vy + 1 < MAP_HEIGHT - 2) {
        const idx3 = grid.index(vx, vy + 1, vz);
        if (grid.shape[idx3] === TileShape.WALL && grid.materialId[idx3] !== MaterialId.BEDROCK) {
          grid.materialId[idx3] = mat;
          veinTileCount += 1;
        }
      }

      if (rng.next() < 0.3) dirX = rng.nextInt(-1, 1);
      if (rng.next() < 0.3) dirY = rng.nextInt(-1, 1);
      if (dirX === 0 && dirY === 0) dirX = 1;
      vx += dirX;
      vy += dirY;
    }
  }

  // 6. 3-7-tile circular Gem Clusters (Starlight Diamond in Dark Gabbro)
  let gemTileCount = 0;
  for (let c = 0; c < 6; c++) {
    const gz = rng.nextInt(2, 42);
    const gx = rng.nextInt(6, MAP_WIDTH - 7);
    const gy = rng.nextInt(6, MAP_HEIGHT - 7);
    const targetCount = rng.nextInt(3, 7);
    let mat = rng.pick(GEM_MATERIALS);

    const centerIdx = grid.index(gx, gy, gz);
    if (grid.materialId[centerIdx] === MaterialId.DARK_GABBRO) {
      mat = MaterialId.STARLIGHT_DIAMOND_CLUSTER;
    }

    const offsets = [
      [0, 0],
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
      [1, 1],
      [-1, -1],
    ];
    for (let i = 0; i < targetCount; i++) {
      const [ox, oy] = offsets[i];
      const tx = gx + ox;
      const ty = gy + oy;
      if (!grid.inBounds(tx, ty, gz)) continue;
      const idx = grid.index(tx, ty, gz);
      if (grid.shape[idx] === TileShape.WALL && grid.materialId[idx] !== MaterialId.BEDROCK) {
        grid.materialId[idx] = mat;
        gemTileCount += 1;
      }
    }
  }

  // 7. Static 1-2z depressed river channel + River Silt / Dune Sand banks
  const riverCenterByY = new Int16Array(MAP_HEIGHT).fill(-1);
  if (preview.hasRiver) {
    const bankMat =
      primaryBiome === BiomeId.SAND_DESERT || primaryBiome === BiomeId.BADLANDS
        ? MaterialId.DUNE_SAND
        : MaterialId.RIVER_SILT;

    for (let y = 0; y < MAP_HEIGHT; y++) {
      const rcx = clamp(
        Math.round(68 + Math.sin(y * 0.11 + (seed % 7)) * 3),
        58,
        MAP_WIDTH - 6
      );
      riverCenterByY[y] = rcx;
      const isFord = y >= 45 && y <= 50;

      for (let dx = -2; dx <= 2; dx++) {
        const rx = rcx + dx;
        if (rx < 0 || rx >= MAP_WIDTH) continue;
        const sz = surfaceZMap[y * MAP_WIDTH + rx];

        if (Math.abs(dx) <= 1) {
          const riverZ = Math.max(49, sz - 1);
          const rIdx = grid.index(rx, y, riverZ);
          grid.shape[rIdx] = isFord ? TileShape.RIVER_FORD : TileShape.RIVER_DEEP;
          grid.materialId[rIdx] = isFord ? MaterialId.RIVER_FORD : MaterialId.RIVER_DEEP;
          grid.flags[rIdx] =
            TileFlag.OUTSIDE | TileFlag.LIGHT_ABOVE_GROUND | TileFlag.REVEALED;

          // Clear above river
          for (let az = riverZ + 1; az < MAP_DEPTH; az++) {
            const aIdx = grid.index(rx, y, az);
            grid.shape[aIdx] = TileShape.OPEN_SPACE;
            grid.materialId[aIdx] = MaterialId.AIR;
            grid.flags[aIdx] =
              TileFlag.OUTSIDE | TileFlag.LIGHT_ABOVE_GROUND | TileFlag.REVEALED;
          }
        } else {
          const bIdx = grid.index(rx, y, sz);
          if (grid.shape[bIdx] === TileShape.FLOOR) {
            grid.materialId[bIdx] = bankMat;
          }
        }
      }
    }
  }

  // 8. Surface Trees (2-3z trunks + 3x3 canopy, straight Dune Palm)
  let treeCount = 0;
  const targetTrees =
    preview.treeCover === 'Dense' ? 55 : preview.treeCover === 'Sparse' ? 22 : 0;

  for (let i = 0; i < targetTrees * 3 && treeCount < targetTrees; i++) {
    const tx = rng.nextInt(4, MAP_WIDTH - 5);
    const ty = rng.nextInt(4, MAP_HEIGHT - 5);
    // Avoid 9x9 staging clearing + apron
    if (Math.abs(tx - cx) <= 6 && Math.abs(ty - cy) <= 6) continue;
    // Avoid river
    const rcx = riverCenterByY[ty];
    if (rcx >= 0 && Math.abs(tx - rcx) <= 4) continue;

    const sz = surfaceZMap[ty * MAP_WIDTH + tx];
    const baseIdx = grid.index(tx, ty, sz);
    if (grid.shape[baseIdx] !== TileShape.FLOOR) continue;

    // Avoid overlapping existing trunks
    let overlap = false;
    for (let oy = -2; oy <= 2 && !overlap; oy++) {
      for (let ox = -2; ox <= 2; ox++) {
        if (!grid.inBounds(tx + ox, ty + oy, sz)) continue;
        if (grid.shape[grid.index(tx + ox, ty + oy, sz)] === TileShape.TREE_TRUNK) {
          overlap = true;
          break;
        }
      }
    }
    if (overlap) continue;

    const treeMat = pickBiomeTree(primaryBiome, rng);
    const trunkHeight = rng.nextInt(2, 3);
    for (let h = 0; h < trunkHeight; h++) {
      const tz = sz + h;
      if (tz >= MAP_DEPTH - 1) break;
      const tIdx = grid.index(tx, ty, tz);
      grid.shape[tIdx] = TileShape.TREE_TRUNK;
      grid.materialId[tIdx] = treeMat;
    }

    const canopyZ = Math.min(MAP_DEPTH - 1, sz + trunkHeight);
    if (treeMat !== MaterialId.DUNE_PALM) {
      for (let oy = -1; oy <= 1; oy++) {
        for (let ox = -1; ox <= 1; ox++) {
          const nx = tx + ox;
          const ny = ty + oy;
          if (!grid.inBounds(nx, ny, canopyZ)) continue;
          const cIdx = grid.index(nx, ny, canopyZ);
          if (grid.shape[cIdx] === TileShape.OPEN_SPACE) {
            grid.shape[cIdx] = TileShape.TREE_CANOPY;
            grid.materialId[cIdx] = treeMat;
          }
        }
      }
    } else {
      // Straight Dune Palm crown (1x1)
      const cIdx = grid.index(tx, ty, canopyZ);
      if (grid.shape[cIdx] === TileShape.OPEN_SPACE) {
        grid.shape[cIdx] = TileShape.TREE_CANOPY;
        grid.materialId[cIdx] = treeMat;
      }
    }

    treeCount += 1;
  }

  // 9. Wild Shrubs (8-15 shrubs in patches)
  let shrubCount = 0;
  const patchCount = primaryBiome === BiomeId.SAND_DESERT ? 2 : 5;
  for (let p = 0; p < patchCount; p++) {
    const px = rng.nextInt(8, MAP_WIDTH - 9);
    const py = rng.nextInt(8, MAP_HEIGHT - 9);
    const shrubMat = rng.pick(SHRUB_MATERIALS);
    const count = rng.nextInt(2, 4);
    for (let s = 0; s < count; s++) {
      const sx = clamp(px + rng.nextInt(-2, 2), 2, MAP_WIDTH - 3);
      const sy = clamp(py + rng.nextInt(-2, 2), 2, MAP_HEIGHT - 3);
      if (Math.abs(sx - cx) <= 5 && Math.abs(sy - cy) <= 5) continue;
      const sz = surfaceZMap[sy * MAP_WIDTH + sx];
      const idx = grid.index(sx, sy, sz);
      if (grid.shape[idx] === TileShape.FLOOR && grid.overlay[idx] === 0) {
        grid.materialId[idx] = shrubMat;
        grid.overlay[idx] = SpriteId.SHRUB_BERRY;
        shrubCount += 1;
      }
    }
  }

  // 10. Flat 9x9 Embark Staging Clearing (44..52, 44..52, stagingZ) + SUPPLY_CART
  for (let y = cy - 4; y <= cy + 4; y++) {
    for (let x = cx - 4; x <= cx + 4; x++) {
      const idx = grid.index(x, y, stagingZ);
      grid.shape[idx] = TileShape.FLOOR;
      grid.materialId[idx] = surfaceFloorMat;
      grid.overlay[idx] = 0;
      grid.flags[idx] =
        TileFlag.OUTSIDE | TileFlag.LIGHT_ABOVE_GROUND | TileFlag.REVEALED;
    }
  }

  const cartIdx = grid.index(cx, cy, stagingZ);
  grid.shape[cartIdx] = TileShape.CONSTRUCTED_FLOOR;
  grid.materialId[cartIdx] = MaterialId.SUPPLY_CART;
  grid.overlay[cartIdx] = SpriteId.FURNITURE_CRATE;
  grid.flags[cartIdx] |= TileFlag.CONSTRUCTED;

  // 11. Carve Two Underground Cavern Layers (all HIDDEN: flags = 0)
  const cavernAnchors: CavernAnchor[] = [];

  const carveCavernLayer = (
    layer: 1 | 2,
    zFloor: number,
    zCeilMax: number,
    seedOffset: number,
    floorStoneMat: MaterialIdValue,
    isFungal: boolean
  ): void => {
    const ceilMap = new Uint8Array(MAP_WIDTH * MAP_HEIGHT);
    const floorCandidates: Array<{ x: number; y: number; ceilZ: number }> = [];
    const wallBorderTiles: Array<{ x: number; y: number; z: number }> = [];

    for (let y = 3; y < MAP_HEIGHT - 3; y++) {
      for (let x = 3; x < MAP_WIDTH - 3; x++) {
        const edgeDist = Math.min(x - 3, MAP_WIDTH - 4 - x, y - 3, MAP_HEIGHT - 4 - y);
        const borderFade = clamp(edgeDist / 6, 0, 1);
        const c1 = noise2D(x * 0.075 + 11, y * 0.075 + 23, seed + seedOffset);
        const c2 = noise2D(x * 0.16 + 3, y * 0.16 + 17, seed + seedOffset + 6);
        const chamberVal = (c1 * 0.72 + c2 * 0.28) * borderFade;

        if (chamberVal <= 0.35) continue;

        const pillarNoise = noise2D(
          x * 0.24 + 41,
          y * 0.24 + 59,
          seed + seedOffset + 12
        );
        if (pillarNoise > 0.74) {
          // Supporting stone pillar spanning floor to ceiling
          for (let z = zFloor; z <= zCeilMax; z++) {
            const pIdx = grid.index(x, y, z);
            grid.shape[pIdx] = TileShape.WALL;
            grid.flags[pIdx] = 0;
          }
          continue;
        }

        const vaultRatio = clamp((chamberVal - 0.35) / 0.34, 0, 1);
        const ceilZ = clamp(
          Math.round(zFloor + 2 + vaultRatio * (zCeilMax - zFloor - 2)),
          zFloor + 2,
          zCeilMax
        );
        ceilMap[y * MAP_WIDTH + x] = ceilZ;

        const poolNoise = noise2D(
          x * 0.12 + 71,
          y * 0.12 + 83,
          seed + seedOffset + 16
        );
        const mossNoise = noise2D(
          x * 0.19 + 29,
          y * 0.19 + 47,
          seed + seedOffset + 22
        );

        const fIdx = grid.index(x, y, zFloor);
        if (poolNoise > 0.71 && ceilZ >= zFloor + 4) {
          grid.shape[fIdx] =
            poolNoise < 0.75 ? TileShape.RIVER_FORD : TileShape.RIVER_DEEP;
          grid.materialId[fIdx] = MaterialId.CAVERN_POOL;
          grid.flags[fIdx] = 0;
        } else {
          grid.shape[fIdx] = TileShape.FLOOR;
          grid.materialId[fIdx] =
            isFungal && mossNoise > 0.43 ? MaterialId.GLOOM_MOSS : floorStoneMat;
          grid.flags[fIdx] = 0;
          floorCandidates.push({ x, y, ceilZ });
        }

        for (let z = zFloor + 1; z <= ceilZ; z++) {
          const aIdx = grid.index(x, y, z);
          grid.shape[aIdx] = TileShape.OPEN_SPACE;
          grid.materialId[aIdx] = MaterialId.AIR;
          grid.flags[aIdx] = 0;
        }
      }
    }

    // Collect wall tiles orthogonally bordering open cavern space for mineral/crystal outcrops
    for (let y = 3; y < MAP_HEIGHT - 3; y++) {
      for (let x = 3; x < MAP_WIDTH - 3; x++) {
        if (ceilMap[y * MAP_WIDTH + x] !== 0) continue;
        let touchesAir = false;
        for (const [dx, dy] of cardinals) {
          if (ceilMap[(y + dy) * MAP_WIDTH + (x + dx)] > 0) {
            touchesAir = true;
            break;
          }
        }
        if (touchesAir) {
          for (let z = zFloor; z <= Math.min(zCeilMax - 2, zFloor + 4); z += 2) {
            const wIdx = grid.index(x, y, z);
            if (grid.shape[wIdx] === TileShape.WALL && grid.materialId[wIdx] !== MaterialId.BEDROCK) {
              wallBorderTiles.push({ x, y, z });
            }
          }
        }
      }
    }

    if (isFungal) {
      // Giant fungi: Lantern-Cap and Spore-Stalk
      let fungiPlaced = 0;
      const targetFungi = 28;
      for (let i = 0; i < floorCandidates.length && fungiPlaced < targetFungi; i++) {
        const pick = floorCandidates[rng.nextInt(0, floorCandidates.length - 1)];
        if (pick.ceilZ < zFloor + 3) continue;
        const baseIdx = grid.index(pick.x, pick.y, zFloor);
        if (grid.shape[baseIdx] !== TileShape.FLOOR) continue;

        let nearbyTrunk = false;
        for (let oy = -2; oy <= 2 && !nearbyTrunk; oy++) {
          for (let ox = -2; ox <= 2; ox++) {
            const nx = pick.x + ox;
            const ny = pick.y + oy;
            if (!grid.inBounds(nx, ny, zFloor)) continue;
            if (grid.shape[grid.index(nx, ny, zFloor)] === TileShape.TREE_TRUNK) {
              nearbyTrunk = true;
              break;
            }
          }
        }
        if (nearbyTrunk) continue;

        const fungusMat =
          fungiPlaced % 2 === 0 ? MaterialId.LANTERN_CAP : MaterialId.SPORE_STALK;
        const trunkH = pick.ceilZ >= zFloor + 4 && rng.next() < 0.5 ? 2 : 1;
        for (let h = 0; h < trunkH; h++) {
          const tIdx = grid.index(pick.x, pick.y, zFloor + h);
          grid.shape[tIdx] = TileShape.TREE_TRUNK;
          grid.materialId[tIdx] = fungusMat;
          grid.flags[tIdx] = 0;
        }
        const capZ = zFloor + trunkH;
        for (let oy = -1; oy <= 1; oy++) {
          for (let ox = -1; ox <= 1; ox++) {
            const nx = pick.x + ox;
            const ny = pick.y + oy;
            if (!grid.inBounds(nx, ny, capZ)) continue;
            const cIdx = grid.index(nx, ny, capZ);
            if (grid.shape[cIdx] === TileShape.OPEN_SPACE) {
              grid.shape[cIdx] = TileShape.TREE_CANOPY;
              grid.materialId[cIdx] = fungusMat;
              grid.flags[cIdx] = 0;
            }
          }
        }
        fungiPlaced++;
      }

      // Glow-Crystal clusters along Upper Fungal Cavern walls/pillars
      const crystalClusters = Math.min(14, wallBorderTiles.length);
      for (let c = 0; c < crystalClusters; c++) {
        const seedTile = wallBorderTiles[rng.nextInt(0, wallBorderTiles.length - 1)];
        const clusterOffsets: ReadonlyArray<[number, number, number]> = [
          [0, 0, 0],
          [1, 0, 0],
          [0, 1, 0],
          [0, 0, 1],
        ];
        const count = rng.nextInt(2, 4);
        for (let k = 0; k < count; k++) {
          const [ox, oy, oz] = clusterOffsets[k];
          const tx = seedTile.x + ox;
          const ty = seedTile.y + oy;
          const tz = seedTile.z + oz;
          if (!grid.inBounds(tx, ty, tz)) continue;
          const idx = grid.index(tx, ty, tz);
          if (grid.shape[idx] === TileShape.WALL && grid.materialId[idx] !== MaterialId.BEDROCK) {
            grid.materialId[idx] = MaterialId.GLOW_CRYSTAL;
            grid.flags[idx] = 0;
          }
        }
      }
    } else {
      // Deep Echo Cavern: Obsidian-Glass outcrops & Starvein ore veins
      const obsidianOutcrops = Math.min(16, wallBorderTiles.length);
      for (let o = 0; o < obsidianOutcrops; o++) {
        const seedTile = wallBorderTiles[rng.nextInt(0, wallBorderTiles.length - 1)];
        const count = rng.nextInt(2, 5);
        let ox = seedTile.x;
        let oy = seedTile.y;
        const oz = seedTile.z;
        for (let k = 0; k < count; k++) {
          if (!grid.inBounds(ox, oy, oz)) break;
          const idx = grid.index(ox, oy, oz);
          if (grid.shape[idx] === TileShape.WALL && grid.materialId[idx] !== MaterialId.BEDROCK) {
            grid.materialId[idx] = MaterialId.OBSIDIAN_GLASS;
            grid.flags[idx] = 0;
          }
          ox += rng.nextInt(-1, 1);
          oy += rng.nextInt(-1, 1);
        }
      }

      const starveinVeins = Math.min(8, wallBorderTiles.length);
      for (let s = 0; s < starveinVeins; s++) {
        const seedTile = wallBorderTiles[rng.nextInt(0, wallBorderTiles.length - 1)];
        const count = rng.nextInt(3, 6);
        let sx = seedTile.x;
        let sy = seedTile.y;
        const sz = seedTile.z;
        for (let k = 0; k < count; k++) {
          if (!grid.inBounds(sx, sy, sz)) break;
          const idx = grid.index(sx, sy, sz);
          if (grid.shape[idx] === TileShape.WALL && grid.materialId[idx] !== MaterialId.BEDROCK) {
            grid.materialId[idx] = MaterialId.STARVEIN_ORE;
            grid.flags[idx] = 0;
          }
          sx += rng.nextInt(-1, 1);
          sy += rng.nextInt(-1, 1);
        }
      }
    }

    // Export well-spaced floor anchors for deep creature spawning
    const maxAnchors = 16;
    const step = Math.max(1, Math.floor(floorCandidates.length / maxAnchors));
    for (let i = 0; i < floorCandidates.length && cavernAnchors.filter((a) => a.layer === layer).length < maxAnchors; i += step) {
      const cand = floorCandidates[i];
      const fIdx = grid.index(cand.x, cand.y, zFloor);
      const aboveIdx = grid.index(cand.x, cand.y, zFloor + 1);
      if (
        grid.shape[fIdx] === TileShape.FLOOR &&
        grid.shape[aboveIdx] === TileShape.OPEN_SPACE
      ) {
        cavernAnchors.push({ x: cand.x, y: cand.y, z: zFloor, layer });
      }
    }
  };

  carveCavernLayer(1, 26, 34, 301, midMetaMat, true);
  carveCavernLayer(2, 8, 16, 401, deepIntMat, false);

  return {
    surfaceZ: stagingZ,
    clearingCenter: { x: cx, y: cy, z: stagingZ },
    cartPos: { x: cx, y: cy, z: stagingZ },
    treeCount,
    shrubCount,
    veinTileCount,
    gemTileCount,
    cavernAnchors,
  };
}
