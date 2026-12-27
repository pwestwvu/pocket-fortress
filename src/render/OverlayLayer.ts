import { Container, Graphics } from 'pixi.js';
import {
  DB32,
  MaterialId,
  SHRUB_MATERIALS,
  TILE_PX,
  TileFlag,
  TileShape,
} from '../shared/constants';
import type { TileRect, ToolMode } from '../shared/types';
import type { ChunkCache } from './ChunkCache';

export function isMarqueeTileValid(
  cache: ChunkCache,
  tx: number,
  ty: number,
  z: number,
  tool: ToolMode,
  subTool?: string
): boolean {
  const tile = cache.getTile(tx, ty, z);
  if (!tile) return false;

  if (tool === 'dig') {
    if (subTool === 'cancel' || subTool === 'forbid') return true;
    if (subTool === 'chop') {
      return tile.shape === TileShape.TREE_TRUNK || tile.shape === TileShape.TREE_CANOPY;
    }
    if (subTool === 'gather') {
      return (SHRUB_MATERIALS as readonly number[]).includes(tile.materialId);
    }
    if (subTool === 'smooth') {
      return tile.shape === TileShape.WALL || tile.shape === TileShape.FLOOR;
    }
    if (subTool === 'engrave') {
      return (
        (tile.shape === TileShape.WALL || tile.shape === TileShape.FLOOR) &&
        (tile.flags & TileFlag.SMOOTHED) !== 0
      );
    }
    if (subTool === 'carve_slit') {
      return tile.shape === TileShape.WALL;
    }
    if (tile.materialId === MaterialId.BEDROCK || tile.shape === TileShape.OPEN_SPACE) {
      return false;
    }
    if (tile.shape === TileShape.RIVER_DEEP) return false;
    return true;
  }

  if (tool === 'stockpile' && subTool === 'delete') {
    return true;
  }

  if (tool === 'build' || tool === 'zone' || tool === 'stockpile') {
    if (
      tile.materialId === MaterialId.BEDROCK ||
      tile.shape === TileShape.OPEN_SPACE ||
      tile.shape === TileShape.WALL ||
      tile.shape === TileShape.RIVER_DEEP
    ) {
      return false;
    }
    if (tool === 'zone' && subTool === 'farm_plot') {
      return (
        tile.shape === TileShape.FLOOR ||
        tile.shape === TileShape.RAMP ||
        tile.shape === TileShape.RIVER_FORD
      );
    }
    return true;
  }

  return true;
}

export class OverlayLayer {
  readonly container = new Container();
  private marqueeGraphics = new Graphics();
  private inspectGraphics = new Graphics();
  private chunkCache: ChunkCache | null;

  constructor(chunkCache: ChunkCache | null = null) {
    this.chunkCache = chunkCache;
    this.container.addChild(this.marqueeGraphics, this.inspectGraphics);
  }

  setChunkCache(cache: ChunkCache): void {
    this.chunkCache = cache;
  }

  setMarquee(
    rect: TileRect | null,
    confirmed = false,
    activeZ?: number,
    tool: ToolMode = 'dig',
    subTool?: string
  ): void {
    this.marqueeGraphics.clear();
    if (!rect) return;
    const x0 = Math.min(rect.x0, rect.x1);
    const y0 = Math.min(rect.y0, rect.y1);
    const x1 = Math.max(rect.x0, rect.x1);
    const y1 = Math.max(rect.y0, rect.y1);
    const w = (x1 - x0 + 1) * TILE_PX;
    const h = (y1 - y0 + 1) * TILE_PX;
    const validColor = confirmed ? DB32.BRIGHT_GOLD : DB32.ROYAL_BLUE;

    if (this.chunkCache && activeZ !== undefined) {
      for (let ty = y0; ty <= y1; ty++) {
        for (let tx = x0; tx <= x1; tx++) {
          const valid = isMarqueeTileValid(this.chunkCache, tx, ty, activeZ, tool, subTool);
          if (valid) {
            this.marqueeGraphics
              .rect(tx * TILE_PX, ty * TILE_PX, TILE_PX, TILE_PX)
              .fill({ color: validColor, alpha: 0.22 });
          } else {
            this.marqueeGraphics
              .rect(tx * TILE_PX, ty * TILE_PX, TILE_PX, TILE_PX)
              .fill({ color: DB32.CORAL_RED, alpha: 0.42 });
          }
        }
      }
    } else {
      this.marqueeGraphics
        .rect(x0 * TILE_PX, y0 * TILE_PX, w, h)
        .fill({ color: validColor, alpha: 0.22 });
    }

    this.marqueeGraphics
      .rect(x0 * TILE_PX, y0 * TILE_PX, w, h)
      .stroke({ color: DB32.BRIGHT_GOLD, width: 1.5, alpha: 0.95 });
  }

  setInspectedTile(tx: number | null, ty: number | null): void {
    this.inspectGraphics.clear();
    if (tx === null || ty === null) return;
    this.inspectGraphics
      .rect(tx * TILE_PX, ty * TILE_PX, TILE_PX, TILE_PX)
      .stroke({ color: DB32.ICE_CYAN, width: 1.5, alpha: 1 });
  }
}
