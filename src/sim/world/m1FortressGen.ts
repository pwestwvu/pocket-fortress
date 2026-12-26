import {
  MAP_DEPTH,
  MAP_HEIGHT,
  MAP_WIDTH,
  MaterialId,
  SpriteId,
  TileFlag,
  TileShape,
} from '../../shared/constants';
import type { Mulberry32 } from '../../shared/rng';
import type { WorldGrid } from './WorldGrid';

export interface FortressSettlerSpawn {
  name: string;
  role: string;
  sprite: number;
  x: number;
  y: number;
  z: number;
}

export const FORTRESS_SURFACE_Z = 24;

const FORTRESS_SETTLER_ROSTER: readonly FortressSettlerSpawn[] = [
  { name: 'Bramwell Flintbeard', role: 'Miner', sprite: SpriteId.SETTLER_MINER, x: 46, y: 47, z: 24 },
  { name: 'Tamsin Ironpick', role: 'Miner', sprite: SpriteId.SETTLER_MINER, x: 47, y: 49, z: 23 },
  { name: 'Orin Oakheart', role: 'Woodwright', sprite: SpriteId.SETTLER_WOODWRIGHT, x: 51, y: 47, z: 24 },
  { name: 'Kaelen Shalehand', role: 'Stonecutter', sprite: SpriteId.SETTLER_STONECUTTER, x: 43, y: 48, z: 22 },
  { name: 'Mira Hearthsong', role: 'Grower', sprite: SpriteId.SETTLER_WOODWRIGHT, x: 53, y: 49, z: 24 },
  { name: 'Doran Coppervein', role: 'Brewer', sprite: SpriteId.SETTLER_STONECUTTER, x: 49, y: 47, z: 23 },
  { name: 'Sera Mossbrow', role: 'Smith', sprite: SpriteId.SETTLER_MINER, x: 45, y: 48, z: 22 },
];

function carveVein(
  grid: WorldGrid,
  rng: Mulberry32,
  startX: number,
  startY: number,
  z: number,
  length: number,
  materialId: number
): void {
  let x = startX;
  let y = startY;
  for (let i = 0; i < length; i++) {
    if (grid.inBounds(x, y, z)) {
      const idx = grid.index(x, y, z);
      if (grid.shape[idx] === TileShape.WALL && grid.materialId[idx] !== MaterialId.BEDROCK) {
        grid.materialId[idx] = materialId;
      }
      // 1-2 tile wide meandering vein
      if (rng.next() < 0.45 && grid.inBounds(x + 1, y, z)) {
        const idx2 = grid.index(x + 1, y, z);
        if (grid.shape[idx2] === TileShape.WALL && grid.materialId[idx2] !== MaterialId.BEDROCK) {
          grid.materialId[idx2] = materialId;
        }
      }
    }
    const dir = rng.nextInt(0, 3);
    if (dir === 0) x += 1;
    else if (dir === 1) x -= 1;
    else if (dir === 2) y += 1;
    else y -= 1;
    x = Math.max(1, Math.min(MAP_WIDTH - 2, x));
    y = Math.max(1, Math.min(MAP_HEIGHT - 2, y));
  }
}

function carveGemCluster(
  grid: WorldGrid,
  cx: number,
  cy: number,
  z: number,
  radius: number
): void {
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      if (dx * dx + dy * dy > radius * radius) continue;
      const x = cx + dx;
      const y = cy + dy;
      if (!grid.inBounds(x, y, z)) continue;
      const idx = grid.index(x, y, z);
      if (grid.shape[idx] === TileShape.WALL && grid.materialId[idx] !== MaterialId.BEDROCK) {
        grid.materialId[idx] = MaterialId.SKYGEM_CLUSTER;
      }
    }
  }
}

function revealBox(
  grid: WorldGrid,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  z: number
): void {
  const minX = Math.max(0, x0);
  const maxX = Math.min(MAP_WIDTH - 1, x1);
  const minY = Math.max(0, y0);
  const maxY = Math.min(MAP_HEIGHT - 1, y1);
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      grid.flags[grid.index(x, y, z)] |= TileFlag.REVEALED;
    }
  }
}

