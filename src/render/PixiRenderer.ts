import { Application, Container, TextureStyle } from 'pixi.js';
import { DB32 } from '../shared/constants';
import type { DirtyChunkDiff, EntityDelta } from '../shared/protocol';
import type { TileRect, ToolMode } from '../shared/types';
import { type LoadedAtlas, loadTileAtlas } from './AtlasLoader';
import { CameraController } from './CameraController';
import { ChunkCache } from './ChunkCache';
import { ChunkMeshManager } from './ChunkMeshManager';
import { EntityLayer } from './EntityLayer';
import { OverlayLayer } from './OverlayLayer';

export class PixiRenderer {
  private app: Application | null = null;
  private worldContainer = new Container();
  private atlas: LoadedAtlas | null = null;
  private chunkCache = new ChunkCache();
  private chunkMeshes: ChunkMeshManager | null = null;
  private entityLayer: EntityLayer | null = null;
  private overlayLayer: OverlayLayer;
  private host: HTMLElement;
  private onContextLossChange?: (lost: boolean) => void;
  private resizeObserver: ResizeObserver | null = null;

  readonly camera = new CameraController();

  constructor(host: HTMLElement, onContextLossChange?: (lost: boolean) => void) {
    this.host = host;
    this.onContextLossChange = onContextLossChange;
    this.overlayLayer = new OverlayLayer(this.chunkCache);
  }

  async init(): Promise<void> {
    TextureStyle.defaultOptions.scaleMode = 'nearest';
    const app = new Application();
    await app.init({
      preference: 'webgl',
      resizeTo: this.host,
      resolution: Math.min(window.devicePixelRatio || 1, 3),
      autoDensity: true,
      roundPixels: true,
      antialias: false,
      backgroundColor: DB32.DEEP_SLATE_NIGHT,
    });
    this.app = app;

    app.canvas.classList.add('fortress-canvas');
    app.canvas.style.display = 'block';
    app.canvas.style.width = '100%';
    app.canvas.style.height = '100%';
    app.canvas.style.touchAction = 'none';
    app.canvas.style.userSelect = 'none';
    (app.canvas.style as CSSStyleDeclaration & { webkitUserSelect?: string }).webkitUserSelect =
      'none';
    app.canvas.setAttribute('data-testid', 'fortress-canvas');
    this.host.appendChild(app.canvas);

    app.canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      app.ticker.stop();
      this.onContextLossChange?.(true);
    });
    app.canvas.addEventListener('webglcontextrestored', () => {
      this.atlas?.baseTexture.source.update();
      this.chunkMeshes?.rebuildAllVisible();
      app.ticker.start();
      this.onContextLossChange?.(false);
    });

    this.atlas = await loadTileAtlas();
    this.chunkMeshes = new ChunkMeshManager(this.atlas, this.chunkCache);
    this.entityLayer = new EntityLayer(this.atlas);

    this.worldContainer.addChild(
      this.chunkMeshes.container,
      this.entityLayer.container,
      this.overlayLayer.container
    );
    app.stage.addChild(this.worldContainer);

    this.syncViewport();
    this.resizeObserver = new ResizeObserver(() => this.onResize());
    this.resizeObserver.observe(this.host);
    window.addEventListener('resize', this.onResize);
    window.visualViewport?.addEventListener('resize', this.onResize);
  }

  private onResize = (): void => {
    this.app?.resize();
    this.syncViewport();
  };

  resetWorld(): void {
    this.chunkCache.clear();
    this.entityLayer?.clear();
    this.overlayLayer.setMarquee(null, false);
    this.overlayLayer.setInspectedTile(null, null);
    this.chunkMeshes?.rebuildAllVisible();
  }

  getChunkCache(): ChunkCache {
    return this.chunkCache;
  }

  getLoadedAtlas(): LoadedAtlas | null {
    return this.atlas;
  }

  syncViewport(): void {
    const rect = this.host.getBoundingClientRect();
    this.camera.setViewport(rect.width || window.innerWidth, rect.height || window.innerHeight);
    this.syncCameraTransform();
  }

  syncCameraTransform(): void {
    const tf = this.camera.getContainerTransform();
    this.worldContainer.x = tf.x;
    this.worldContainer.y = tf.y;
    this.worldContainer.scale.set(tf.scale);
  }

  setActiveZ(z: number): void {
    this.chunkMeshes?.setActiveZ(z);
    this.entityLayer?.setActiveZ(z);
  }

  applyChunks(diffs: DirtyChunkDiff[]): void {
    for (const diff of diffs) {
      this.chunkCache.applyDiff(diff);
      this.chunkMeshes?.rebuildIfVisible(diff.z, diff.cx, diff.cy);
    }
  }

  applyEntities(delta: EntityDelta): void {
    this.entityLayer?.applyDelta(delta);
  }

  setMarquee(
    rect: TileRect | null,
    confirmed = false,
    activeZ?: number,
    tool: ToolMode = 'dig',
    subTool?: string
  ): void {
    this.overlayLayer.setMarquee(rect, confirmed, activeZ, tool, subTool);
  }

  setInspectedTile(tx: number | null, ty: number | null): void {
    this.overlayLayer.setInspectedTile(tx, ty);
  }

  centerOnTile(tx: number, ty: number): void {
    this.camera.centerOnTile(tx, ty);
    this.syncCameraTransform();
  }

  getCanvasElement(): HTMLCanvasElement | null {
    return this.app?.canvas ?? null;
  }

  dispose(): void {
    this.resizeObserver?.disconnect();
    window.removeEventListener('resize', this.onResize);
    window.visualViewport?.removeEventListener('resize', this.onResize);
    this.app?.destroy(true, { children: true });
    this.app = null;
  }
}
