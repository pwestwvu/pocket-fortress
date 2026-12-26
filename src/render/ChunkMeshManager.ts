import { Container, Graphics, Mesh, MeshGeometry } from 'pixi.js';
import {
  CHUNK_SIZE,
  CHUNK_TILES,
  CHUNKS_PER_AXIS,
  DB32,
  SpriteId,
  TILE_PX,
  TileFlag,
  TileShape,
  unpackVisualMaterial,
  unpackVisualShape,
} from '../shared/constants';
import { type LoadedAtlas, resolveTerrainSpriteId } from './AtlasLoader';
import type { ChunkCache } from './ChunkCache';

interface ChunkMeshPair {
  terrainMesh: Mesh;
  overlayMesh: Mesh;
  forbidGraphics: Graphics;
  terrainPos: Float32Array;
  terrainUv: Float32Array;
  overlayPos: Float32Array;
  overlayUv: Float32Array;
}

function createStaticIndices(): Uint32Array {
  const indices = new Uint32Array(CHUNK_TILES * 6);
  for (let i = 0; i < CHUNK_TILES; i++) {
    const v = i * 4;
    const o = i * 6;
    indices[o + 0] = v + 0;
    indices[o + 1] = v + 1;
    indices[o + 2] = v + 2;
    indices[o + 3] = v + 0;
    indices[o + 4] = v + 2;
    indices[o + 5] = v + 3;
  }
  return indices;
}

const SHARED_INDICES = createStaticIndices();

export class ChunkMeshManager {
  readonly container = new Container();
  private belowLayer = new Container();
  private activeLayer = new Container();

  private belowChunks: ChunkMeshPair[] = [];
  private activeChunks: ChunkMeshPair[] = [];

  private activeZ = 3;
  private atlas: LoadedAtlas;
  private cache: ChunkCache;

  constructor(atlas: LoadedAtlas, cache: ChunkCache) {
    this.atlas = atlas;
    this.cache = cache;

    this.belowLayer.tint = 0x7b86a3;
    this.belowLayer.alpha = 0.72;
    this.container.addChild(this.belowLayer, this.activeLayer);

    for (let cy = 0; cy < CHUNKS_PER_AXIS; cy++) {
      for (let cx = 0; cx < CHUNKS_PER_AXIS; cx++) {
        const belowPair = this.createChunkPair(cx, cy);
        this.belowChunks.push(belowPair);
        this.belowLayer.addChild(belowPair.terrainMesh, belowPair.overlayMesh);

        const activePair = this.createChunkPair(cx, cy);
        this.activeChunks.push(activePair);
        this.activeLayer.addChild(
          activePair.terrainMesh,
          activePair.overlayMesh,
          activePair.forbidGraphics
        );
      }
    }
  }

  private createChunkPair(cx: number, cy: number): ChunkMeshPair {
    const terrainPos = new Float32Array(CHUNK_TILES * 8);
    const terrainUv = new Float32Array(CHUNK_TILES * 8);
    const overlayPos = new Float32Array(CHUNK_TILES * 8);
    const overlayUv = new Float32Array(CHUNK_TILES * 8);

    const terrainGeom = new MeshGeometry({
      positions: terrainPos,
      uvs: terrainUv,
      indices: SHARED_INDICES,
    });
    const overlayGeom = new MeshGeometry({
      positions: overlayPos,
      uvs: overlayUv,
      indices: SHARED_INDICES,
    });

    const terrainMesh = new Mesh({ geometry: terrainGeom, texture: this.atlas.baseTexture });
    const overlayMesh = new Mesh({ geometry: overlayGeom, texture: this.atlas.baseTexture });
    const forbidGraphics = new Graphics();
    terrainMesh.x = cx * CHUNK_SIZE * TILE_PX;
    terrainMesh.y = cy * CHUNK_SIZE * TILE_PX;
    overlayMesh.x = terrainMesh.x;
    overlayMesh.y = terrainMesh.y;
    forbidGraphics.x = terrainMesh.x;
    forbidGraphics.y = terrainMesh.y;

    return {
      terrainMesh,
      overlayMesh,
      forbidGraphics,
      terrainPos,
      terrainUv,
      overlayPos,
      overlayUv,
    };
  }

  setActiveZ(z: number): void {
    this.activeZ = z;
    this.rebuildAllVisible();
  }

  rebuildAllVisible(): void {
    this.belowLayer.visible = this.activeZ > 0;
    for (let cy = 0; cy < CHUNKS_PER_AXIS; cy++) {
      for (let cx = 0; cx < CHUNKS_PER_AXIS; cx++) {
        this.rebuildChunk(this.activeZ, cx, cy);
        if (this.activeZ > 0) {
          this.rebuildChunk(this.activeZ - 1, cx, cy);
        }
      }
    }
  }

