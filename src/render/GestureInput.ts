import type { TileRect, ToolMode } from '../shared/types';
import type { CameraController } from './CameraController';

interface PointerState {
  id: number;
  startX: number;
  startY: number;
  lastX: number;
  lastY: number;
  lastClientX: number;
  lastClientY: number;
  downAt: number;
  lastMoveAt: number;
  vx: number;
  vy: number;
}

export interface GestureCallbacks {
  getMode: () => ToolMode;
  onCameraChange: () => void;
  onTapInspect: (tx: number, ty: number) => void;
  onLongPress: (tx: number, ty: number, clientX: number, clientY: number) => void;
  onLongPressProgress?: (clientX: number, clientY: number, pct: number) => void;
  onMarqueeUpdate: (rect: TileRect, clientX: number, clientY: number, tileX: number, tileY: number) => void;
  onMarqueeCommit: (rect: TileRect) => void;
  onMarqueeCancel: () => void;
}

export class GestureInput {
  private pointers = new Map<number, PointerState>();
  private longPressTimer: number | null = null;
  private longPressRaf: number | null = null;
  private inertiaRaf: number | null = null;
  private draggingTool = false;
  private toolStartTile: { tx: number; ty: number } | null = null;
  private currentRect: TileRect | null = null;
  private lastPinchDist = 0;
  private lastPinchMidX = 0;
  private lastPinchMidY = 0;

  private element: HTMLElement;
  private camera: CameraController;
  private callbacks: GestureCallbacks;

  constructor(
    element: HTMLElement,
    camera: CameraController,
    callbacks: GestureCallbacks
  ) {
    this.element = element;
    this.camera = camera;
    this.callbacks = callbacks;
    this.bind();
  }

  private bind(): void {
    this.element.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerCancel);
    this.element.addEventListener('wheel', this.onWheel, { passive: false });

