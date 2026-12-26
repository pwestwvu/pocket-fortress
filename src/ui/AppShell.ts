import { AudioManager } from '../audio/AudioManager';
import { GestureInput } from '../render/GestureInput';
import { PixiRenderer } from '../render/PixiRenderer';
import type { SimCommand, WorkerOutMessage } from '../shared/protocol';
import type { SimSpeed, TileRect, ToolMode, UiSnapshot } from '../shared/types';
import { IndexedDbStorageAdapter, WebHapticsAdapter } from '../storage/SaveStore';
import { BottomToolbar } from './BottomToolbar';
import { ConfirmBar } from './ConfirmBar';
import { ContextMenu } from './ContextMenu';
import { DocsDrawer } from './DocsDrawer';
import { InspectSheet } from './InspectSheet';
import { LaborModal } from './LaborModal';
import { MagnifierLoupe } from './MagnifierLoupe';
import { SaveModal } from './SaveModal';
import { StockpileModal } from './StockpileModal';
import { SubToolFlyout } from './SubToolFlyout';
import { TopBar } from './TopBar';
import { WorldGenModal } from './WorldGenModal';
import { ZSlider } from './ZSlider';

export class AppShell {
  private root: HTMLElement;
  private canvasHost = document.createElement('div');
  private toastStack = document.createElement('div');
  private swBanner = document.createElement('div');
  private marqueePill = document.createElement('div');
  private longPressRing = document.createElement('div');
  private longPressCircle: SVGCircleElement;

  private renderer: PixiRenderer;
  private gesture: GestureInput | null = null;
  private worker: Worker;
  private audio = new AudioManager();
  private storage = new IndexedDbStorageAdapter();
  private haptics = new WebHapticsAdapter();

  private topBar: TopBar;
  private toolbar: BottomToolbar;
  private subToolFlyout: SubToolFlyout;
  private zSlider: ZSlider;
  private confirmBar: ConfirmBar;
  private loupe = new MagnifierLoupe();
  private inspectSheet: InspectSheet;
  private contextMenu: ContextMenu;
  private docsDrawer: DocsDrawer;
  private saveModal: SaveModal;
  private worldGenModal: WorldGenModal;
  private laborModal: LaborModal;
  private stockpileModal: StockpileModal;

  private mode: ToolMode = 'look';
  private pendingRect: TileRect | null = null;
  private pendingOpenCustomStockpile = false;
  private snapshot: UiSnapshot | null = null;
  private worldInitPosted = false;
  private desiredPaused = false;
  private desiredSpeed: SimSpeed = 1;
  private localSpeedSeq = 0;
  private activeZ = 3;
  private surfaceZ = 3;
  private lastAlertId: string | null = null;
  private autosaveTimer: number | null = null;
  private pendingSaveResolvers = new Map<string, () => void>();