  rebuildIfVisible(z: number, cx: number, cy: number): void {
    if (z === this.activeZ || z === this.activeZ - 1) {
      this.rebuildChunk(z, cx, cy);
    }
  }

  private rebuildChunk(z: number, cx: number, cy: number): void {
    const isBelow = z === this.activeZ - 1;
    if (z !== this.activeZ && !isBelow) return;

    const pair = isBelow
      ? this.belowChunks[cy * CHUNKS_PER_AXIS + cx]
      : this.activeChunks[cy * CHUNKS_PER_AXIS + cx];
    if (!pair) return;

    const data = this.cache.getChunk(z, cx, cy);
    const invW = 1 / this.atlas.atlasWidth;
    const invH = 1 / this.atlas.atlasHeight;

    if (!isBelow) {
      pair.forbidGraphics.clear();
    }

    for (let localIdx = 0; localIdx < CHUNK_TILES; localIdx++) {
      const lx = localIdx % CHUNK_SIZE;
      const ly = Math.floor(localIdx / CHUNK_SIZE);
      const px = lx * TILE_PX;
      const py = ly * TILE_PX;
      const vOff = localIdx * 8;

      if (!data) {
        pair.terrainPos.fill(0, vOff, vOff + 8);
        pair.overlayPos.fill(0, vOff, vOff + 8);
        continue;
      }

      const flags = data.flags[localIdx];
      const isRevealed = (flags & TileFlag.REVEALED) !== 0;

      if (!isRevealed) {
        const voidFrame = this.atlas.framesById[SpriteId.AIR_VOID] ?? this.atlas.framesById[0];
        this.writeQuad(pair.terrainPos, pair.terrainUv, vOff, px, py, voidFrame, invW, invH);
        pair.overlayPos.fill(0, vOff, vOff + 8);
        continue;
      }

      const code = data.material[localIdx];
      const shape = unpackVisualShape(code);
      const mat = unpackVisualMaterial(code);

      if (shape === TileShape.OPEN_SPACE) {
        pair.terrainPos.fill(0, vOff, vOff + 8);
      } else {
        const spriteId = resolveTerrainSpriteId(shape, mat);
        const frame = this.atlas.framesById[spriteId] ?? this.atlas.framesById[0];
        this.writeQuad(pair.terrainPos, pair.terrainUv, vOff, px, py, frame, invW, invH);
      }

      const overlayId = data.overlay[localIdx];
      if (overlayId > 0 && this.atlas.framesById[overlayId]) {
        const frame = this.atlas.framesById[overlayId];
        this.writeQuad(pair.overlayPos, pair.overlayUv, vOff, px, py, frame, invW, invH);
      } else {
        pair.overlayPos.fill(0, vOff, vOff + 8);
      }

      if (!isBelow && (flags & TileFlag.FORBIDDEN) !== 0) {
        pair.forbidGraphics
          .rect(px + 1, py + 1, TILE_PX - 2, TILE_PX - 2)
          .fill({ color: DB32.CORAL_RED, alpha: 0.32 })
          .stroke({ color: DB32.CRIMSON_RED, width: 1, alpha: 0.9 });
      }
    }

    pair.terrainMesh.geometry.getBuffer('aPosition').update();
    pair.terrainMesh.geometry.getBuffer('aUV').update();
    pair.overlayMesh.geometry.getBuffer('aPosition').update();
    pair.overlayMesh.geometry.getBuffer('aUV').update();
  }

  private writeQuad(
    pos: Float32Array,
    uv: Float32Array,
    vOff: number,
    px: number,
    py: number,
    frame: { x: number; y: number; w: number; h: number },
    invW: number,
    invH: number
  ): void {
    const x2 = px + TILE_PX;
    const y2 = py + TILE_PX;
    pos[vOff + 0] = px;
    pos[vOff + 1] = py;
    pos[vOff + 2] = x2;
    pos[vOff + 3] = py;
    pos[vOff + 4] = x2;
    pos[vOff + 5] = y2;
    pos[vOff + 6] = px;
    pos[vOff + 7] = y2;

    const u0 = frame.x * invW;
    const v0 = frame.y * invH;
    const u1 = (frame.x + frame.w) * invW;
    const v1 = (frame.y + frame.h) * invH;
    uv[vOff + 0] = u0;
    uv[vOff + 1] = v0;
    uv[vOff + 2] = u1;
    uv[vOff + 3] = v0;
    uv[vOff + 4] = u1;
    uv[vOff + 5] = v1;
    uv[vOff + 6] = u0;
    uv[vOff + 7] = v1;
  }
}
