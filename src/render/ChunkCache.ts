import {
  CHUNK_TILES,
  CHUNKS_PER_SLICE,
  SPARSE_CELL_BYTES,
} from '../shared/constants';
import { ChunkDiffMode, type DirtyChunkDiff } from '../shared/protocol';

export interface CachedChunkData {
  material: Uint16Array;
  flags: Uint8Array;
  overlay: Uint16Array;
}

export class ChunkCache {
  private slices = new Map<number, CachedChunkData[]>();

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
    return slice[cy * 3 + cx] ?? null;
  }

  applyDiff(diff: DirtyChunkDiff): void {
    const slice = this.getOrCreateSlice(diff.z);
    const chunk = slice[diff.cy * 3 + diff.cx];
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
