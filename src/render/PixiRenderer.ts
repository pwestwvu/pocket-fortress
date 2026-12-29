import { Application, Container, Sprite, Texture, TextureStyle } from 'pixi.js';
import {
  CHUNK_SIZE,
  CHUNK_TILES,
  CHUNKS_PER_AXIS,
  DB32,
  MaterialId,
  OVERLAY_FURNITURE_BASE,
  OVERLAY_WORKSHOP_BASE,
  TILE_PX,
  TileFlag,
  TileShape,
  unpackOverlayBase,
  unpackVisualMaterial,
  unpackVisualShape,
} from '../shared/constants';
import type { DirtyChunkDiff, EntityDelta } from '../shared/protocol';
import type { TileRect, ToolMode } from '../shared/types';
import { type LoadedAtlas, loadTileAtlas } from './AtlasLoader';
import { CameraController } from './CameraController';
import { ChunkCache } from './ChunkCache';
import { ChunkMeshManager } from './ChunkMeshManager';
import { EntityLayer } from './EntityLayer';
import { OverlayLayer } from './OverlayLayer';

interface AmbientSpore {
  sprite: Sprite;
  anchorX: number;
  anchorY: number;
  phase: number;
  speed: number;
  active: boolean;
}

interface AmbientPulse {
  sprite: Sprite;
  phase: number;
  active: boolean;
}

const MAX_SPORES = 24;
const MAX_HEARTHS = 12;
const MAX_SHIMMERS = 24;

export class PixiRenderer {
  private app: Application | null = null;
  private worldContainer = new Container();
  private ambientContainer = new Container();
  private atlas: LoadedAtlas | null = null;
  private chunkCache = new ChunkCache();
  private chunkMeshes: ChunkMeshManager | null = null;
  private entityLayer: EntityLayer | null = null;
  private overlayLayer: OverlayLayer;
  private host: HTMLElement;
  private onContextLossChange?: (lost: boolean) => void;
  private resizeObserver: ResizeObserver | null = null;
  private activeZ = 3;
  private ambientTime = 0;
  private spores: AmbientSpore[] = [];
  private hearths: AmbientPulse[] = [];
  private shimmers: AmbientPulse[] = [];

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
    app.canvas.style.imageRendering = 'pixelated';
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
    this.initAmbientPool();

    this.worldContainer.addChild(
      this.chunkMeshes.container,
      this.ambientContainer,
      this.entityLayer.container,
      this.overlayLayer.container
    );
    app.stage.addChild(this.worldContainer);
    app.ticker.add(this.onAmbientTick);