    // Safari edge-swipe & DOM pinch guards
    this.element.addEventListener('gesturestart', this.preventEvent, { passive: false });
    this.element.addEventListener('gesturechange', this.preventEvent, { passive: false });
    this.element.addEventListener('touchstart', this.onTouchStartEdgeGuard, {
      passive: false,
    });
  }

  private preventEvent = (e: Event): void => {
    e.preventDefault();
  };

  private onTouchStartEdgeGuard = (e: TouchEvent): void => {
    if (e.touches.length === 1) {
      const x = e.touches[0].clientX;
      if (x <= 24 || x >= window.innerWidth - 24) {
        e.preventDefault();
      }
    }
  };

  private onWheel = (e: WheelEvent): void => {
    e.preventDefault();
    this.cancelInertia();
    const rect = this.element.getBoundingClientRect();
    const factor = e.deltaY < 0 ? 1.12 : 0.89;
    this.camera.zoomAtScreenPoint(factor, e.clientX - rect.left, e.clientY - rect.top);
    this.callbacks.onCameraChange();
  };

  private cancelInertia(): void {
    if (this.inertiaRaf !== null) {
      window.cancelAnimationFrame(this.inertiaRaf);
      this.inertiaRaf = null;
    }
  }

  private startInertia(vx: number, vy: number): void {
    this.cancelInertia();
    let curVx = Math.max(-2.5, Math.min(2.5, vx));
    let curVy = Math.max(-2.5, Math.min(2.5, vy));
    let lastTs = performance.now();

    const step = (ts: number): void => {
      const dt = Math.min(32, Math.max(1, ts - lastTs));
      lastTs = ts;
      this.camera.panByScreenDelta(curVx * dt, curVy * dt);
      this.callbacks.onCameraChange();

      const decay = Math.pow(0.9, dt / 16);
      curVx *= decay;
      curVy *= decay;

      if (Math.hypot(curVx, curVy) > 0.04) {
        this.inertiaRaf = window.requestAnimationFrame(step);
      } else {
        this.inertiaRaf = null;
      }
    };

    this.inertiaRaf = window.requestAnimationFrame(step);
  }

  private clearLongPress(): void {
    if (this.longPressTimer !== null) {
      window.clearTimeout(this.longPressTimer);
      this.longPressTimer = null;
    }
    if (this.longPressRaf !== null) {
      window.cancelAnimationFrame(this.longPressRaf);
      this.longPressRaf = null;
    }
    this.callbacks.onLongPressProgress?.(0, 0, 0);
  }

  private startLongPressProgress(pointerId: number): void {
    const tick = (): void => {
      const ptr = this.pointers.get(pointerId);
      if (!ptr || this.pointers.size !== 1 || this.draggingTool) {
        this.longPressRaf = null;
        this.callbacks.onLongPressProgress?.(0, 0, 0);
        return;
      }
      const moved = Math.hypot(ptr.lastX - ptr.startX, ptr.lastY - ptr.startY);
      if (moved >= 8) {
        this.longPressRaf = null;
        this.callbacks.onLongPressProgress?.(0, 0, 0);
        return;
      }
      const elapsed = performance.now() - ptr.downAt;
      if (elapsed >= 150 && elapsed < 450) {
        const pct = Math.min(1, (elapsed - 150) / 300);
        this.callbacks.onLongPressProgress?.(ptr.lastClientX, ptr.lastClientY, pct);
      }
      if (elapsed < 450 && this.longPressTimer !== null) {
        this.longPressRaf = window.requestAnimationFrame(tick);
      } else {
        this.longPressRaf = null;
      }
    };
    this.longPressRaf = window.requestAnimationFrame(tick);
  }

  private onPointerDown = (e: PointerEvent): void => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    this.cancelInertia();
    try {
      this.element.setPointerCapture(e.pointerId);
    } catch {
      // Ignore if synthetic event in headless browser
    }

    const rect = this.element.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const now = performance.now();

    this.pointers.set(e.pointerId, {
      id: e.pointerId,
      startX: x,
      startY: y,
      lastX: x,
      lastY: y,
      lastClientX: e.clientX,
      lastClientY: e.clientY,
      downAt: now,
      lastMoveAt: now,
      vx: 0,
      vy: 0,
    });

    if (this.pointers.size === 1) {
      this.draggingTool = false;
      this.toolStartTile = null;
      this.currentRect = null;
      const startTile = this.camera.screenToTile(x, y);
      this.clearLongPress();
      this.longPressTimer = window.setTimeout(() => {
        if (this.pointers.size === 1 && !this.draggingTool) {
          this.callbacks.onLongPressProgress?.(0, 0, 0);
          this.callbacks.onLongPress(startTile.tx, startTile.ty, e.clientX, e.clientY);
          this.longPressTimer = null;
        }
      }, 450);
      this.startLongPressProgress(e.pointerId);
    } else if (this.pointers.size === 2) {
      // 2-finger gesture immediately cancels long press & unconfirmed tool drag
      this.clearLongPress();
      if (this.draggingTool) {
        this.draggingTool = false;
        this.toolStartTile = null;
        this.currentRect = null;
        this.callbacks.onMarqueeCancel();
      }
      const [p1, p2] = Array.from(this.pointers.values());
      this.lastPinchDist = Math.hypot(p2.lastX - p1.lastX, p2.lastY - p1.lastY) || 1;
      this.lastPinchMidX = (p1.lastX + p2.lastX) / 2;
      this.lastPinchMidY = (p1.lastY + p2.lastY) / 2;
    }
  };

  private onPointerMove = (e: PointerEvent): void => {
    const ptr = this.pointers.get(e.pointerId);
    if (!ptr) return;

    const rect = this.element.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const now = performance.now();

    if (this.pointers.size >= 2) {
      ptr.lastX = x;
      ptr.lastY = y;
      ptr.lastClientX = e.clientX;
      ptr.lastClientY = e.clientY;
      const [p1, p2] = Array.from(this.pointers.values());
      const dist = Math.hypot(p2.lastX - p1.lastX, p2.lastY - p1.lastY) || 1;
      const midX = (p1.lastX + p2.lastX) / 2;
      const midY = (p1.lastY + p2.lastY) / 2;

      this.camera.panByScreenDelta(midX - this.lastPinchMidX, midY - this.lastPinchMidY);
      this.camera.zoomAtScreenPoint(dist / this.lastPinchDist, midX, midY);

      this.lastPinchDist = dist;
      this.lastPinchMidX = midX;
      this.lastPinchMidY = midY;
      this.callbacks.onCameraChange();
      return;
    }

    const totalMoved = Math.hypot(x - ptr.startX, y - ptr.startY);
    if (totalMoved >= 8) {
      this.clearLongPress();
      const mode = this.callbacks.getMode();
      const isDragTool =
        mode === 'dig' || mode === 'build' || mode === 'zone' || mode === 'stockpile';

      if (isDragTool) {
        if (!this.draggingTool) {
          this.draggingTool = true;
          this.toolStartTile = this.camera.screenToTile(ptr.startX, ptr.startY);
        }
        const curTile = this.camera.screenToTile(x, y);
        const start = this.toolStartTile!;
        this.currentRect = {
          x0: Math.min(start.tx, curTile.tx),
          y0: Math.min(start.ty, curTile.ty),
          x1: Math.max(start.tx, curTile.tx),
          y1: Math.max(start.ty, curTile.ty),
        };
        this.callbacks.onMarqueeUpdate(
          this.currentRect,
          e.clientX,
          e.clientY,
          curTile.tx,
          curTile.ty
        );
      } else {
        const dx = x - ptr.lastX;
        const dy = y - ptr.lastY;
        const dt = Math.max(1, now - ptr.lastMoveAt);
        ptr.vx = ptr.vx * 0.5 + (dx / dt) * 0.5;
        ptr.vy = ptr.vy * 0.5 + (dy / dt) * 0.5;
        this.camera.panByScreenDelta(dx, dy);
        this.callbacks.onCameraChange();
      }
    }

    ptr.lastX = x;
    ptr.lastY = y;
    ptr.lastClientX = e.clientX;
    ptr.lastClientY = e.clientY;
    ptr.lastMoveAt = now;
  };

  private onPointerUp = (e: PointerEvent): void => {
    const ptr = this.pointers.get(e.pointerId);
    if (!ptr) return;

    this.clearLongPress();
    const rect = this.element.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const moved = Math.hypot(x - ptr.startX, y - ptr.startY);
    const now = performance.now();
    const elapsed = now - ptr.downAt;

    if (this.pointers.size === 1) {
      if (this.draggingTool && this.currentRect) {
        this.callbacks.onMarqueeCommit(this.currentRect);
      } else if (moved < 8 && elapsed < 250) {
        const tile = this.camera.screenToTile(x, y);
        this.callbacks.onTapInspect(tile.tx, tile.ty);
      } else if (moved >= 8 && now - ptr.lastMoveAt < 80 && Math.hypot(ptr.vx, ptr.vy) > 0.08) {
        this.startInertia(ptr.vx, ptr.vy);
      }
    } else if (this.pointers.size === 2) {
      this.camera.snapZoomIfClose();
      this.callbacks.onCameraChange();
    }

    this.draggingTool = false;
    this.toolStartTile = null;
    this.currentRect = null;
    this.pointers.delete(e.pointerId);
  };

  private onPointerCancel = (e: PointerEvent): void => {
    this.clearLongPress();
    this.cancelInertia();
    if (this.draggingTool) {
      this.callbacks.onMarqueeCancel();
    }
    this.draggingTool = false;
    this.toolStartTile = null;
    this.currentRect = null;
    this.pointers.delete(e.pointerId);
  };

  dispose(): void {
    this.clearLongPress();
    this.cancelInertia();
    this.element.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerCancel);
    this.element.removeEventListener('wheel', this.onWheel);
    this.element.removeEventListener('gesturestart', this.preventEvent);
    this.element.removeEventListener('gesturechange', this.preventEvent);
    this.element.removeEventListener('touchstart', this.onTouchStartEdgeGuard);
  }
}
