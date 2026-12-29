import {
  MAP_DEPTH,
  MAP_HEIGHT,
  MAP_WIDTH,
  SLICE_TILES,
  TOTAL_TILES,
} from '../../shared/constants';

export class WorldGrid {
  readonly width = MAP_WIDTH;
  readonly height = MAP_HEIGHT;
  readonly depth = MAP_DEPTH;
  readonly sliceTiles = SLICE_TILES;
  readonly totalTiles = TOTAL_TILES;

  readonly shape = new Uint8Array(TOTAL_TILES);
  readonly materialId = new Uint16Array(TOTAL_TILES);
  readonly flags = new Uint8Array(TOTAL_TILES);
  readonly designation = new Uint8Array(TOTAL_TILES);
  readonly traffic = new Uint8Array(TOTAL_TILES);
  readonly regionId = new Uint16Array(TOTAL_TILES);
  readonly overlay = new Uint16Array(TOTAL_TILES);

  inBounds(x: number, y: number, z: number): boolean {
    return (
      x >= 0 &&
      x < this.width &&
      y >= 0 &&
      y < this.height &&
      z >= 0 &&
      z < this.depth
    );
  }

  index(x: number, y: number, z: number): number {
    return z * SLICE_TILES + y * this.width + x;
  }

  clear(): void {
    this.shape.fill(0);
    this.materialId.fill(0);
    this.flags.fill(0);
    this.designation.fill(0);
    this.traffic.fill(1); // Normal traffic
    this.regionId.fill(0);
    this.overlay.fill(0);
  }
}