    this.syncViewport();
    this.resizeObserver = new ResizeObserver(() => this.onResize());
    this.resizeObserver.observe(this.host);
    window.addEventListener('resize', this.onResize);
    window.visualViewport?.addEventListener('resize', this.onResize);
  }

  private onResize = (): void => {
    if (this.app) {
      const targetDpr = Math.min(window.devicePixelRatio || 1, 3);
      if (this.app.renderer.resolution !== targetDpr) {
        this.app.renderer.resolution = targetDpr;
      }
      this.app.resize();
    }
    this.syncViewport();
  };

  resetWorld(): void {
    this.chunkCache.clear();
    this.entityLayer?.clear();
    this.overlayLayer.setMarquee(null, false);
    this.overlayLayer.setInspectedTile(null, null);
    this.chunkMeshes?.rebuildAllVisible();
    this.refreshAmbientAnchors();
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
    this.activeZ = z;
    this.chunkMeshes?.setActiveZ(z);
    this.entityLayer?.setActiveZ(z);
    this.refreshAmbientAnchors();
  }

  applyChunks(diffs: DirtyChunkDiff[]): void {
    if (diffs.length === 0) return;
    let touchedActiveZ = false;
    const toRebuild = new Map<string, { z: number; cx: number; cy: number }>();
    for (const diff of diffs) {
      if (diff.z === this.activeZ) touchedActiveZ = true;
      this.chunkCache.applyDiff(diff);
      for (let dy = -1; dy <= 1; dy++) {
        const ncy = diff.cy + dy;
        if (ncy < 0 || ncy >= CHUNKS_PER_AXIS) continue;
        for (let dx = -1; dx <= 1; dx++) {
          const ncx = diff.cx + dx;
          if (ncx < 0 || ncx >= CHUNKS_PER_AXIS) continue;
          toRebuild.set(`${diff.z}:${ncx}:${ncy}`, { z: diff.z, cx: ncx, cy: ncy });
        }
      }
    }
    for (const item of toRebuild.values()) {
      this.chunkMeshes?.rebuildIfVisible(item.z, item.cx, item.cy);
    }
    if (touchedActiveZ) {
      this.refreshAmbientAnchors();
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

  private initAmbientPool(): void {
    const sporeColors = [DB32.ICE_CYAN, DB32.BLOSSOM_PINK, DB32.SPRING_LIME, DB32.MIST_WHITE_BLUE];
    for (let i = 0; i < MAX_SPORES; i++) {
      const sprite = new Sprite(Texture.WHITE);
      sprite.width = 2;
      sprite.height = 2;
      sprite.tint = sporeColors[i % sporeColors.length];
      sprite.visible = false;
      this.ambientContainer.addChild(sprite);
      this.spores.push({
        sprite,
        anchorX: 0,
        anchorY: 0,
        phase: i * 1.37,
        speed: 0.7 + (i % 4) * 0.2,
        active: false,
      });
    }

    for (let i = 0; i < MAX_HEARTHS; i++) {
      const sprite = new Sprite(Texture.WHITE);
      sprite.width = TILE_PX;
      sprite.height = TILE_PX;
      sprite.tint = i % 2 === 0 ? DB32.AMBER_ORANGE : DB32.BRIGHT_GOLD;
      sprite.visible = false;
      this.ambientContainer.addChild(sprite);
      this.hearths.push({ sprite, phase: i * 1.91, active: false });
    }

    for (let i = 0; i < MAX_SHIMMERS; i++) {
      const sprite = new Sprite(Texture.WHITE);
      sprite.width = 4;
      sprite.height = 1;
      sprite.tint = i % 2 === 0 ? DB32.ICE_CYAN : DB32.MIST_WHITE_BLUE;
      sprite.visible = false;
      this.ambientContainer.addChild(sprite);
      this.shimmers.push({ sprite, phase: i * 1.13, active: false });
    }
  }

  private refreshAmbientAnchors(): void {
    if (this.spores.length === 0) return;
    let sporeCount = 0;
    let hearthCount = 0;
    let shimmerCount = 0;
    const isCavernZ =
      (this.activeZ >= 8 && this.activeZ <= 16) || (this.activeZ >= 26 && this.activeZ <= 34);
    const fungiCandidates: Array<{ x: number; y: number }> = [];
    const mossCandidates: Array<{ x: number; y: number }> = [];

    for (let cy = 0; cy < CHUNKS_PER_AXIS; cy++) {
      for (let cx = 0; cx < CHUNKS_PER_AXIS; cx++) {
        const chunk = this.chunkCache.getChunk(this.activeZ, cx, cy);
        if (!chunk) continue;
        const baseWx = cx * CHUNK_SIZE;
        const baseWy = cy * CHUNK_SIZE;

        for (let i = 0; i < CHUNK_TILES; i++) {
          if ((chunk.flags[i] & TileFlag.REVEALED) === 0) continue;
          const lx = i % CHUNK_SIZE;
          const ly = Math.floor(i / CHUNK_SIZE);
          const wx = baseWx + lx;
          const wy = baseWy + ly;
          const px = wx * TILE_PX;
          const py = wy * TILE_PX;

          const code = chunk.material[i];
          const shape = unpackVisualShape(code);
          const mat = unpackVisualMaterial(code);
          const baseOverlay = unpackOverlayBase(chunk.overlay[i]);

          if (
            hearthCount < MAX_HEARTHS &&
            baseOverlay >= OVERLAY_WORKSHOP_BASE &&
            baseOverlay < OVERLAY_FURNITURE_BASE &&
            ((wx + wy) & 3) === 0
          ) {
            const h = this.hearths[hearthCount++];
            h.sprite.x = px;
            h.sprite.y = py;
            h.sprite.visible = true;
            h.active = true;
          }

          if (
            shimmerCount < MAX_SHIMMERS &&
            (shape === TileShape.RIVER_FORD || mat === MaterialId.CAVERN_POOL) &&
            ((wx * 3 + wy * 5) & 7) === 0
          ) {
            const s = this.shimmers[shimmerCount++];
            s.sprite.x = px + 3 + ((wx * 7) % 8);
            s.sprite.y = py + 4 + ((wy * 5) % 8);
            s.sprite.visible = true;
            s.active = true;
          }

          if (mat === MaterialId.LANTERN_CAP || mat === MaterialId.SPORE_STALK) {
            fungiCandidates.push({ x: px + TILE_PX * 0.5, y: py + TILE_PX * 0.5 });
          } else if (isCavernZ && mat === MaterialId.GLOOM_MOSS && ((wx + wy) & 7) === 0) {
            mossCandidates.push({ x: px + TILE_PX * 0.5, y: py + TILE_PX * 0.5 });
          }
        }
      }
    }

    const assignSpores = (candidates: Array<{ x: number; y: number }>) => {
      const remaining = MAX_SPORES - sporeCount;
      if (remaining <= 0 || candidates.length === 0) return;
      const slots = Math.min(remaining, candidates.length);
      for (let k = 0; k < slots; k++) {
        const c = candidates[Math.floor((k * candidates.length) / slots)];
        const sp = this.spores[sporeCount++];
        sp.anchorX = c.x;
        sp.anchorY = c.y;
        sp.sprite.x = sp.anchorX;
        sp.sprite.y = sp.anchorY;
        sp.sprite.visible = true;
        sp.active = true;
      }
    };

    assignSpores(fungiCandidates);
    assignSpores(mossCandidates);

    for (let i = sporeCount; i < MAX_SPORES; i++) {
      this.spores[i].active = false;
      this.spores[i].sprite.visible = false;
    }
    for (let i = hearthCount; i < MAX_HEARTHS; i++) {
      this.hearths[i].active = false;
      this.hearths[i].sprite.visible = false;
    }
    for (let i = shimmerCount; i < MAX_SHIMMERS; i++) {
      this.shimmers[i].active = false;
      this.shimmers[i].sprite.visible = false;
    }
  }

  private onAmbientTick = (ticker: { deltaMS: number }): void => {
    this.ambientTime += Math.min(ticker.deltaMS, 50) * 0.001;
    const t = this.ambientTime;

    for (let i = 0; i < MAX_SPORES; i++) {
      const sp = this.spores[i];
      if (!sp.active) continue;
      const cycle = (t * sp.speed + sp.phase) % 6.283185;
      sp.sprite.x = Math.round(sp.anchorX + Math.sin(cycle) * 6);
      sp.sprite.y = Math.round(sp.anchorY - ((t * 4 * sp.speed + sp.phase) % 12) + 4);
      sp.sprite.alpha = 0.28 + 0.32 * (0.5 + 0.5 * Math.sin(cycle * 2));
    }

    for (let i = 0; i < MAX_HEARTHS; i++) {
      const h = this.hearths[i];
      if (!h.active) continue;
      h.sprite.alpha = 0.07 + 0.06 * Math.sin(t * 7.5 + h.phase);
    }

    for (let i = 0; i < MAX_SHIMMERS; i++) {
      const s = this.shimmers[i];
      if (!s.active) continue;
      const pulse = Math.sin(t * 3.2 + s.phase);
      s.sprite.alpha = pulse > 0.2 ? (pulse - 0.2) * 0.55 : 0;
    }
  };

  dispose(): void {
    this.app?.ticker.remove(this.onAmbientTick);
    this.resizeObserver?.disconnect();
    window.removeEventListener('resize', this.onResize);
    window.visualViewport?.removeEventListener('resize', this.onResize);
    this.app?.destroy(true, { children: true });
    this.app = null;
  }
}