  constructor(root: HTMLElement) {
    this.root = root;
    this.canvasHost.className = 'canvas-host';
    this.toastStack.className = 'toast-stack';
    this.swBanner.className = 'sw-banner';

    this.marqueePill.className = 'marquee-pill';
    this.marqueePill.setAttribute('data-testid', 'marquee-pill');

    this.longPressRing.className = 'long-press-ring';
    this.longPressRing.setAttribute('data-testid', 'long-press-ring');
    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('viewBox', '0 0 48 48');
    const bgCircle = document.createElementNS(svgNS, 'circle');
    bgCircle.setAttribute('cx', '24');
    bgCircle.setAttribute('cy', '24');
    bgCircle.setAttribute('r', '20');
    bgCircle.setAttribute('class', 'lp-track');
    this.longPressCircle = document.createElementNS(svgNS, 'circle');
    this.longPressCircle.setAttribute('cx', '24');
    this.longPressCircle.setAttribute('cy', '24');
    this.longPressCircle.setAttribute('r', '20');
    this.longPressCircle.setAttribute('class', 'lp-fill');
    svg.append(bgCircle, this.longPressCircle);
    this.longPressRing.appendChild(svg);

    this.renderer = new PixiRenderer(this.canvasHost, (lost) => {
      this.showToast(lost ? 'WebGL context paused — recovering…' : 'Renderer restored');
    });

    this.saveModal = new SaveModal({
      onRequestSave: (slotId) => {
        void this.audio.play('confirm');
        this.postCommand({ type: 'REQUEST_SAVE', slotId });
      },
      onRequestLoad: async (slotId) => {
        const record = await this.storage.loadSlot(slotId);
        if (!record) {
          this.saveModal.setStatus(`Slot ${slotId} is empty.`);
          return;
        }
        void this.audio.play('confirm');
        this.localSpeedSeq = 0;
        const copy = record.bytes.slice();
        this.worker.postMessage(
          { type: 'LOAD_SAVE', buffer: copy.buffer } satisfies SimCommand,
          [copy.buffer]
        );
        this.saveModal.hide();
        this.showToast(`Loaded ${record.meta.label}`);
      },
      onRequestDelete: async (slotId) => {
        await this.storage.deleteSlot(slotId);
        this.saveModal.setStatus(`Deleted ${slotId}.`);
      },
      onExportPfSave: async (slotId) => {
        const bytes = await this.storage.exportPfSave(slotId);
        if (!bytes) {
          this.saveModal.setStatus(`Nothing to export in ${slotId}.`);
          return;
        }
        this.downloadPfSave(slotId, bytes);
        this.saveModal.setStatus(`Exported ${slotId}.pfsave (${bytes.byteLength} B).`);
      },
      onImportPfSave: async (bytes) => {
        const imported = await this.storage.importPfSave(bytes);
        this.localSpeedSeq = 0;
        const copy = imported.bytes.slice();
        this.worker.postMessage(
          { type: 'LOAD_SAVE', buffer: copy.buffer } satisfies SimCommand,
          [copy.buffer]
        );
        this.showToast(`Imported ${imported.meta.label}`);
      },
      listSlots: () => this.storage.listSlots(),
      onOpenWorldGen: () => {
        void this.audio.play('tap');
        this.worldGenModal.show();
      },
    });

    this.docsDrawer = new DocsDrawer({
      onToggleLoupe: (enabled) => {
        this.loupe.setEnabled(enabled);
      },
      onOpenSaves: () => {
        void this.saveModal.show();
      },
      onOpenWorldGen: () => {
        void this.audio.play('tap');
        this.worldGenModal.show();
      },
    });

    this.worldGenModal = new WorldGenModal({
      onGenerateWorld: (seed, size, historyYears) => {
        void this.audio.play('tap');
        this.postCommand({ type: 'GENERATE_WORLD', seed, size, historyYears });
      },
      onSelectEmbark: (wx, wy, cursorSize, settlementName, crew) => {
        void this.audio.play('confirm');
        this.postCommand({
          type: 'SELECT_EMBARK',
          wx,
          wy,
          cursorSize,
          settlementName,
          crew,
        });
      },
    });

    this.topBar = new TopBar({
      onTogglePause: () => {
        void this.audio.play('tap');
        this.desiredPaused = !this.desiredPaused;
        const nextSpeed: SimSpeed = this.desiredPaused ? 0 : (this.desiredSpeed || 1);
        this.localSpeedSeq += 1;
        this.topBar.setSpeedState(this.desiredPaused, this.desiredSpeed);
        if (this.worldInitPosted) {
          this.postCommand({ type: 'SET_SPEED', speed: nextSpeed, seq: this.localSpeedSeq });
        }
      },
      onCycleSpeed: () => {
        void this.audio.play('tap');
        const cur = this.desiredPaused ? 0 : this.desiredSpeed;
        const next: SimSpeed = cur === 1 ? 2 : cur === 2 ? 4 : 1;
        this.desiredPaused = false;
        this.desiredSpeed = next;
        this.localSpeedSeq += 1;
        this.topBar.setSpeedState(false, next);
        if (this.worldInitPosted) {
          this.postCommand({ type: 'SET_SPEED', speed: next, seq: this.localSpeedSeq });
        }
      },
      onToggleMute: () => {
        const muted = this.audio.toggleMute();
        this.topBar.setMuted(muted);
        if (!muted) void this.audio.play('tap');
      },
      onOpenDocs: () => {
        void this.audio.play('tap');
        this.topBar.hideAlertsPopover();
        this.docsDrawer.show();
      },
      onOpenSaves: () => {
        void this.audio.play('tap');
        this.topBar.hideAlertsPopover();
        void this.saveModal.show();
      },
      onJumpToAlert: (x, y, z) => {
        void this.audio.play('zstep');
        this.activeZ = z;
        this.renderer.setActiveZ(z);
        this.postCommand({ type: 'SET_VIEW_Z', z });
        this.renderer.centerOnTile(x, y);
      },
    });

    this.laborModal = new LaborModal({
      onSetAutoLabor: (enabled) => {
        void this.audio.play('tap');
        this.postCommand({ type: 'SET_AUTO_LABOR', enabled });
      },
      onSetLaborLock: (unitId, laborId, lock) => {
        void this.audio.play('tap');
        this.postCommand({ type: 'SET_LABOR_LOCK', unitId, laborId, lock });
      },
      onApplyPreset: (unitId, preset) => {
        void this.audio.play('confirm');
        this.postCommand({ type: 'APPLY_LABOR_PRESET', unitId, preset });
      },
    });

    this.stockpileModal = new StockpileModal({
      onApplyFilter: (payload) => {
        void this.audio.play('tap');
        this.postCommand({
          type: 'SET_STOCKPILE_FILTER',
          zoneId: payload.zoneId,
          preset: payload.preset,
          categoriesMask: payload.categoriesMask,
          minQuality: payload.minQuality,
          maxCasks: payload.maxCasks,
          maxCrates: payload.maxCrates,
          allowAnywhere: payload.allowAnywhere,
          giveWorkshopIds: payload.giveWorkshopIds,
          takeFromIds: payload.takeFromIds,
        });
      },
      onDeleteZone: (zoneId) => {
        void this.audio.play('cancel');
        this.postCommand({ type: 'DELETE_STOCKPILE', zoneId });
        this.showToast('Stockpile zone deleted.');
      },
    });

    this.subToolFlyout = new SubToolFlyout((mode, subTool) => {
      void this.audio.play('tap');
      if (mode === 'orders') {
        if (subTool === 'labors') {
          this.laborModal.show(this.snapshot);
        } else if (subTool === 'workshops') {
          this.showToast('Workshops & Order Queues arrive in Milestone M4.');
        } else if (subTool === 'standing') {
          this.showToast('Standing Orders automation arrives in Milestone M4.');
        }
        return;
      }

      if (mode === 'stockpile' && subTool === 'custom') {
        const targetZone =
          this.snapshot?.selectedStockpile ??
          (this.snapshot?.stockpiles && this.snapshot.stockpiles.length > 0
            ? this.snapshot.stockpiles[this.snapshot.stockpiles.length - 1]
            : null);
        if (targetZone && !this.pendingRect) {
          this.stockpileModal.show(targetZone.id, this.snapshot);
          return;
        }
        if (!this.pendingRect) {
          this.showToast('Drag a Stockpile zone to customize, or tap an existing Stockpile.');
        }
      }

      if (this.pendingRect) {
        this.renderer.setMarquee(this.pendingRect, true, this.activeZ, this.mode, subTool);
      }
    });

    this.toolbar = new BottomToolbar((mode) => {
      void this.audio.play('tap');
      this.setMode(mode);
    });

    this.zSlider = new ZSlider({
      onChangeZ: (z) => {
        void this.audio.play('zstep');
        this.activeZ = z;
        this.renderer.setActiveZ(z);
        this.postCommand({ type: 'SET_VIEW_Z', z });
      },
      onSnapSurface: () => {
        void this.audio.play('zstep');
        this.activeZ = this.surfaceZ;
        this.renderer.setActiveZ(this.surfaceZ);
        this.postCommand({ type: 'SET_VIEW_Z', z: this.surfaceZ });
      },
    });

    this.confirmBar = new ConfirmBar({
      onApply: () => {
        if (!this.pendingRect) return;
        const tool =
          this.mode === 'dig' ||
          this.mode === 'build' ||
          this.mode === 'zone' ||
          this.mode === 'stockpile'
            ? this.mode
            : 'dig';
        const subTool = this.subToolFlyout.getSubTool(tool);
        const priority = tool === 'dig' ? this.subToolFlyout.getDigPriority() : undefined;
        void this.audio.play(tool === 'dig' ? 'dig' : 'confirm');
        this.haptics.impact('medium');

        if (tool === 'stockpile' && subTool === 'custom') {
          this.pendingOpenCustomStockpile = true;
        }

        this.postCommand({
          type: 'ISSUE_DESIGNATION',
          tool,
          rect: this.pendingRect,
          z: this.activeZ,
          subTool,
          priority,
        });

        if (tool === 'stockpile' && subTool === 'delete' && this.snapshot?.stockpiles) {
          const rx0 = Math.min(this.pendingRect.x0, this.pendingRect.x1);
          const rx1 = Math.max(this.pendingRect.x0, this.pendingRect.x1);
          const ry0 = Math.min(this.pendingRect.y0, this.pendingRect.y1);
          const ry1 = Math.max(this.pendingRect.y0, this.pendingRect.y1);
          for (const sp of this.snapshot.stockpiles) {
            if (sp.z !== this.activeZ) continue;
            const sx0 = Math.min(sp.rect.x0, sp.rect.x1);
            const sx1 = Math.max(sp.rect.x0, sp.rect.x1);
            const sy0 = Math.min(sp.rect.y0, sp.rect.y1);
            const sy1 = Math.max(sp.rect.y0, sp.rect.y1);
            if (rx0 <= sx1 && rx1 >= sx0 && ry0 <= sy1 && ry1 >= sy0) {
              this.postCommand({ type: 'DELETE_STOCKPILE', zoneId: sp.id });
            }
          }
        }

        this.clearPendingMarquee();
      },
      onResize: () => {
        void this.audio.play('tap');
        this.confirmBar.hide();
        if (this.pendingRect) {
          const subTool = this.subToolFlyout.getSubTool(this.mode);
          this.renderer.setMarquee(this.pendingRect, false, this.activeZ, this.mode, subTool);
          this.showToast('Drag to resize selection');
        }
      },
      onCancel: () => {
        void this.audio.play('cancel');
        this.clearPendingMarquee();
      },
    });

    this.inspectSheet = new InspectSheet({
      onClose: () => {
        void this.audio.play('tap');
        this.renderer.setInspectedTile(null, null);
        this.postCommand({ type: 'CLEAR_INSPECT' });
      },
      onCenter: (x, y) => {
        void this.audio.play('tap');
        this.renderer.centerOnTile(x, y);
      },
      onOpenLabors: (unitId) => {
        void this.audio.play('tap');
        this.laborModal.show(this.snapshot, unitId);
      },
      onOpenStockpile: (zoneId) => {
        void this.audio.play('tap');
        this.stockpileModal.show(zoneId, this.snapshot);
      },
    });

    this.contextMenu = new ContextMenu({
      onAction: (actionId, tx, ty) => {
        void this.audio.play('tap');
        if (actionId === 'center_here') {
          this.renderer.centerOnTile(tx, ty);
        } else {
          this.postCommand({
            type: 'CONTEXT_ACTION',
            actionId,
            x: tx,
            y: ty,
            z: this.activeZ,
          });
        }
      },
    });

    this.root.append(
      this.canvasHost,
      this.topBar.el,
      this.topBar.alertsPopover,
      this.toastStack,
      this.swBanner,
      this.marqueePill,
      this.longPressRing,
      this.loupe.canvas,
      this.zSlider.el,
      this.confirmBar.el,
      this.inspectSheet.el,
      this.subToolFlyout.el,
      this.toolbar.el,
      this.contextMenu.el,
      this.docsDrawer.el,
      this.saveModal.el,
      this.worldGenModal.el,
      this.laborModal.el,
      this.stockpileModal.el
    );

    this.worker = new Worker(new URL('../sim/worker.ts', import.meta.url), {
      type: 'module',
    });
    this.worker.onmessage = (ev: MessageEvent<WorkerOutMessage>) =>
      this.onWorkerMessage(ev.data);
    this.worker.onerror = (err) => {
      this.showToast(`Worker error: ${err.message}`);
    };
  }