export function generateM1Fortress(grid: WorldGrid, rng: Mulberry32): FortressSettlerSpawn[] {
  // 1. z = 0: Indestructible Bedrock (unrevealed)
  for (let y = 0; y < MAP_HEIGHT; y++) {
    for (let x = 0; x < MAP_WIDTH; x++) {
      const idx = grid.index(x, y, 0);
      grid.shape[idx] = TileShape.WALL;
      grid.materialId[idx] = MaterialId.BEDROCK;
      grid.flags[idx] = 0;
    }
  }

  // 2. z = 1..23: Underground geological strata (unrevealed by default)
  for (let z = 1; z < FORTRESS_SURFACE_Z; z++) {
    const baseStone =
      z <= 12
        ? MaterialId.SPECKLE_GRANITE
        : z <= 20
          ? MaterialId.SILT_SHALE
          : z <= 22
            ? MaterialId.SILT_SHALE
            : MaterialId.TOPSOIL_LOAM;

    for (let y = 0; y < MAP_HEIGHT; y++) {
      for (let x = 0; x < MAP_WIDTH; x++) {
        const idx = grid.index(x, y, z);
        grid.shape[idx] = TileShape.WALL;
        grid.materialId[idx] = baseStone;
        grid.flags[idx] = 0;
      }
    }

    // Ore veins (12-28 tiles)
    const veinCount = z <= 12 ? 4 : 3;
    for (let v = 0; v < veinCount; v++) {
      const vx = rng.nextInt(4, MAP_WIDTH - 5);
      const vy = rng.nextInt(4, MAP_HEIGHT - 5);
      const len = rng.nextInt(12, 24);
      const ore =
        z <= 8
          ? rng.next() < 0.55
            ? MaterialId.SUNFLAKE_ORE
            : MaterialId.RUSTSPIRE_ORE
          : z <= 16
            ? MaterialId.RUSTSPIRE_ORE
            : MaterialId.VERDIGRIS_ORE;
      carveVein(grid, rng, vx, vy, z, len, ore);
    }

    // Gem clusters (3-7 tiles) in deep & mid strata
    if (z <= 18) {
      const clusterCount = z <= 10 ? 2 : 1;
      for (let c = 0; c < clusterCount; c++) {
        carveGemCluster(
          grid,
          rng.nextInt(6, MAP_WIDTH - 7),
          rng.nextInt(6, MAP_HEIGHT - 7),
          z,
          rng.next() < 0.4 ? 2 : 1
        );
      }
    }
  }

  // 3. z = 24: Surface meadow, western hill/slopes, static river, trees, shrubs, outpost
  for (let y = 0; y < MAP_HEIGHT; y++) {
    for (let x = 0; x < MAP_WIDTH; x++) {
      const idx = grid.index(x, y, FORTRESS_SURFACE_Z);
      const riverCenter = 63 + Math.round(Math.sin(y * 0.14) * 2.5);
      const distRiver = Math.abs(x - riverCenter);

      if (x >= 22 && x <= 35 && y >= 32 && y <= 62) {
        if (x === 35 || x === 22 || y === 32 || y === 62) {
          grid.shape[idx] = TileShape.RAMP;
          grid.materialId[idx] = MaterialId.SILT_SHALE;
        } else {
          grid.shape[idx] = TileShape.WALL;
          grid.materialId[idx] =
            (x + y) % 7 === 0 ? MaterialId.VERDIGRIS_ORE : MaterialId.SILT_SHALE;
        }
        grid.flags[idx] = TileFlag.OUTSIDE | TileFlag.LIGHT_ABOVE_GROUND | TileFlag.REVEALED;
      } else if (distRiver <= 1) {
        const isFord = y >= 46 && y <= 50;
        grid.shape[idx] = isFord ? TileShape.RIVER_FORD : TileShape.RIVER_DEEP;
        grid.materialId[idx] = isFord ? MaterialId.RIVER_FORD : MaterialId.RIVER_DEEP;
        grid.flags[idx] = TileFlag.OUTSIDE | TileFlag.LIGHT_ABOVE_GROUND | TileFlag.REVEALED;
      } else if (distRiver === 2) {
        grid.shape[idx] = TileShape.FLOOR;
        grid.materialId[idx] = MaterialId.RIVER_SILT;
        grid.flags[idx] = TileFlag.OUTSIDE | TileFlag.LIGHT_ABOVE_GROUND | TileFlag.REVEALED;
      } else {
        grid.shape[idx] = TileShape.FLOOR;
        grid.materialId[idx] =
          rng.next() < 0.14 ? MaterialId.TOPSOIL_LOAM : MaterialId.GRASS_TURF;
        grid.flags[idx] = TileFlag.OUTSIDE | TileFlag.LIGHT_ABOVE_GROUND | TileFlag.REVEALED;
      }
    }
  }

  // 4. z = 25..39: Open sky + hilltop/slopes (z = 25..26)
  for (let z = FORTRESS_SURFACE_Z + 1; z < MAP_DEPTH; z++) {
    for (let y = 0; y < MAP_HEIGHT; y++) {
      for (let x = 0; x < MAP_WIDTH; x++) {
        const idx = grid.index(x, y, z);
        if (z === 25 && x >= 23 && x <= 34 && y >= 33 && y <= 61) {
          grid.shape[idx] = TileShape.FLOOR;
          grid.materialId[idx] = MaterialId.GRASS_TURF;
        } else {
          grid.shape[idx] = TileShape.OPEN_SPACE;
          grid.materialId[idx] = MaterialId.AIR;
        }
        grid.flags[idx] = TileFlag.OUTSIDE | TileFlag.LIGHT_ABOVE_GROUND | TileFlag.REVEALED;
      }
    }
  }

  // 5. Starter hall & stairwell (z = 21..24)
  // z = 21: Lower granite chamber (44..52, 45..52)
  for (let y = 45; y <= 52; y++) {
    for (let x = 44; x <= 52; x++) {
      const idx = grid.index(x, y, 21);
      grid.shape[idx] = TileShape.FLOOR;
      grid.materialId[idx] = MaterialId.SPECKLE_GRANITE;
    }
  }
  grid.shape[grid.index(48, 48, 21)] = TileShape.STAIR_UP;
  grid.materialId[grid.index(48, 48, 21)] = MaterialId.SPECKLE_GRANITE;
  // Seed a visible ore & gem pocket on the perimeter of z = 21
  grid.materialId[grid.index(43, 48, 21)] = MaterialId.RUSTSPIRE_ORE;
  grid.materialId[grid.index(53, 48, 21)] = MaterialId.SKYGEM_CLUSTER;
  revealBox(grid, 43, 44, 53, 53, 21);

  // z = 22: Mid stone hall (41..55, 43..53) + Stonecutter's Yard + Bunks + Tables + Stockpile
  for (let y = 43; y <= 53; y++) {
    for (let x = 41; x <= 55; x++) {
      const idx = grid.index(x, y, 22);
      grid.shape[idx] = TileShape.FLOOR;
      grid.materialId[idx] = MaterialId.SPECKLE_GRANITE;
    }
  }
  for (let dy = 0; dy < 3; dy++) {
    for (let dx = 0; dx < 3; dx++) {
      const idx = grid.index(42 + dx, 45 + dy, 22);
      grid.overlay[idx] = SpriteId.WORKSHOP_STONECUTTER_0 + dy * 3 + dx;
    }
  }
  grid.overlay[grid.index(52, 44, 22)] = SpriteId.FURNITURE_BUNK;
  grid.overlay[grid.index(53, 44, 22)] = SpriteId.FURNITURE_BUNK;
  grid.overlay[grid.index(54, 44, 22)] = SpriteId.FURNITURE_BUNK;
  grid.overlay[grid.index(52, 48, 22)] = SpriteId.FURNITURE_TABLE;
  grid.overlay[grid.index(53, 48, 22)] = SpriteId.FURNITURE_TABLE;
  for (let y = 50; y <= 52; y++) {
    for (let x = 42; x <= 45; x++) {
      grid.overlay[grid.index(x, y, 22)] = SpriteId.STOCKPILE_STONE;
    }
  }
  grid.shape[grid.index(48, 48, 22)] = TileShape.STAIR_UP_DOWN;
  grid.materialId[grid.index(48, 48, 22)] = MaterialId.SPECKLE_GRANITE;
  grid.materialId[grid.index(40, 47, 22)] = MaterialId.RUSTSPIRE_ORE;
  revealBox(grid, 40, 42, 56, 54, 22);

  // z = 23: Entry vault (44..52, 45..52) + Casks + Crates + Food Stockpile
  for (let y = 45; y <= 52; y++) {
    for (let x = 44; x <= 52; x++) {
      const idx = grid.index(x, y, 23);
      grid.shape[idx] = TileShape.FLOOR;
      grid.materialId[idx] = MaterialId.SILT_SHALE;
    }
  }
  grid.overlay[grid.index(46, 46, 23)] = SpriteId.FURNITURE_CASK;
  grid.overlay[grid.index(47, 46, 23)] = SpriteId.FURNITURE_CASK;
  grid.overlay[grid.index(50, 46, 23)] = SpriteId.FURNITURE_CRATE;
  for (let y = 49; y <= 51; y++) {
    for (let x = 49; x <= 51; x++) {
      grid.overlay[grid.index(x, y, 23)] = SpriteId.STOCKPILE_FOOD;
    }
  }
  grid.shape[grid.index(48, 48, 23)] = TileShape.STAIR_UP_DOWN;
  grid.materialId[grid.index(48, 48, 23)] = MaterialId.SILT_SHALE;
  revealBox(grid, 43, 44, 53, 53, 23);

  // z = 24: Surface Expedition Outpost, Woodwright's Bench, Wood Stockpile, Stairwell
  for (let dy = 0; dy < 3; dy++) {
    for (let dx = 0; dx < 3; dx++) {
      const idx = grid.index(50 + dx, 43 + dy, FORTRESS_SURFACE_Z);
      grid.shape[idx] = TileShape.CONSTRUCTED_FLOOR;
      grid.materialId[idx] = MaterialId.TIMBER_PLANK;
      grid.overlay[idx] = SpriteId.WORKSHOP_WOODWRIGHT_0 + dy * 3 + dx;
      grid.flags[idx] |= TileFlag.CONSTRUCTED;
    }
  }
  for (let y = 48; y <= 50; y++) {
    for (let x = 50; x <= 52; x++) {
      grid.overlay[grid.index(x, y, FORTRESS_SURFACE_Z)] = SpriteId.STOCKPILE_WOOD;
    }
  }
  {
    const idx = grid.index(48, 48, FORTRESS_SURFACE_Z);
    grid.shape[idx] = TileShape.STAIR_DOWN;
    grid.materialId[idx] = MaterialId.DRESSED_STONE;
    grid.flags[idx] |= TileFlag.CONSTRUCTED;
  }
  {
    const idx = grid.index(47, 48, FORTRESS_SURFACE_Z);
    grid.shape[idx] = TileShape.CONSTRUCTED_FLOOR;
    grid.materialId[idx] = MaterialId.TIMBER_PLANK;
    grid.overlay[idx] = SpriteId.DOOR_WOOD;
    grid.flags[idx] |= TileFlag.CONSTRUCTED;
  }

  // 6. Scatter Trees (trunks on z = 24, canopies on z = 25) & Shrubs on z = 24
  for (let i = 0; i < 64; i++) {
    const tx = rng.nextInt(8, MAP_WIDTH - 9);
    const ty = rng.nextInt(8, MAP_HEIGHT - 9);
    if (tx >= 21 && tx <= 58 && ty >= 31 && ty <= 63) continue;
    const idx = grid.index(tx, ty, FORTRESS_SURFACE_Z);
    if (grid.shape[idx] !== TileShape.FLOOR || grid.materialId[idx] !== MaterialId.GRASS_TURF) {
      continue;
    }
    const isPine = rng.next() < 0.4;
    grid.shape[idx] = TileShape.TREE_TRUNK;
    grid.materialId[idx] = isPine ? MaterialId.HIGHLAND_PINE : MaterialId.IRONBARK_OAK;
    for (let cy = -1; cy <= 1; cy++) {
      for (let cx = -1; cx <= 1; cx++) {
        const nx = tx + cx;
        const ny = ty + cy;
        if (!grid.inBounds(nx, ny, FORTRESS_SURFACE_Z + 1)) continue;
        const cIdx = grid.index(nx, ny, FORTRESS_SURFACE_Z + 1);
        if (grid.shape[cIdx] === TileShape.OPEN_SPACE) {
          grid.shape[cIdx] = TileShape.TREE_CANOPY;
          grid.materialId[cIdx] = isPine ? MaterialId.HIGHLAND_PINE : MaterialId.IRONBARK_OAK;
        }
      }
    }
  }

  for (let i = 0; i < 40; i++) {
    const sx = rng.nextInt(10, MAP_WIDTH - 11);
    const sy = rng.nextInt(10, MAP_HEIGHT - 11);
    if (sx >= 40 && sx <= 56 && sy >= 40 && sy <= 56) continue;
    const idx = grid.index(sx, sy, FORTRESS_SURFACE_Z);
    if (
      grid.shape[idx] === TileShape.FLOOR &&
      grid.materialId[idx] === MaterialId.GRASS_TURF &&
      grid.overlay[idx] === 0
    ) {
      grid.overlay[idx] = SpriteId.SHRUB_BERRY;
      grid.materialId[idx] = MaterialId.CRIMSONBERRY_SHRUB;
    }
  }

  return FORTRESS_SETTLER_ROSTER.map((s) => ({ ...s }));
}
