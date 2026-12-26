import type { LoadedAtlas } from '../render/AtlasLoader';
import { resolveTerrainSpriteId } from '../render/AtlasLoader';
import type { ChunkCache } from '../render/ChunkCache';
import { SpriteId, TileFlag, TileShape } from '../shared/constants';

const LOUPE_SIZE = 96;
const ZOOM = 3; // 16px tile * 3 = 48px per tile

export class MagnifierLoupe {
  readonly canvas = document.createElement('canvas');
  private ctx: CanvasRenderingContext2D | null;
  private atlasImg: HTMLImageElement;
  private imgReady = false;
  private enabled = true;
  private visible = false;

  constructor() {
    this.canvas.className = 'magnifier-loupe';
    this.canvas.setAttribute('data-testid', 'magnifier-loupe');
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    this.canvas.width = LOUPE_SIZE * dpr;
    this.canvas.height = LOUPE_SIZE * dpr;
    this.ctx = this.canvas.getContext('2d');
    if (this.ctx) {
      this.ctx.scale(dpr, dpr);
      this.ctx.imageSmoothingEnabled = false;
    }

    this.atlasImg = new Image();
    this.atlasImg.onload = () => {
      this.imgReady = true;
    };
    this.atlasImg.src = `${import.meta.env.BASE_URL}assets/tiles/atlas.png`;
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) {
      this.hide();
    }
  }

  isEnabled(): boolean {
    return this.enabled;
  }

  show(
    clientX: number,
    clientY: number,
    tx: number,
    ty: number,
    activeZ: number,
    cache: ChunkCache,
    atlas: LoadedAtlas | null
  ): void {
    if (!this.enabled) return;

    const safeTop = parseFloat(
      getComputedStyle(document.documentElement).getPropertyValue('--safe-top') || '0'
    ) || 0;
    const flipBelow = clientY < 110 + safeTop;
    const yOffset = flipBelow ? 72 : -72;

    const left = Math.max(8, Math.min(window.innerWidth - LOUPE_SIZE - 8, clientX - LOUPE_SIZE / 2));
    const top = Math.max(
      8,
      Math.min(window.innerHeight - LOUPE_SIZE - 8, clientY + yOffset - LOUPE_SIZE / 2)
    );

    this.canvas.style.left = `${Math.round(left)}px`;
    this.canvas.style.top = `${Math.round(top)}px`;

    if (!this.visible) {
      this.visible = true;
      this.canvas.classList.add('open');
    }

    this.draw(tx, ty, activeZ, cache, atlas);
  }

  hide(): void {
    if (!this.visible) return;
    this.visible = false;
    this.canvas.classList.remove('open');
  }

  private draw(
    centerTx: number,
    centerTy: number,
    activeZ: number,
    cache: ChunkCache,
    atlas: LoadedAtlas | null
  ): void {
    const ctx = this.ctx;
    if (!ctx) return;

    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = '#222034';
    ctx.fillRect(0, 0, LOUPE_SIZE, LOUPE_SIZE);

    const tileDrawSize = 16 * ZOOM; // 48px
    const centerOffset = LOUPE_SIZE / 2 - tileDrawSize / 2; // 24px

    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const tx = centerTx + dx;
        const ty = centerTy + dy;
        const drawX = centerOffset + dx * tileDrawSize;
        const drawY = centerOffset + dy * tileDrawSize;

        const tile = cache.getTile(tx, ty, activeZ);
        if (!tile) continue;

        const isRevealed = (tile.flags & TileFlag.REVEALED) !== 0;
        if (!isRevealed) {
          ctx.fillStyle = '#000000';
          ctx.fillRect(drawX, drawY, tileDrawSize, tileDrawSize);
          continue;
        }

        if (this.imgReady && atlas) {
          if (tile.shape === TileShape.OPEN_SPACE && activeZ > 0) {
            const below = cache.getTile(tx, ty, activeZ - 1);
            if (below && below.shape !== TileShape.OPEN_SPACE) {
              const belowSprite = resolveTerrainSpriteId(below.shape, below.materialId);
              const frame = atlas.framesById[belowSprite];
              if (frame) {
                ctx.save();
                ctx.globalAlpha = 0.55;
                ctx.drawImage(
                  this.atlasImg,
                  frame.x,
                  frame.y,
                  frame.w,
                  frame.h,
                  drawX,
                  drawY,
                  tileDrawSize,
                  tileDrawSize
                );
                ctx.restore();
              }
            }
          } else if (tile.shape !== TileShape.OPEN_SPACE) {
            const spriteId = resolveTerrainSpriteId(tile.shape, tile.materialId);
            const frame = atlas.framesById[spriteId] ?? atlas.framesById[SpriteId.AIR_VOID];
            if (frame) {
              ctx.drawImage(
                this.atlasImg,
                frame.x,
                frame.y,
                frame.w,
                frame.h,
                drawX,
                drawY,
                tileDrawSize,
                tileDrawSize
              );
            }
          }

          if (tile.overlay > 0) {
            const ovFrame = atlas.framesById[tile.overlay];
            if (ovFrame) {
              ctx.drawImage(
                this.atlasImg,
                ovFrame.x,
                ovFrame.y,
                ovFrame.w,
                ovFrame.h,
                drawX,
                drawY,
                tileDrawSize,
                tileDrawSize
              );
            }
          }
        }

        if ((tile.flags & TileFlag.FORBIDDEN) !== 0) {
          ctx.fillStyle = 'rgba(217, 87, 99, 0.35)';
          ctx.fillRect(drawX, drawY, tileDrawSize, tileDrawSize);
        }
      }
    }

    // Center tile border
    ctx.strokeStyle = 'rgba(251, 242, 54, 0.75)';
    ctx.lineWidth = 1;
    ctx.strokeRect(centerOffset + 0.5, centerOffset + 0.5, tileDrawSize - 1, tileDrawSize - 1);

    // 1px #5fcde4 crosshair
    ctx.fillStyle = '#5fcde4';
    ctx.fillRect(LOUPE_SIZE / 2 - 0.5, 0, 1, LOUPE_SIZE);
    ctx.fillRect(0, LOUPE_SIZE / 2 - 0.5, LOUPE_SIZE, 1);
  }
}
