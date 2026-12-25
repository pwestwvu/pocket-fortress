import { MAP_HEIGHT, MAP_WIDTH, TILE_PX } from '../shared/constants';

export class CameraController {
  x = 48 * TILE_PX;
  y = 48 * TILE_PX;
  zoom = 2.0;

  readonly minZoom = 0.5;
  readonly maxZoom = 4.0;

  private viewportWidth = 390;
  private viewportHeight = 844;

  setViewport(width: number, height: number): void {
    this.viewportWidth = Math.max(1, width);
    this.viewportHeight = Math.max(1, height);
    this.clampPosition();
  }

  centerOnTile(tx: number, ty: number): void {
    this.x = (tx + 0.5) * TILE_PX;
    this.y = (ty + 0.5) * TILE_PX;
    this.clampPosition();
  }

  panByScreenDelta(dx: number, dy: number): void {
    this.x -= dx / this.zoom;
    this.y -= dy / this.zoom;
    this.clampPosition();
  }

  zoomAtScreenPoint(factor: number, screenX: number, screenY: number): void {
    const worldBefore = this.screenToWorld(screenX, screenY);
    const nextZoom = Math.max(this.minZoom, Math.min(this.maxZoom, this.zoom * factor));
    this.zoom = nextZoom;

    // Keep worldBefore anchored under (screenX, screenY)
    this.x = worldBefore.wx - (screenX - this.viewportWidth / 2) / this.zoom;
    this.y = worldBefore.wy - (screenY - this.viewportHeight / 2) / this.zoom;
    this.clampPosition();
  }

  snapZoomIfClose(): void {
    for (const target of [1, 2, 3, 4]) {
      if (Math.abs(this.zoom - target) < 0.08) {
        this.zoom = target;
        break;
      }
    }
  }

  screenToWorld(screenX: number, screenY: number): { wx: number; wy: number } {
    return {
      wx: this.x + (screenX - this.viewportWidth / 2) / this.zoom,
      wy: this.y + (screenY - this.viewportHeight / 2) / this.zoom,
    };
  }

  screenToTile(screenX: number, screenY: number): { tx: number; ty: number } {
    const { wx, wy } = this.screenToWorld(screenX, screenY);
    return {
      tx: Math.max(0, Math.min(MAP_WIDTH - 1, Math.floor(wx / TILE_PX))),
      ty: Math.max(0, Math.min(MAP_HEIGHT - 1, Math.floor(wy / TILE_PX))),
    };
  }

  getContainerTransform(): { x: number; y: number; scale: number } {
    return {
      x: Math.round(this.viewportWidth / 2 - this.x * this.zoom),
      y: Math.round(this.viewportHeight / 2 - this.y * this.zoom),
      scale: this.zoom,
    };
  }

  private clampPosition(): void {
    const maxW = MAP_WIDTH * TILE_PX;
    const maxH = MAP_HEIGHT * TILE_PX;
    this.x = Math.max(0, Math.min(maxW, this.x));
    this.y = Math.max(0, Math.min(maxH, this.y));
  }
}