  async mount(): Promise<void> {
    await this.renderer.init();
    this.renderer.centerOnTile(48, 48);

    this.gesture = new GestureInput(this.canvasHost, this.renderer.camera, {
      getMode: () => this.mode,
      onCameraChange: () => {
        this.contextMenu.hide();
        this.topBar.hideAlertsPopover();
        this.renderer.syncCameraTransform();
      },
      onTapInspect: (tx, ty) => {
        this.contextMenu.hide();
        this.topBar.hideAlertsPopover();
        void this.audio.play('tap');
        this.renderer.setInspectedTile(tx, ty);
        this.postCommand({ type: 'INSPECT_AT', x: tx, y: ty, z: this.activeZ });
      },
      onLongPress: (tx, ty, clientX, clientY) => {
        void this.audio.play('tap');
        this.contextMenu.show(tx, ty, clientX, clientY);
      },
      onLongPressProgress: (clientX, clientY, pct) => {
        if (pct <= 0) {
          this.longPressRing.classList.remove('open');
          return;
        }
        const circumference = 2 * Math.PI * 20;
        this.longPressCircle.style.strokeDasharray = String(circumference);
        this.longPressCircle.style.strokeDashoffset = String(circumference * (1 - pct));
        this.longPressRing.style.left = `${Math.round(clientX - 24)}px`;
        this.longPressRing.style.top = `${Math.round(clientY - 24)}px`;
        this.longPressRing.classList.add('open');
      },
      onMarqueeUpdate: (rect, clientX, clientY, tileX, tileY) => {
        this.contextMenu.hide();
        this.pendingRect = rect;
        const subTool = this.subToolFlyout.getSubTool(this.mode);
        this.renderer.setMarquee(rect, false, this.activeZ, this.mode, subTool);
        this.updateMarqueePill(rect);
        this.loupe.show(
          clientX,
          clientY,
          tileX,
          tileY,
          this.activeZ,
          this.renderer.getChunkCache(),
          this.renderer.getLoadedAtlas()
        );
      },
      onMarqueeCommit: (rect) => {
        this.loupe.hide();
        this.pendingRect = rect;
        const subTool = this.subToolFlyout.getSubTool(this.mode);
        this.renderer.setMarquee(rect, true, this.activeZ, this.mode, subTool);
        this.updateMarqueePill(rect);
        const count =
          (Math.abs(rect.x1 - rect.x0) + 1) * (Math.abs(rect.y1 - rect.y0) + 1);
        this.confirmBar.show(count);
      },
      onMarqueeCancel: () => {
        this.clearPendingMarquee();
      },
    });

    this.postCommand({ type: 'INIT_WORLD', seed: 1337, scenario: 'fortress' });
    this.worldInitPosted = true;
    if (this.localSpeedSeq > 0) {
      const pendingSpeed: SimSpeed = this.desiredPaused ? 0 : (this.desiredSpeed || 1);
      this.postCommand({
        type: 'SET_SPEED',
        speed: pendingSpeed,
        seq: this.localSpeedSeq,
      });
    }
    void this.storage.ensurePersistentStorage();
    void this.registerPwaPrompt();

    this.autosaveTimer = window.setInterval(() => {
      if (this.snapshot && !this.snapshot.paused) {
        this.postCommand({ type: 'REQUEST_SAVE', slotId: 'autosave' });
      }
    }, 60_000);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
  }

