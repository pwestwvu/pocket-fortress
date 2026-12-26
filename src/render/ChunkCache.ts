import {
  CHUNK_SIZE,
  CHUNK_TILES,
  CHUNKS_PER_AXIS,
  CHUNKS_PER_SLICE,
  MAP_DEPTH,
  MAP_HEIGHT,
  MAP_WIDTH,
  SPARSE_CELL_BYTES,
  unpackVisualMaterial,
  unpackVisualShape,
} from '../shared/constants';
import { ChunkDiffMode, type DirtyChunkDiff } from '../shared/protocol';

export interface CachedChunkData {
  material: Uint16Array;
  flags: Uint8Array;
  overlay: Uint16Array;
}

export interface CachedTileInfo {
  shape: number;
  materialId: number;
  flags: number;
  overlay: number;
}

export class ChunkCache {
  private slices = new Map<number, CachedChunkData[]>();

  clear(): void {
    this.slices.clear();
  }

  private getOrCreateSlice(z: number): CachedChunkData[] {
    let slice = this.slices.get(z);
    if (!slice) {
      slice = Array.from({ length: CHUNKS_PER_SLICE }, () => ({
        material: new Uint16Array(CHUNK_TILES),
        flags: new Uint8Array(CHUNK_TILES),
        overlay: new Uint16Array(CHUNK_TILES),
      }));
      this.slices.set(z, slice);
    }
    return slice;
  }

  getChunk(z: number, cx: number, cy: number): CachedChunkData | null {
    const slice = this.slices.get(z);
    if (!slice) return null;
    return slice[cy * CHUNKS_PER_AXIS + cx] ?? null;
  }

  getTile(x: number, y: number, z: number): CachedTileInfo | null {
    if (
      x < 0 ||
      x >= MAP_WIDTH ||
      y < 0 ||
      y >= MAP_HEIGHT ||
      z < 0 ||
      z >= MAP_DEPTH
    ) {
      return null;
    }
    const cx = Math.floor(x / CHUNK_SIZE);
    const cy = Math.floor(y / CHUNK_SIZE);
    const chunk = this.getChunk(z, cx, cy);
    if (!chunk) return null;

    const lx = x % CHUNK_SIZE;
    const ly = y % CHUNK_SIZE;
    const localIdx = ly * CHUNK_SIZE + lx;
    const code = chunk.material[localIdx];
    return {
      shape: unpackVisualShape(code),
      materialId: unpackVisualMaterial(code),
      flags: chunk.flags[localIdx],
      overlay: chunk.overlay[localIdx],
    };
  }

  applyDiff(diff: DirtyChunkDiff): void {
    const slice = this.getOrCreateSlice(diff.z);
    const chunk = slice[diff.cy * CHUNKS_PER_AXIS + diff.cx];
    if (!chunk) return;

    if (diff.mode === ChunkDiffMode.FullChunk) {
      const mat = new Uint16Array(diff.buffer, 0, CHUNK_TILES);
      const flags = new Uint8Array(diff.buffer, 2048, CHUNK_TILES);
      const overlay = new Uint16Array(diff.buffer, 3072, CHUNK_TILES);
      chunk.material.set(mat);
      chunk.flags.set(flags);
      chunk.overlay.set(overlay);
    } else {
      const view = new DataView(diff.buffer);
      for (let i = 0; i < diff.cellCount; i++) {
        const off = i * SPARSE_CELL_BYTES;
        const localIdx = view.getUint16(off + 0, true);
        chunk.material[localIdx] = view.getUint16(off + 2, true);
        chunk.flags[localIdx] = view.getUint8(off + 4);
        chunk.overlay[localIdx] = view.getUint16(off + 6, true);
      }
    }
  }
}
