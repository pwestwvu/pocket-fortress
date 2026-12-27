import {
  Buffer,
  BufferUsage,
  Container,
  Matrix,
  Mesh,
  MeshGeometry,
  Shader,
  colorBitGl,
  compileHighShaderGlProgram,
  localUniformBitGl,
  roundPixelsBitGl,
  textureBitGl,
} from 'pixi.js';
import {
  BUILDING_META,
  CHUNK_SIZE,
  CHUNK_TILES,
  CHUNKS_PER_AXIS,
  DB32,
  DesignationType,
  MaterialId,
  OVERLAY_CROP_BASE,
  OVERLAY_DESIGNATION_BASE,
  OVERLAY_FURNITURE_BASE,
  OVERLAY_STOCKPILE_BASE,
  OVERLAY_TRADE_POST,
  OVERLAY_TRAP_BASE,
  OVERLAY_WORKSHOP_BASE,
  OVERLAY_ZONE_BASE,
  OverlayFlag,
  SpriteId,
  StockpileCategory,
  TILE_PX,
  TRAP_KINDS,
  TRAP_META,
  TileFlag,
  TileShape,
  getMaterialProperties,
  unpackOverlayBase,
  unpackOverlayPriority,
  unpackVisualMaterial,
  unpackVisualShape,
} from '../shared/constants';
import {
  type LoadedAtlas,
  resolveCropSpriteId,
  resolveFurnitureSpriteId,
  resolveTerrainSpriteId,
  resolveTrapSpriteId,
  resolveWorkshopSpriteId,
  tileSpatialHash,
} from './AtlasLoader';
import type { ChunkCache, CachedChunkData } from './ChunkCache';

const TERRAIN_QUADS = CHUNK_TILES * 2;
const OVERLAY_QUADS = CHUNK_TILES * 3;

interface ChunkMeshPair {
  terrainMesh: Mesh<MeshGeometry, Shader>;
  overlayMesh: Mesh<MeshGeometry, Shader>;
  terrainPos: Float32Array;
  terrainUv: Float32Array;
  terrainCol: Float32Array;
  overlayPos: Float32Array;
  overlayUv: Float32Array;
  overlayCol: Float32Array;
}