  private onVisibilityChange = (): void => {
    if (document.visibilityState === 'hidden' && this.snapshot) {
      this.postCommand({ type: 'REQUEST_SAVE', slotId: 'autosave' });
    }
  };

  private updateMarqueePill(rect: TileRect | null): void {
    if (!rect) {
      this.marqueePill.classList.remove('open');
      return;
    }
    const w = Math.abs(rect.x1 - rect.x0) + 1;
    const h = Math.abs(rect.y1 - rect.y0) + 1;
    const n = w * h;
    this.marqueePill.textContent = `${w} × ${h} (${n} tile${n === 1 ? '' : 's'})`;
    this.marqueePill.classList.add('open');
  }

  private flushAutosave(): Promise<void> {
    return new Promise((resolve) => {
      const timeout = window.setTimeout(() => {
        this.pendingSaveResolvers.delete('autosave');
        resolve();
      }, 1500);
      this.pendingSaveResolvers.set('autosave', () => {
        window.clearTimeout(timeout);
        resolve();
      });
      this.postCommand({ type: 'REQUEST_SAVE', slotId: 'autosave' });
    });
  }

  private downloadPfSave(slotId: string, bytes: Uint8Array): void {
    const blob = new Blob([bytes.buffer as ArrayBuffer], { type: 'application/octet-stream' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pocket-fortress-${slotId}.pfsave`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  private async registerPwaPrompt(): Promise<void> {
    try {
      const { registerSW } = await import('virtual:pwa-register');
      const updateSW = registerSW({
        immediate: true,
        onNeedRefresh: () => {
          this.swBanner.innerHTML = '';
          const label = document.createElement('span');
          label.textContent = 'Update ready';
          const reloadBtn = document.createElement('button');
          reloadBtn.className = 'btn-confirm';
          reloadBtn.setAttribute('data-testid', 'sw-reload-btn');
          reloadBtn.textContent = 'Reload';
          reloadBtn.addEventListener('click', async () => {
            reloadBtn.disabled = true;
            reloadBtn.textContent = 'Saving…';
            await this.flushAutosave();
            void updateSW(true);
          });
          this.swBanner.append(label, reloadBtn);
          this.swBanner.classList.add('open');
        },
      });
    } catch {
      // PWA plugin disabled in unit test or unsupported context
    }
  }

  private setMode(mode: ToolMode): void {
    const sameMode = this.mode === mode;
    this.mode = mode;
    this.toolbar.setMode(mode);
    this.subToolFlyout.setMode(mode, sameMode);
    this.root.classList.toggle('flyout-open', this.subToolFlyout.isOpen());
    if (!sameMode) {
      this.clearPendingMarquee();
    }
    this.contextMenu.hide();
  }

  private clearPendingMarquee(): void {
    this.pendingRect = null;
    this.loupe.hide();
    this.updateMarqueePill(null);
    this.renderer.setMarquee(null, false);
    this.confirmBar.hide();
  }

  private postCommand(cmd: SimCommand): void {
    this.worker.postMessage(cmd);
  }

  private onWorkerMessage(msg: WorkerOutMessage): void {
    switch (msg.type) {
      case 'READY':
        this.renderer.resetWorld();
        this.activeZ = msg.defaultZ;
        this.surfaceZ = msg.defaultZ;
        this.renderer.setActiveZ(msg.defaultZ);
        this.renderer.centerOnTile(
          Math.floor(msg.mapWidth / 2),
          Math.floor(msg.mapHeight / 2)
        );
        if (this.worldGenModal.isOpen()) {
          this.worldGenModal.hide();
          this.showToast(`Embarked at ${this.worldGenModal.getSettlementName()}`);
        }
        break;

      case 'WORLD_GENERATED':
        this.worldGenModal.setWorldData(
          msg.width,
          msg.height,
          msg.gridBuffer,
          msg.chronicle
        );
        break;

      case 'EMBARK_REJECTED':
        this.worldGenModal.setEmbarkRejected(msg.message);
        this.showToast(msg.message);
        break;

      case 'FRAME_DELTA':
        if (msg.chunks.length > 0) {
          this.renderer.applyChunks(msg.chunks);
        }
        this.renderer.applyEntities(msg.entities);
        if (msg.snapshot) {
          this.applySnapshot(msg.snapshot);
        }
        break;

      case 'SAVE_EXPORT':
        void this.handleSaveExport(msg.slotId, new Uint8Array(msg.compressedBuffer));
        break;

      case 'ERROR':
        this.showToast(msg.message);
        break;
    }
  }

  private async handleSaveExport(slotId: string, bytes: Uint8Array): Promise<void> {
    const label = slotId === 'autosave' ? 'Autosave' : slotId.replace('slot-', 'Manual Slot ');
    try {
      await this.storage.saveSlot(
        slotId,
        {
          id: slotId,
          label,
          savedAt: Date.now(),
          tick: this.snapshot?.tick ?? 0,
          calendarLabel: this.snapshot?.calendarLabel ?? 'Yr 1 · Thawmarch 1 · Spr',
          population: this.snapshot?.population ?? 7,
        },
        bytes
      );
      if (slotId !== 'autosave') {
        this.saveModal.setStatus(`Saved ${label}.`);
      }
      if (this.saveModal.el.classList.contains('open')) {
        await this.saveModal.refresh();
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this.saveModal.setStatus(`Save error: ${message}`);
      this.showToast(`Save failed: ${message}`);
    } finally {
      const resolver = this.pendingSaveResolvers.get(slotId);
      if (resolver) {
        this.pendingSaveResolvers.delete(slotId);
        resolver();
      }
    }
  }

  private applySnapshot(snap: UiSnapshot): void {
    const snapSeq = snap.speedSeq ?? 0;
    const effectiveSnap: UiSnapshot =
      snapSeq < this.localSpeedSeq
        ? {
            ...snap,
            paused: this.desiredPaused,
            speed: this.desiredPaused ? 0 : this.desiredSpeed,
          }
        : snap;
    if (snapSeq >= this.localSpeedSeq) {
      this.desiredPaused = snap.paused;
      if (!snap.paused && snap.speed !== 0) {
        this.desiredSpeed = snap.speed;
      }
    }

    this.snapshot = effectiveSnap;
    this.activeZ = effectiveSnap.activeZ;
    this.surfaceZ = effectiveSnap.surfaceZ;
    this.topBar.update(effectiveSnap);
    this.zSlider.update(
      effectiveSnap.activeZ,
      effectiveSnap.surfaceZ,
      effectiveSnap.minZ,
      effectiveSnap.maxZ
    );

    const isInspectOpen = this.inspectSheet.update(
      effectiveSnap.inspected,
      effectiveSnap.surfaceZ
    );
    this.root.classList.toggle('inspect-open', isInspectOpen);

    this.laborModal.update(effectiveSnap);
    this.stockpileModal.update(effectiveSnap);

    if (
      this.pendingOpenCustomStockpile &&
      effectiveSnap.stockpiles &&
      effectiveSnap.stockpiles.length > 0
    ) {
      this.pendingOpenCustomStockpile = false;
      const targetId =
        effectiveSnap.selectedStockpile?.id ??
        effectiveSnap.stockpiles[effectiveSnap.stockpiles.length - 1].id;
      this.stockpileModal.show(targetId, effectiveSnap);
    }

    if (effectiveSnap.alerts.length > 0 && effectiveSnap.alerts[0].id !== this.lastAlertId) {
      this.lastAlertId = effectiveSnap.alerts[0].id;
      this.showToast(effectiveSnap.alerts[0].text);
    }
  }

  private showToast(text: string): void {
    const pill = document.createElement('div');
    pill.className = 'toast-pill';
    pill.textContent = text;
    this.toastStack.prepend(pill);
    while (this.toastStack.children.length > 2) {
      this.toastStack.lastElementChild?.remove();
    }
    window.setTimeout(() => {
      pill.remove();
    }, 3600);
  }

  dispose(): void {
    if (this.autosaveTimer !== null) {
      window.clearInterval(this.autosaveTimer);
      this.autosaveTimer = null;
    }
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    this.gesture?.dispose();
    this.worker.terminate();
    this.renderer.dispose();
    this.audio.dispose();
  }
}
