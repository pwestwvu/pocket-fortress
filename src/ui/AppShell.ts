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
import { TopBar } from './TopBar';
import { ZSlider } from './ZSlider';

export class AppShell {
  private root: HTMLElement;
  private canvasHost = document.createElement('div');
  private toastStack = document.createElement('div');
  private swBanner = document.createElement('div');

  private renderer: PixiRenderer;
  private gesture: GestureInput | null = null;
  private worker: Worker;
  private audio = new AudioManager();
  private storage = new IndexedDbStorageAdapter();
  private haptics = new WebHapticsAdapter();

  private topBar: TopBar;
  private toolbar: BottomToolbar;
  private zSlider: ZSlider;
  private confirmBar: ConfirmBar;
  private inspectSheet: InspectSheet;
  private contextMenu: ContextMenu;
  private docsDrawer = new DocsDrawer();

  private mode: ToolMode = 'look';
  private pendingRect: TileRect | null = null;
  private snapshot: UiSnapshot | null = null;
  private activeZ = 3;
  private surfaceZ = 3;
  private lastAlertId: string | null = null;

  constructor(root: HTMLElement) {
    this.root = root;
    this.canvasHost.className = 'canvas-host';
    this.toastStack.className = 'toast-stack';
    this.swBanner.className = 'sw-banner';

    this.renderer = new PixiRenderer(this.canvasHost, (lost) => {
      this.showToast(lost ? 'WebGL context paused — recovering…' : 'Renderer restored');
    });

    this.topBar = new TopBar({
      onTogglePause: () => {
        void this.audio.play('tap');
        const nextSpeed: SimSpeed = this.snapshot?.paused
          ? (this.snapshot.speed || 1)
          : 0;
        this.postCommand({ type: 'SET_SPEED', speed: nextSpeed });
      },
      onCycleSpeed: () => {
        void this.audio.play('tap');
        const cur = this.snapshot?.paused ? 0 : (this.snapshot?.speed ?? 1);
        const next: SimSpeed = cur === 1 ? 2 : cur === 2 ? 4 : 1;
        this.postCommand({ type: 'SET_SPEED', speed: next });
      },
      onToggleMute: () => {
        const muted = this.audio.toggleMute();
        this.topBar.setMuted(muted);
        if (!muted) void this.audio.play('tap');
      },
      onOpenDocs: () => {
        void this.audio.play('tap');
        this.docsDrawer.show();
      },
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
        void this.audio.play(tool === 'dig' ? 'dig' : 'confirm');
        this.haptics.impact('medium');
        this.postCommand({
          type: 'ISSUE_DESIGNATION',
          tool,
          rect: this.pendingRect,
          z: this.activeZ,
        });
        this.clearPendingMarquee();
      },
      onResize: () => {
        void this.audio.play('tap');
        this.confirmBar.hide();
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
      this.toastStack,
      this.swBanner,
      this.zSlider.el,
      this.confirmBar.el,
      this.inspectSheet.el,
      this.toolbar.el,
      this.contextMenu.el,
      this.docsDrawer.el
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
        this.renderer.syncCameraTransform();
      },
      onTapInspect: (tx, ty) => {
        this.contextMenu.hide();
        void this.audio.play('tap');
        this.renderer.setInspectedTile(tx, ty);
        this.postCommand({ type: 'INSPECT_AT', x: tx, y: ty, z: this.activeZ });
      },
      onLongPress: (tx, ty, clientX, clientY) => {
        void this.audio.play('tap');
        this.contextMenu.show(tx, ty, clientX, clientY);
      },
      onMarqueeUpdate: (rect) => {
        this.contextMenu.hide();
        this.pendingRect = rect;
        this.renderer.setMarquee(rect, false);
      },
      onMarqueeCommit: (rect) => {
        this.pendingRect = rect;
        this.renderer.setMarquee(rect, true);
        const count =
          (Math.abs(rect.x1 - rect.x0) + 1) * (Math.abs(rect.y1 - rect.y0) + 1);
        this.confirmBar.show(count);
      },
      onMarqueeCancel: () => {
        this.clearPendingMarquee();
      },
    });

    this.postCommand({ type: 'INIT_WORLD', seed: 1337, scenario: 'm0_diorama' });
    void this.storage.ensurePersistentStorage();
    void this.registerPwaPrompt();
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
          reloadBtn.textContent = 'Reload';
          reloadBtn.addEventListener('click', () => {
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
    this.mode = mode;
    this.toolbar.setMode(mode);
    this.clearPendingMarquee();
    this.contextMenu.hide();
  }

  private clearPendingMarquee(): void {
    this.pendingRect = null;
    this.renderer.setMarquee(null, false);
    this.confirmBar.hide();
  }

  private postCommand(cmd: SimCommand): void {
    this.worker.postMessage(cmd);
  }

  private onWorkerMessage(msg: WorkerOutMessage): void {
    switch (msg.type) {
      case 'READY':
        this.activeZ = msg.defaultZ;
        this.renderer.setActiveZ(msg.defaultZ);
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

      case 'ERROR':
        this.showToast(msg.message);
        break;
    }
  }

  private applySnapshot(snap: UiSnapshot): void {
    this.snapshot = snap;
    this.activeZ = snap.activeZ;
    this.surfaceZ = snap.surfaceZ;
    this.topBar.update(snap);
    this.zSlider.update(snap.activeZ, snap.surfaceZ, snap.minZ, snap.maxZ);

    const isInspectOpen = this.inspectSheet.update(snap.inspected, snap.surfaceZ);
    this.root.classList.toggle('inspect-open', isInspectOpen);

    if (snap.alerts.length > 0 && snap.alerts[0].id !== this.lastAlertId) {
      this.lastAlertId = snap.alerts[0].id;
      this.showToast(snap.alerts[0].text);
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
    this.gesture?.dispose();
    this.worker.terminate();
    this.renderer.dispose();
    this.audio.dispose();
  }
}
