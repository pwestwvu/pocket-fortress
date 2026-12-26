import { Container, Graphics, Mesh, MeshGeometry } from 'pixi.js';
import {
  CHUNK_SIZE,
  CHUNK_TILES,
  CHUNKS_PER_AXIS,
  DB32,
  DesignationType,
  OVERLAY_DESIGNATION_BASE,
  OVERLAY_STOCKPILE_BASE,
  OverlayFlag,
  SpriteId,
  StockpileCategory,
  TILE_PX,
  TileFlag,
  TileShape,
  unpackOverlayBase,
  unpackOverlayPriority,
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

function getDesignationColor(desigType: number): number {
  switch (desigType) {
    case DesignationType.CHANNEL:
      return DB32.AMBER_ORANGE;
    case DesignationType.RAMP:
      return DB32.SKY_CYAN_BLUE;
    case DesignationType.STAIR_UP:
    case DesignationType.STAIR_DOWN:
    case DesignationType.STAIR_UP_DOWN:
      return DB32.ICE_CYAN;
    case DesignationType.CHOP:
      return DB32.EMERALD_GREEN;
    case DesignationType.GATHER:
      return DB32.SPRING_LIME;
    case DesignationType.SMOOTH:
    case DesignationType.ENGRAVE:
    case DesignationType.CARVE_SLIT:
      return DB32.MIST_WHITE_BLUE;
    case DesignationType.FORBID:
    case DesignationType.REMOVE_STAIR_RAMP:
    case DesignationType.REMOVE_CONSTRUCTION:
    case DesignationType.DUMP:
    case DesignationType.MELT:
      return DB32.CORAL_RED;
    case DesignationType.MINE:
    default:
      return DB32.BRIGHT_GOLD;
  }
}

function getStockpileTint(catId: number): number {
  switch (catId) {
    case StockpileCategory.FOOD:
      return DB32.EMERALD_GREEN;
    case StockpileCategory.WOOD:
      return DB32.OCHRE_WOOD;
    case StockpileCategory.STONE:
      return DB32.STEEL_SILVER;
    case StockpileCategory.BARS_BLOCKS:
    case StockpileCategory.GEMS:
      return DB32.ICE_CYAN;
    case StockpileCategory.REFUSE_CORPSES:
      return DB32.ROYAL_VIOLET;
    default:
      return DB32.WARM_SAND;
  }
}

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

      const rawOverlay = data.overlay[localIdx];
      const baseId = unpackOverlayBase(rawOverlay);
      const hasItem = (rawOverlay & OverlayFlag.ITEM) !== 0;
      const hasMiasma = (rawOverlay & OverlayFlag.MIASMA) !== 0;
      const priority = unpackOverlayPriority(rawOverlay);

      let resolvedSpriteId = 0;
      if (baseId > 0 && baseId < OVERLAY_DESIGNATION_BASE) {
        resolvedSpriteId = baseId;
      } else if (baseId >= OVERLAY_DESIGNATION_BASE && baseId < OVERLAY_STOCKPILE_BASE) {
        const desigType = baseId - OVERLAY_DESIGNATION_BASE;
        if (desigType !== DesignationType.NONE) {
          resolvedSpriteId = SpriteId.DESIGNATION_DIG;
        }
      } else if (baseId >= OVERLAY_STOCKPILE_BASE && baseId <= OVERLAY_STOCKPILE_BASE + 12) {
        const catId = baseId - OVERLAY_STOCKPILE_BASE;
        resolvedSpriteId =
          catId === StockpileCategory.WOOD
            ? SpriteId.STOCKPILE_WOOD
            : catId === StockpileCategory.FOOD
              ? SpriteId.STOCKPILE_FOOD
              : SpriteId.STOCKPILE_STONE;
      }

      if (resolvedSpriteId > 0 && this.atlas.framesById[resolvedSpriteId]) {
        const frame = this.atlas.framesById[resolvedSpriteId];
        this.writeQuad(pair.overlayPos, pair.overlayUv, vOff, px, py, frame, invW, invH);
      } else {
        pair.overlayPos.fill(0, vOff, vOff + 8);
      }

      if (!isBelow) {
        if (baseId >= OVERLAY_DESIGNATION_BASE && baseId < OVERLAY_STOCKPILE_BASE) {
          const desigType = baseId - OVERLAY_DESIGNATION_BASE;
          const color = getDesignationColor(desigType);
          pair.forbidGraphics
            .rect(px + 0.5, py + 0.5, TILE_PX - 1, TILE_PX - 1)
            .stroke({ color, width: 1, alpha: 0.85 });
          if (priority >= 1 && priority <= 7) {
            const pipColor =
              priority <= 2
                ? DB32.CORAL_RED
                : priority <= 4
                  ? DB32.BRIGHT_GOLD
                  : DB32.STEEL_SILVER;
            pair.forbidGraphics
              .rect(px + TILE_PX - 4, py + 1, 3, 3)
              .fill({ color: pipColor, alpha: 0.95 });
          }
        } else if (baseId >= OVERLAY_STOCKPILE_BASE && baseId <= OVERLAY_STOCKPILE_BASE + 12) {
          const catId = baseId - OVERLAY_STOCKPILE_BASE;
          const tint = getStockpileTint(catId);
          pair.forbidGraphics
            .rect(px + 0.5, py + 0.5, TILE_PX - 1, TILE_PX - 1)
            .fill({ color: tint, alpha: 0.2 })
            .stroke({ color: tint, width: 1, alpha: 0.6 });
        }

        if (hasItem && shape !== TileShape.OPEN_SPACE) {
          pair.forbidGraphics
            .rect(px + 2, py + TILE_PX - 6, 4, 4)
            .fill({ color: DB32.PALE_PARCHMENT, alpha: 0.95 })
            .stroke({ color: DB32.DARK_BARK, width: 1, alpha: 0.95 });
        }

        if (hasMiasma) {
          pair.forbidGraphics
            .rect(px, py, TILE_PX, TILE_PX)
            .fill({ color: DB32.ROYAL_VIOLET, alpha: 0.36 });
          pair.forbidGraphics
            .rect(px + 3, py + 3, TILE_PX - 6, TILE_PX - 6)
            .fill({ color: DB32.TEAL_MOSS, alpha: 0.24 });
        }

        if ((flags & TileFlag.FORBIDDEN) !== 0) {
          pair.forbidGraphics
            .rect(px + 1, py + 1, TILE_PX - 2, TILE_PX - 2)
            .fill({ color: DB32.CORAL_RED, alpha: 0.32 })
            .stroke({ color: DB32.CRIMSON_RED, width: 1, alpha: 0.9 });
        }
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