function createStaticIndices(quadCount: number): Uint32Array {
  const indices = new Uint32Array(quadCount * 6);
  for (let i = 0; i < quadCount; i++) {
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

const TERRAIN_INDICES = createStaticIndices(TERRAIN_QUADS);
const OVERLAY_INDICES = createStaticIndices(OVERLAY_QUADS);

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

function getZoneColor(zoneIdx: number): number {
  switch (zoneIdx) {
    case 0: // bedroom
      return DB32.ICE_CYAN;
    case 1: // dormitory
      return DB32.SKY_CYAN_BLUE;
    case 2: // dining_hall
      return DB32.AMBER_ORANGE;
    case 3: // meeting_hall
      return DB32.BRIGHT_GOLD;
    case 4: // barracks
      return DB32.CORAL_RED;
    case 5: // infirmary
      return DB32.PURE_WHITE;
    case 6: // tomb
      return DB32.STEEL_SILVER;
    case 7: // gather_zone
      return DB32.SPRING_LIME;
    case 8: // safe_zone
      return DB32.EMERALD_GREEN;
    case 9: // farm_plot
    default:
      return DB32.OCHRE_WOOD;
  }
}

function getMaterialTintRgb(materialId: number, out: [number, number, number]): void {
  const props = getMaterialProperties(materialId);
  const hex = props.colorHex;
  const mr = ((hex >> 16) & 0xff) / 255;
  const mg = ((hex >> 8) & 0xff) / 255;
  const mb = (hex & 0xff) / 255;

  let weight = 0;
  switch (props.category) {
    case 'sedimentary':
    case 'extrusive':
    case 'metamorphic':
    case 'intrusive':
      weight = 0.56;
      break;
    case 'tree':
      weight = 0.44;
      break;
    case 'ore':
    case 'fuel':
      weight = 0.32;
      break;
    case 'soil':
      weight = materialId === MaterialId.GRASS_TURF ? 0.08 : 0.25;
      break;
    case 'gem':
      weight = 0.12;
      break;
    default:
      weight = 0;
      break;
  }

  out[0] = 1 - weight + mr * weight;
  out[1] = 1 - weight + mg * weight;
  out[2] = 1 - weight + mb * weight;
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
  private sharedShader: Shader;
  private tmpRgb: [number, number, number] = [1, 1, 1];

  constructor(atlas: LoadedAtlas, cache: ChunkCache) {
    this.atlas = atlas;
    this.cache = cache;

    const glProgram = compileHighShaderGlProgram({
      name: 'chunk-mesh-vcolor',
      bits: [localUniformBitGl, colorBitGl, textureBitGl, roundPixelsBitGl],
    });
    this.sharedShader = new Shader({
      glProgram,
      resources: {
        uTexture: this.atlas.baseTexture.source,
        uSampler: this.atlas.baseTexture.source.style,
        textureUniforms: {
          uTextureMatrix: { type: 'mat3x3<f32>', value: new Matrix() },
        },
      },
    });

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
        this.activeLayer.addChild(activePair.terrainMesh, activePair.overlayMesh);
      }
    }
  }

  private createChunkPair(cx: number, cy: number): ChunkMeshPair {
    const terrainPos = new Float32Array(TERRAIN_QUADS * 8);
    const terrainUv = new Float32Array(TERRAIN_QUADS * 8);
    const terrainCol = new Float32Array(TERRAIN_QUADS * 16);
    const overlayPos = new Float32Array(OVERLAY_QUADS * 8);
    const overlayUv = new Float32Array(OVERLAY_QUADS * 8);
    const overlayCol = new Float32Array(OVERLAY_QUADS * 16);

    const terrainGeom = new MeshGeometry({
      positions: terrainPos,
      uvs: terrainUv,
      indices: TERRAIN_INDICES,
    });
    terrainGeom.addAttribute('aColor', {
      buffer: new Buffer({
        data: terrainCol,
        label: 'attribute-mesh-terrain-colors',
        usage: BufferUsage.VERTEX | BufferUsage.COPY_DST,
      }),
      format: 'float32x4',
      stride: 4 * 4,
      offset: 0,
    });

    const overlayGeom = new MeshGeometry({
      positions: overlayPos,
      uvs: overlayUv,
      indices: OVERLAY_INDICES,
    });
    overlayGeom.addAttribute('aColor', {
      buffer: new Buffer({
        data: overlayCol,
        label: 'attribute-mesh-overlay-colors',
        usage: BufferUsage.VERTEX | BufferUsage.COPY_DST,
      }),
      format: 'float32x4',
      stride: 4 * 4,
      offset: 0,
    });

    const terrainMesh = new Mesh<MeshGeometry, Shader>({
      geometry: terrainGeom,
      shader: this.sharedShader,
      texture: this.atlas.baseTexture,
    });
    const overlayMesh = new Mesh<MeshGeometry, Shader>({
      geometry: overlayGeom,
      shader: this.sharedShader,
      texture: this.atlas.baseTexture,
    });
    terrainMesh.x = cx * CHUNK_SIZE * TILE_PX;
    terrainMesh.y = cy * CHUNK_SIZE * TILE_PX;
    overlayMesh.x = terrainMesh.x;
    overlayMesh.y = terrainMesh.y;

    return {
      terrainMesh,
      overlayMesh,
      terrainPos,
      terrainUv,
      terrainCol,
      overlayPos,
      overlayUv,
      overlayCol,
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

  private isSolidWallNeighbor(
    z: number,
    cx: number,
    cy: number,
    centerChunk: CachedChunkData,
    wx: number,
    wy: number
  ): boolean {
    const lx = wx - cx * CHUNK_SIZE;
    const ly = wy - cy * CHUNK_SIZE;
    if (lx >= 0 && lx < CHUNK_SIZE && ly >= 0 && ly < CHUNK_SIZE) {
      const idx = ly * CHUNK_SIZE + lx;
      if ((centerChunk.flags[idx] & TileFlag.REVEALED) === 0) return false;
      const shape = unpackVisualShape(centerChunk.material[idx]);
      return (
        shape === TileShape.WALL ||
        shape === TileShape.FORTIFICATION ||
        shape === TileShape.TREE_TRUNK
      );
    }
    const tile = this.cache.getTile(wx, wy, z);
    if (!tile || (tile.flags & TileFlag.REVEALED) === 0) return false;
    return (
      tile.shape === TileShape.WALL ||
      tile.shape === TileShape.FORTIFICATION ||
      tile.shape === TileShape.TREE_TRUNK
    );
  }

  private isNonOpenNeighbor(
    z: number,
    cx: number,
    cy: number,
    centerChunk: CachedChunkData,
    wx: number,
    wy: number
  ): boolean {
    const lx = wx - cx * CHUNK_SIZE;
    const ly = wy - cy * CHUNK_SIZE;
    if (lx >= 0 && lx < CHUNK_SIZE && ly >= 0 && ly < CHUNK_SIZE) {
      const idx = ly * CHUNK_SIZE + lx;
      if ((centerChunk.flags[idx] & TileFlag.REVEALED) === 0) return false;
      return unpackVisualShape(centerChunk.material[idx]) !== TileShape.OPEN_SPACE;
    }
    const tile = this.cache.getTile(wx, wy, z);
    if (!tile || (tile.flags & TileFlag.REVEALED) === 0) return false;
    return tile.shape !== TileShape.OPEN_SPACE;
  }

  private getOverlayBaseAt(
    z: number,
    cx: number,
    cy: number,
    centerChunk: CachedChunkData,
    wx: number,
    wy: number
  ): number {
    const lx = wx - cx * CHUNK_SIZE;
    const ly = wy - cy * CHUNK_SIZE;
    if (lx >= 0 && lx < CHUNK_SIZE && ly >= 0 && ly < CHUNK_SIZE) {
      return unpackOverlayBase(centerChunk.overlay[ly * CHUNK_SIZE + lx]);
    }
    const tile = this.cache.getTile(wx, wy, z);
    return tile ? unpackOverlayBase(tile.overlay) : 0;
  }

  private resolveWorkshopSubIndex(
    z: number,
    cx: number,
    cy: number,
    centerChunk: CachedChunkData,
    wx: number,
    wy: number,
    baseId: number
  ): number {
    let cntL = 0;
    if (this.getOverlayBaseAt(z, cx, cy, centerChunk, wx - 1, wy) === baseId) {
      cntL = 1;
      if (this.getOverlayBaseAt(z, cx, cy, centerChunk, wx - 2, wy) === baseId) {
        cntL = 2;
      }
    }
    let cntU = 0;
    if (this.getOverlayBaseAt(z, cx, cy, centerChunk, wx, wy - 1) === baseId) {
      cntU = 1;
      if (this.getOverlayBaseAt(z, cx, cy, centerChunk, wx, wy - 2) === baseId) {
        cntU = 2;
      }
    }
    return (cntU % 3) * 3 + (cntL % 3);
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
    const wu = this.atlas.whitePixelUv.u;
    const wv = this.atlas.whitePixelUv.v;

    if (!data) {
      pair.terrainPos.fill(0);
      pair.overlayPos.fill(0);
      pair.terrainMesh.geometry.getBuffer('aPosition').update();
      pair.overlayMesh.geometry.getBuffer('aPosition').update();
      return;
    }

    const baseWx = cx * CHUNK_SIZE;
    const baseWy = cy * CHUNK_SIZE;

    for (let localIdx = 0; localIdx < CHUNK_TILES; localIdx++) {
      const lx = localIdx % CHUNK_SIZE;
      const ly = Math.floor(localIdx / CHUNK_SIZE);
      const wx = baseWx + lx;
      const wy = baseWy + ly;
      const px = lx * TILE_PX;
      const py = ly * TILE_PX;

      const tQuad0 = localIdx * 2;
      const tQuad1 = tQuad0 + 1;
      const oQuad0 = localIdx * 3;
      const oQuad1 = oQuad0 + 1;
      const oQuad2 = oQuad0 + 2;

      const flags = data.flags[localIdx];
      const isRevealed = (flags & TileFlag.REVEALED) !== 0;

      if (!isRevealed) {
        const voidFrame = this.atlas.framesById[SpriteId.AIR_VOID] ?? this.atlas.framesById[0];
        this.writeQuad(
          pair.terrainPos,
          pair.terrainUv,
          pair.terrainCol,
          tQuad0,
          px,
          py,
          TILE_PX,
          TILE_PX,
          voidFrame,
          invW,
          invH,
          1,
          1,
          1,
          1
        );
        this.clearQuad(pair.terrainPos, tQuad1);
        this.clearQuad(pair.overlayPos, oQuad0);
        this.clearQuad(pair.overlayPos, oQuad1);
        this.clearQuad(pair.overlayPos, oQuad2);
        continue;
      }

      const code = data.material[localIdx];
      const shape = unpackVisualShape(code);
      const mat = unpackVisualMaterial(code);

      if (shape === TileShape.OPEN_SPACE) {
        this.clearQuad(pair.terrainPos, tQuad0);
        if (!isBelow && z > 0) {
          const hasN = this.isNonOpenNeighbor(z, cx, cy, data, wx, wy - 1);
          const hasW = this.isNonOpenNeighbor(z, cx, cy, data, wx - 1, wy);
          if (hasN) {
            this.writeSolidQuad(
              pair.terrainPos,
              pair.terrainUv,
              pair.terrainCol,
              tQuad1,
              px,
              py,
              TILE_PX,
              2,
              wu,
              wv,
              DB32.DEEP_SLATE_NIGHT,
              0.72
            );
          } else if (hasW) {
            this.writeSolidQuad(
              pair.terrainPos,
              pair.terrainUv,
              pair.terrainCol,
              tQuad1,
              px,
              py,
              2,
              TILE_PX,
              wu,
              wv,
              DB32.DEEP_SLATE_NIGHT,
              0.55
            );
          } else {
            this.clearQuad(pair.terrainPos, tQuad1);
          }
        } else {
          this.clearQuad(pair.terrainPos, tQuad1);
        }
      } else {
        const spriteId = resolveTerrainSpriteId(shape, mat, flags, wx, wy, z);
        const frame = this.atlas.framesById[spriteId] ?? this.atlas.framesById[0];

        getMaterialTintRgb(mat, this.tmpRgb);
        const hash = tileSpatialHash(wx, wy, z);
        const micro = 0.965 + ((hash & 0x0f) / 15) * 0.065;
        let r = this.tmpRgb[0] * micro;
        let g = this.tmpRgb[1] * micro;
        let b = this.tmpRgb[2] * micro;

        if ((flags & TileFlag.ENGRAVED) !== 0) {
          r *= 1.05;
          g *= 1.02;
          b *= 0.95;
        } else if ((flags & TileFlag.SMOOTHED) !== 0) {
          r *= 1.02;
          g *= 1.02;
          b *= 1.04;
        }

        const isWall =
          shape === TileShape.WALL ||
          shape === TileShape.FORTIFICATION ||
          shape === TileShape.TREE_TRUNK;

        const nN = this.isSolidWallNeighbor(z, cx, cy, data, wx, wy - 1);
        const nS = this.isSolidWallNeighbor(z, cx, cy, data, wx, wy + 1);
        const nW = this.isSolidWallNeighbor(z, cx, cy, data, wx - 1, wy);
        const nE = this.isSolidWallNeighbor(z, cx, cy, data, wx + 1, wy);

        if (isWall) {
          const topMul = nN ? 0.94 : 1.09;
          const botMul = nS ? 0.95 : 0.78;
          const leftMul = nW ? 0.96 : 1.04;
          const rightMul = nE ? 0.96 : 0.92;
          this.writeQuadShaded(
            pair.terrainPos,
            pair.terrainUv,
            pair.terrainCol,
            tQuad0,
            px,
            py,
            TILE_PX,
            TILE_PX,
            frame,
            invW,
            invH,
            r * topMul * leftMul,
            g * topMul * leftMul,
            b * topMul * leftMul,
            r * topMul * rightMul,
            g * topMul * rightMul,
            b * topMul * rightMul,
            r * botMul * rightMul,
            g * botMul * rightMul,
            b * botMul * rightMul,
            r * botMul * leftMul,
            g * botMul * leftMul,
            b * botMul * leftMul
          );
          if (!nS && !isBelow) {
            this.writeSolidQuad(
              pair.terrainPos,
              pair.terrainUv,
              pair.terrainCol,
              tQuad1,
              px,
              py + TILE_PX - 2,
              TILE_PX,
              2,
              wu,
              wv,
              DB32.DEEP_SLATE_NIGHT,
              0.38
            );
          } else {
            this.clearQuad(pair.terrainPos, tQuad1);
          }
        } else {
          // Floor / ramp / stair / river: apply wall-to-floor ambient occlusion
          const tl = (nN ? 0.74 : 1.0) * (nW ? 0.86 : 1.0);
          const tr = (nN ? 0.74 : 1.0) * (nE ? 0.88 : 1.0);
          const br = (nS ? 0.9 : 1.0) * (nE ? 0.88 : 1.0);
          const bl = (nS ? 0.9 : 1.0) * (nW ? 0.86 : 1.0);
          this.writeQuadShaded(
            pair.terrainPos,
            pair.terrainUv,
            pair.terrainCol,
            tQuad0,
            px,
            py,
            TILE_PX,
            TILE_PX,
            frame,
            invW,
            invH,
            r * tl,
            g * tl,
            b * tl,
            r * tr,
            g * tr,
            b * tr,
            r * br,
            g * br,
            b * br,
            r * bl,
            g * bl,
            b * bl
          );
          this.clearQuad(pair.terrainPos, tQuad1);
        }
      }

      // Overlays (batched into overlayMesh quads)
      const rawOverlay = data.overlay[localIdx];
      const baseId = unpackOverlayBase(rawOverlay);
      const hasItem = (rawOverlay & OverlayFlag.ITEM) !== 0;
      const hasMiasma = (rawOverlay & OverlayFlag.MIASMA) !== 0;
      const priority = unpackOverlayPriority(rawOverlay);

      let slot0Used = false;
      let slot1Used = false;
      let slot2Used = false;

      if (baseId > 0 && baseId < OVERLAY_DESIGNATION_BASE) {
        const frame = this.atlas.framesById[baseId];
        if (frame) {
          this.writeQuad(
            pair.overlayPos,
            pair.overlayUv,
            pair.overlayCol,
            oQuad0,
            px,
            py,
            TILE_PX,
            TILE_PX,
            frame,
            invW,
            invH,
            1,
            1,
            1,
            1
          );
          slot0Used = true;
        }
      } else if (baseId >= OVERLAY_DESIGNATION_BASE && baseId < OVERLAY_STOCKPILE_BASE) {
        const desigType = baseId - OVERLAY_DESIGNATION_BASE;
        if (desigType !== DesignationType.NONE) {
          const color = getDesignationColor(desigType);
          const frame = this.atlas.framesById[SpriteId.DESIGNATION_DIG];
          if (frame) {
            this.writeQuadHex(
              pair.overlayPos,
              pair.overlayUv,
              pair.overlayCol,
              oQuad0,
              px,
              py,
              TILE_PX,
              TILE_PX,
              frame,
              invW,
              invH,
              color,
              0.92
            );
            slot0Used = true;
          }
          if (!isBelow && priority >= 1 && priority <= 7) {
            const pipColor =
              priority <= 2
                ? DB32.CORAL_RED
                : priority <= 4
                  ? DB32.BRIGHT_GOLD
                  : DB32.STEEL_SILVER;
            this.writeSolidQuad(
              pair.overlayPos,
              pair.overlayUv,
              pair.overlayCol,
              oQuad1,
              px + TILE_PX - 4,
              py + 1,
              3,
              3,
              wu,
              wv,
              pipColor,
              0.95
            );
            slot1Used = true;
          }
        }
      } else if (baseId >= OVERLAY_STOCKPILE_BASE && baseId <= OVERLAY_STOCKPILE_BASE + 12) {
        const catId = baseId - OVERLAY_STOCKPILE_BASE;
        const spId =
          catId === StockpileCategory.WOOD
            ? SpriteId.STOCKPILE_WOOD
            : catId === StockpileCategory.FOOD
              ? SpriteId.STOCKPILE_FOOD
              : SpriteId.STOCKPILE_STONE;
        const frame = this.atlas.framesById[spId];
        if (frame) {
          this.writeQuadHex(
            pair.overlayPos,
            pair.overlayUv,
            pair.overlayCol,
            oQuad0,
            px,
            py,
            TILE_PX,
            TILE_PX,
            frame,
            invW,
            invH,
            getStockpileTint(catId),
            0.88
          );
          slot0Used = true;
        }
      } else if (baseId >= OVERLAY_ZONE_BASE && baseId < OVERLAY_CROP_BASE) {
        if (!isBelow) {
          const zoneIdx = baseId - OVERLAY_ZONE_BASE;
          const color = getZoneColor(zoneIdx);
          this.writeSolidQuad(
            pair.overlayPos,
            pair.overlayUv,
            pair.overlayCol,
            oQuad0,
            px + 0.5,
            py + 0.5,
            TILE_PX - 1,
            TILE_PX - 1,
            wu,
            wv,
            color,
            0.22
          );
          slot0Used = true;
          this.writeSolidQuad(
            pair.overlayPos,
            pair.overlayUv,
            pair.overlayCol,
            oQuad1,
            px + 2,
            py + 2,
            3,
            3,
            wu,
            wv,
            color,
            0.88
          );
          slot1Used = true;
        }
      } else if (baseId >= OVERLAY_CROP_BASE && baseId < OVERLAY_WORKSHOP_BASE) {
        const cropOffset = baseId - OVERLAY_CROP_BASE;
        const cropSprite = resolveCropSpriteId(cropOffset);
        const frame = this.atlas.framesById[cropSprite];
        if (frame) {
          this.writeQuad(
            pair.overlayPos,
            pair.overlayUv,
            pair.overlayCol,
            oQuad0,
            px,
            py,
            TILE_PX,
            TILE_PX,
            frame,
            invW,
            invH,
            1,
            1,
            1,
            1
          );
          slot0Used = true;
        }
      } else if (baseId >= OVERLAY_WORKSHOP_BASE && baseId < OVERLAY_FURNITURE_BASE) {
        const wsIdx = baseId - OVERLAY_WORKSHOP_BASE;
        const subIdx = this.resolveWorkshopSubIndex(z, cx, cy, data, wx, wy, baseId);
        const wsSprite = resolveWorkshopSpriteId(wsIdx, subIdx);
        const frame = this.atlas.framesById[wsSprite];
        if (frame) {
          this.writeQuad(
            pair.overlayPos,
            pair.overlayUv,
            pair.overlayCol,
            oQuad0,
            px,
            py,
            TILE_PX,
            TILE_PX,
            frame,
            invW,
            invH,
            1,
            1,
            1,
            1
          );
          slot0Used = true;
        }
      } else if (baseId === OVERLAY_TRADE_POST) {
        const frame = this.atlas.framesById[SpriteId.FURNITURE_CRATE];
        if (frame) {
          this.writeQuadHex(
            pair.overlayPos,
            pair.overlayUv,
            pair.overlayCol,
            oQuad0,
            px,
            py,
            TILE_PX,
            TILE_PX,
            frame,
            invW,
            invH,
            BUILDING_META.trade_post.accentColor,
            0.95
          );
          slot0Used = true;
        }
      } else if (baseId >= OVERLAY_FURNITURE_BASE && baseId <= OVERLAY_FURNITURE_BASE + 15) {
        const furnIdx = baseId - OVERLAY_FURNITURE_BASE;
        const furnSprite = resolveFurnitureSpriteId(furnIdx);
        const frame = this.atlas.framesById[furnSprite];
        if (frame) {
          this.writeQuad(
            pair.overlayPos,
            pair.overlayUv,
            pair.overlayCol,
            oQuad0,
            px,
            py,
            TILE_PX,
            TILE_PX,
            frame,
            invW,
            invH,
            1,
            1,
            1,
            1
          );
          slot0Used = true;
        }
      } else if (baseId >= OVERLAY_TRAP_BASE && baseId <= OVERLAY_TRAP_BASE + 2) {
        const trapIdx = baseId - OVERLAY_TRAP_BASE;
        const trapSprite = resolveTrapSpriteId(trapIdx);
        const frame = this.atlas.framesById[trapSprite];
        if (frame) {
          const trapKind = TRAP_KINDS[trapIdx] ?? 'trap_cage';
          this.writeQuadHex(
            pair.overlayPos,
            pair.overlayUv,
            pair.overlayCol,
            oQuad0,
            px,
            py,
            TILE_PX,
            TILE_PX,
            frame,
            invW,
            invH,
            TRAP_META[trapKind].accentColor,
            1
          );
          slot0Used = true;
        }
      }

      if (!isBelow && !slot1Used && hasItem && shape !== TileShape.OPEN_SPACE) {
        this.writeSolidQuad(
          pair.overlayPos,
          pair.overlayUv,
          pair.overlayCol,
          oQuad1,
          px + 2,
          py + TILE_PX - 6,
          4,
          4,
          wu,
          wv,
          DB32.PALE_PARCHMENT,
          0.95
        );
        slot1Used = true;
      }

      if (!isBelow) {
        if ((flags & TileFlag.FORBIDDEN) !== 0) {
          this.writeSolidQuad(
            pair.overlayPos,
            pair.overlayUv,
            pair.overlayCol,
            oQuad2,
            px + 1,
            py + 1,
            TILE_PX - 2,
            TILE_PX - 2,
            wu,
            wv,
            DB32.CORAL_RED,
            0.35
          );
          slot2Used = true;
        } else if (hasMiasma) {
          this.writeSolidQuad(
            pair.overlayPos,
            pair.overlayUv,
            pair.overlayCol,
            oQuad2,
            px,
            py,
            TILE_PX,
            TILE_PX,
            wu,
            wv,
            DB32.ROYAL_VIOLET,
            0.38
          );
          slot2Used = true;
        }
      }

      if (!slot0Used) this.clearQuad(pair.overlayPos, oQuad0);
      if (!slot1Used) this.clearQuad(pair.overlayPos, oQuad1);
      if (!slot2Used) this.clearQuad(pair.overlayPos, oQuad2);
    }

    pair.terrainMesh.geometry.getBuffer('aPosition').update();
    pair.terrainMesh.geometry.getBuffer('aUV').update();
    pair.terrainMesh.geometry.getBuffer('aColor').update();
    pair.overlayMesh.geometry.getBuffer('aPosition').update();
    pair.overlayMesh.geometry.getBuffer('aUV').update();
    pair.overlayMesh.geometry.getBuffer('aColor').update();
  }

  private clearQuad(pos: Float32Array, quadIdx: number): void {
    pos.fill(0, quadIdx * 8, quadIdx * 8 + 8);
  }

  private writeSolidQuad(
    pos: Float32Array,
    uv: Float32Array,
    col: Float32Array,
    quadIdx: number,
    px: number,
    py: number,
    w: number,
    h: number,
    wu: number,
    wv: number,
    hexColor: number,
    alpha: number
  ): void {
    const vOff = quadIdx * 8;
    const cOff = quadIdx * 16;
    const x2 = px + w;
    const y2 = py + h;
    pos[vOff + 0] = px;
    pos[vOff + 1] = py;
    pos[vOff + 2] = x2;
    pos[vOff + 3] = py;
    pos[vOff + 4] = x2;
    pos[vOff + 5] = y2;
    pos[vOff + 6] = px;
    pos[vOff + 7] = y2;

    uv[vOff + 0] = wu;
    uv[vOff + 1] = wv;
    uv[vOff + 2] = wu;
    uv[vOff + 3] = wv;
    uv[vOff + 4] = wu;
    uv[vOff + 5] = wv;
    uv[vOff + 6] = wu;
    uv[vOff + 7] = wv;

    const r = ((hexColor >> 16) & 0xff) / 255;
    const g = ((hexColor >> 8) & 0xff) / 255;
    const b = (hexColor & 0xff) / 255;
    for (let i = 0; i < 4; i++) {
      const o = cOff + i * 4;
      col[o + 0] = r;
      col[o + 1] = g;
      col[o + 2] = b;
      col[o + 3] = alpha;
    }
  }

  private writeQuadHex(
    pos: Float32Array,
    uv: Float32Array,
    col: Float32Array,
    quadIdx: number,
    px: number,
    py: number,
    w: number,
    h: number,
    frame: { x: number; y: number; w: number; h: number },
    invW: number,
    invH: number,
    hexColor: number,
    alpha: number
  ): void {
    const r = ((hexColor >> 16) & 0xff) / 255;
    const g = ((hexColor >> 8) & 0xff) / 255;
    const b = (hexColor & 0xff) / 255;
    this.writeQuad(pos, uv, col, quadIdx, px, py, w, h, frame, invW, invH, r, g, b, alpha);
  }

  private writeQuad(
    pos: Float32Array,
    uv: Float32Array,
    col: Float32Array,
    quadIdx: number,
    px: number,
    py: number,
    w: number,
    h: number,
    frame: { x: number; y: number; w: number; h: number },
    invW: number,
    invH: number,
    r: number,
    g: number,
    b: number,
    alpha: number
  ): void {
    this.writeQuadShaded(
      pos,
      uv,
      col,
      quadIdx,
      px,
      py,
      w,
      h,
      frame,
      invW,
      invH,
      r,
      g,
      b,
      r,
      g,
      b,
      r,
      g,
      b,
      r,
      g,
      b,
      alpha
    );
  }

  private writeQuadShaded(
    pos: Float32Array,
    uv: Float32Array,
    col: Float32Array,
    quadIdx: number,
    px: number,
    py: number,
    w: number,
    h: number,
    frame: { x: number; y: number; w: number; h: number },
    invW: number,
    invH: number,
    r0: number,
    g0: number,
    b0: number,
    r1: number,
    g1: number,
    b1: number,
    r2: number,
    g2: number,
    b2: number,
    r3: number,
    g3: number,
    b3: number,
    alpha = 1
  ): void {
    const vOff = quadIdx * 8;
    const cOff = quadIdx * 16;
    const x2 = px + w;
    const y2 = py + h;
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

    col[cOff + 0] = Math.min(1, r0);
    col[cOff + 1] = Math.min(1, g0);
    col[cOff + 2] = Math.min(1, b0);
    col[cOff + 3] = alpha;

    col[cOff + 4] = Math.min(1, r1);
    col[cOff + 5] = Math.min(1, g1);
    col[cOff + 6] = Math.min(1, b1);
    col[cOff + 7] = alpha;

    col[cOff + 8] = Math.min(1, r2);
    col[cOff + 9] = Math.min(1, g2);
    col[cOff + 10] = Math.min(1, b2);
    col[cOff + 11] = alpha;

    col[cOff + 12] = Math.min(1, r3);
    col[cOff + 13] = Math.min(1, g3);
    col[cOff + 14] = Math.min(1, b3);
    col[cOff + 15] = alpha;
  }
}
