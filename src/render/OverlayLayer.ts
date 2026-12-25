import { Container, Graphics } from 'pixi.js';
import { DB32, TILE_PX } from '../shared/constants';
import type { TileRect } from '../shared/types';

export class OverlayLayer {
  readonly container = new Container();
  private marqueeGraphics = new Graphics();
  private inspectGraphics = new Graphics();

  constructor() {
    this.container.addChild(this.marqueeGraphics, this.inspectGraphics);
  }

  setMarquee(rect: TileRect | null, confirmed = false): void {
    this.marqueeGraphics.clear();
    if (!rect) return;
    const x0 = Math.min(rect.x0, rect.x1);
    const y0 = Math.min(rect.y0, rect.y1);
    const w = (Math.abs(rect.x1 - rect.x0) + 1) * TILE_PX;
    const h = (Math.abs(rect.y1 - rect.y0) + 1) * TILE_PX;
    const color = confirmed ? DB32.BRIGHT_GOLD : DB32.ROYAL_BLUE;

    this.marqueeGraphics
      .rect(x0 * TILE_PX, y0 * TILE_PX, w, h)
      .fill({ color, alpha: 0.22 })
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
