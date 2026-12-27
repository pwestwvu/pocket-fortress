import type { SaveSlotMeta } from '../shared/types';

export interface HomeScreenCallbacks {
  onUnlockAudio: () => void;
  onContinue: (slotId: string) => void;
  onNewFortress: () => void;
  onQuickStart: () => void;
  onLoadSave: () => void;
  onSettings: () => void;
  onGuide: () => void;
  onDocs: () => void;
}

interface Star {
  x: number;
  y: number;
  phase: number;
  speed: number;
  bright: boolean;
}

interface Cloud {
  x: number;
  y: number;
  w: number;
  h: number;
  speed: number;
}

const ART_W = 240;
const ART_H = 135;

export class HomeScreen {
  readonly el = document.createElement('section');
  private artCanvas = document.createElement('canvas');
  private ctx: CanvasRenderingContext2D | null;
  private continueBtn = document.createElement('button');
  private continueMeta = document.createElement('span');
  private newFortressBtn = document.createElement('button');
  private quickStartBtn = document.createElement('button');
  private loadSaveBtn = document.createElement('button');
  private settingsBtn = document.createElement('button');
  private guideBtn = document.createElement('button');
  private docsBtn = document.createElement('button');

  private callbacks: HomeScreenCallbacks;
  private latestSlotId: string | null = null;
  private open = true;
  private rafId: number | null = null;
  private animTime = 0;
  private lastFrameMs = 0;

  private stars: Star[] = [];
  private clouds: Cloud[] = [];

  constructor(callbacks: HomeScreenCallbacks) {
    this.callbacks = callbacks;
    this.el.className = 'home-screen open';
    this.el.setAttribute('data-testid', 'home-screen');
    this.el.setAttribute('role', 'dialog');
    this.el.setAttribute('aria-label', 'Pocket Fortress Title Screen');

    this.artCanvas.className = 'home-art-canvas';
    this.artCanvas.setAttribute('data-testid', 'home-art-canvas');
    this.artCanvas.width = ART_W;
    this.artCanvas.height = ART_H;
    this.ctx = this.artCanvas.getContext('2d');
    if (this.ctx) {
      this.ctx.imageSmoothingEnabled = false;
    }

    this.initSceneObjects();

    const layout = document.createElement('div');
    layout.className = 'home-layout';

    const hero = document.createElement('div');
    hero.className = 'home-hero';

    const crest = document.createElement('div');
    crest.className = 'home-crest';
    crest.innerHTML = `
      <div class="home-badge">CRAGHOLD CHRONICLES</div>
      <h1 class="home-title">POCKET FORTRESS</h1>
      <p class="home-subtitle">Clean-Room Touch Colony Sim</p>
    `;
    hero.appendChild(crest);

    const actions = document.createElement('div');
    actions.className = 'home-actions';

    this.continueBtn.className = 'home-btn home-btn-primary';
    this.continueBtn.setAttribute('data-testid', 'home-continue-btn');
    this.continueBtn.disabled = true;
    const continueLabel = document.createElement('span');
    continueLabel.textContent = '▶ Continue';
    this.continueMeta.className = 'home-btn-meta';
    this.continueMeta.textContent = 'No saved colony';
    this.continueBtn.append(continueLabel, this.continueMeta);
    this.bindButton(this.continueBtn, () => {
      if (this.latestSlotId) {
        this.callbacks.onContinue(this.latestSlotId);
      }
    });

    this.newFortressBtn.className = 'home-btn home-btn-accent';
    this.newFortressBtn.setAttribute('data-testid', 'home-new-fortress-btn');
    this.newFortressBtn.textContent = '⚒ New Fortress';
    this.bindButton(this.newFortressBtn, () => this.callbacks.onNewFortress());

    this.quickStartBtn.className = 'home-btn home-btn-confirm';
    this.quickStartBtn.setAttribute('data-testid', 'home-quick-start-btn');
    this.quickStartBtn.textContent = '⚡ Quick Start (96×96)';
    this.bindButton(this.quickStartBtn, () => this.callbacks.onQuickStart());

    this.loadSaveBtn.className = 'home-btn';
    this.loadSaveBtn.setAttribute('data-testid', 'home-load-save-btn');
    this.loadSaveBtn.textContent = '💾 Load Save';
    this.bindButton(this.loadSaveBtn, () => this.callbacks.onLoadSave());

    const secondaryRow = document.createElement('div');
    secondaryRow.className = 'home-secondary-row';

    this.settingsBtn.className = 'home-btn home-btn-half';
    this.settingsBtn.setAttribute('data-testid', 'home-settings-btn');
    this.settingsBtn.textContent = '⚙ Settings';
    this.bindButton(this.settingsBtn, () => this.callbacks.onSettings());

    this.guideBtn.className = 'home-btn home-btn-half';
    this.guideBtn.setAttribute('data-testid', 'home-guide-btn');
    this.guideBtn.textContent = '🧭 Guide';
    this.bindButton(this.guideBtn, () => this.callbacks.onGuide());

    this.docsBtn.className = 'home-btn home-btn-half';
    this.docsBtn.setAttribute('data-testid', 'home-docs-btn');
    this.docsBtn.textContent = '📖 Docs';
    this.bindButton(this.docsBtn, () => this.callbacks.onDocs());

    secondaryRow.append(this.settingsBtn, this.guideBtn, this.docsBtn);
    actions.append(
      this.continueBtn,
      this.newFortressBtn,
      this.quickStartBtn,
      this.loadSaveBtn,
      secondaryRow
    );

    layout.append(hero, actions);
    this.el.append(this.artCanvas, layout);

    this.drawFrame(0);
    this.startLoop();
  }

  private bindButton(btn: HTMLButtonElement, action: () => void): void {
    btn.addEventListener('pointerup', () => {
      this.callbacks.onUnlockAudio();
    });
    btn.addEventListener('click', () => {
      this.callbacks.onUnlockAudio();
      action();
    });
  }

  private initSceneObjects(): void {
    for (let i = 0; i < 42; i++) {
      const seed = (i * 73 + 19) % 997;
      this.stars.push({
        x: (seed * 17) % ART_W,
        y: 4 + ((seed * 11) % 62),
        phase: (i * 0.63) % (Math.PI * 2),
        speed: 1.5 + (i % 4) * 0.7,
        bright: i % 3 === 0,
      });
    }

    this.clouds = [
      { x: 18, y: 20, w: 34, h: 7, speed: 3.2 },
      { x: 96, y: 12, w: 44, h: 8, speed: 2.1 },
      { x: 175, y: 28, w: 28, h: 6, speed: 3.9 },
    ];
  }

  setSavedSlots(slots: SaveSlotMeta[]): void {
    if (slots.length === 0) {
      this.latestSlotId = null;
      this.continueBtn.disabled = true;
      this.continueMeta.textContent = 'No saved colony';
      return;
    }
    const sorted = [...slots].sort((a, b) => b.savedAt - a.savedAt);
    const latest = sorted[0];
    this.latestSlotId = latest.id;
    this.continueBtn.disabled = false;
    this.continueMeta.textContent = `${latest.label} · ${latest.calendarLabel}`;
  }

  isOpen(): boolean {
    return this.open;
  }

  show(): void {
    this.open = true;
    this.el.classList.add('open');
    this.startLoop();
  }

  hide(): void {
    this.open = false;
    this.el.classList.remove('open');
    this.stopLoop();
  }

  dispose(): void {
    this.stopLoop();
  }

  private startLoop(): void {
    if (this.rafId !== null || typeof requestAnimationFrame === 'undefined') return;
    this.lastFrameMs = performance.now();
    const tick = (now: number) => {
      if (!this.open) {
        this.rafId = null;
        return;
      }
      const dt = Math.min(0.1, Math.max(0, (now - this.lastFrameMs) / 1000));
      this.lastFrameMs = now;
      this.animTime += dt;
      this.drawFrame(this.animTime);
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private stopLoop(): void {
    if (this.rafId !== null && typeof cancelAnimationFrame !== 'undefined') {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  private drawFrame(t: number): void {
    const ctx = this.ctx;
    if (!ctx) return;

    // 1. Deep slate night sky (#222034) + subtle horizon band (#306082)
    ctx.fillStyle = '#222034';
    ctx.fillRect(0, 0, ART_W, ART_H);

    ctx.fillStyle = '#2b324e';
    ctx.fillRect(0, 62, ART_W, 24);
    ctx.fillStyle = '#306082';
    ctx.fillRect(0, 82, ART_W, 20);

    // 2. Twinkling DB32 stars (#ffffff / #cbdbfc)
    for (const s of this.stars) {
      const pulse = Math.sin(t * s.speed + s.phase);
      if (pulse < -0.55) continue;
      ctx.fillStyle = pulse > 0.35 && s.bright ? '#ffffff' : '#cbdbfc';
      ctx.fillRect(s.x, s.y, 1, 1);
    }

    // 3. Crescent moon (#cbdbfc)
    ctx.fillStyle = '#cbdbfc';
    ctx.fillRect(194, 14, 10, 10);
    ctx.fillStyle = '#222034';
    ctx.fillRect(197, 13, 9, 9);

    // 4. Drifting pixel clouds (#306082 / #595652)
    for (const c of this.clouds) {
      const cx = Math.floor((c.x + t * c.speed) % (ART_W + c.w)) - c.w;
      ctx.fillStyle = '#306082';
      ctx.fillRect(cx + 3, c.y, c.w - 6, c.h);
      ctx.fillRect(cx, c.y + 2, c.w, c.h - 3);
      ctx.fillStyle = '#595652';
      ctx.fillRect(cx + 2, c.y + c.h - 2, c.w - 4, 2);
    }

    // 5. Distant Craghold mountain ridge (#323c39)
    this.drawMountainPeak(ctx, 28, 104, 72, 62, '#323c39', '#cbdbfc', 12);
    this.drawMountainPeak(ctx, 110, 106, 86, 70, '#323c39', '#cbdbfc', 14);
    this.drawMountainPeak(ctx, 188, 104, 68, 56, '#323c39', '#cbdbfc', 10);

    // 6. Foreground Craghold peaks (#595652)
    this.drawMountainPeak(ctx, 0, 116, 62, 52, '#595652', '#cbdbfc', 9);
    this.drawMountainPeak(ctx, 64, 116, 112, 74, '#595652', '#cbdbfc', 16);
    this.drawMountainPeak(ctx, 168, 116, 74, 58, '#595652', '#cbdbfc', 11);

    // 7. Fortress Battlements & Keep Gate carved into central mountain (#696a6a)
    const wallY = 88;
    ctx.fillStyle = '#696a6a';
    ctx.fillRect(72, wallY, 96, 28);

    // Crenelations
    for (let bx = 72; bx < 168; bx += 8) {
      ctx.fillStyle = '#847e87';
      ctx.fillRect(bx, wallY - 4, 5, 4);
      ctx.fillStyle = '#696a6a';
      ctx.fillRect(bx, wallY - 3, 4, 3);
    }

    // Gate arch
    ctx.fillStyle = '#222034';
    ctx.fillRect(111, 98, 18, 18);
    ctx.fillStyle = '#45283c';
    ctx.fillRect(113, 100, 14, 16);

    // Warm flickering torchlight (#fbf236 / #df7126)
    const flicker = Math.sin(t * 14) > 0 ? 1 : 0;
    const flicker2 = Math.cos(t * 11) > 0 ? 1 : 0;
    this.drawTorch(ctx, 103, 99, flicker);
    this.drawTorch(ctx, 134, 99, flicker2);
    this.drawTorch(ctx, 81, 91, flicker2);
    this.drawTorch(ctx, 156, 91, flicker);

    // Warm hearth glow inside gate
    ctx.fillStyle = flicker ? '#df7126' : '#ac3232';
    ctx.fillRect(116, 109, 8, 7);
    ctx.fillStyle = '#fbf236';
    ctx.fillRect(118, 111, 4, 5);

    // 8. Ledge & Minecart Rail (#323c39 / #847e87)
    ctx.fillStyle = '#323c39';
    ctx.fillRect(0, 116, ART_W, 19);
    ctx.fillStyle = '#847e87';
    ctx.fillRect(0, 115, ART_W, 1);

    // 9. Animated Cragkin miner silhouettes walking along the ledge + minecart
    const cartX = Math.floor(((t * 18) % (ART_W + 40)) - 20);
    // Minecart (#696a6a body + #d9a066 ore)
    ctx.fillStyle = '#d9a066';
    ctx.fillRect(cartX + 2, 108, 8, 3);
    ctx.fillStyle = '#696a6a';
    ctx.fillRect(cartX + 1, 110, 10, 4);
    ctx.fillStyle = '#222034';
    ctx.fillRect(cartX + 2, 114, 2, 1);
    ctx.fillRect(cartX + 8, 114, 2, 1);

    // Cragkin pusher behind cart
    const step = Math.floor(t * 6) % 2;
    this.drawCragkin(ctx, cartX - 7, 108, step, true);
    // Second Cragkin patrol on upper battlement
    const patrolX = 76 + Math.floor((Math.sin(t * 0.45) * 0.5 + 0.5) * 80);
    this.drawCragkin(ctx, patrolX, 81, step, false);
  }

  private drawMountainPeak(
    ctx: CanvasRenderingContext2D,
    leftX: number,
    baseY: number,
    width: number,
    height: number,
    rockColor: string,
    snowColor: string,
    snowHeight: number
  ): void {
    const midX = leftX + Math.floor(width / 2);
    for (let row = 0; row < height; row++) {
      const span = Math.max(1, Math.floor((row / height) * width));
      const rx = midX - Math.floor(span / 2);
      const ry = baseY - height + row;
      ctx.fillStyle = row < snowHeight ? snowColor : rockColor;
      ctx.fillRect(rx, ry, span, 1);
    }
  }

  private drawTorch(ctx: CanvasRenderingContext2D, x: number, y: number, flicker: number): void {
    ctx.fillStyle = '#595652';
    ctx.fillRect(x, y + 3, 2, 4);
    ctx.fillStyle = '#df7126';
    ctx.fillRect(x - 1, y - flicker, 4, 4);
    ctx.fillStyle = '#fbf236';
    ctx.fillRect(x, y + 1 - flicker, 2, 2);
  }

  private drawCragkin(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    step: number,
    lantern: boolean
  ): void {
    // Silhouette body + helmet
    ctx.fillStyle = '#222034';
    ctx.fillRect(x + 1, y, 3, 2);
    ctx.fillRect(x, y + 2, 5, 3);
    // Legs
    ctx.fillRect(x + (step ? 0 : 1), y + 5, 1, 2);
    ctx.fillRect(x + (step ? 3 : 2), y + 5, 1, 2);
    // Headlamp / lantern
    if (lantern) {
      ctx.fillStyle = '#fbf236';
      ctx.fillRect(x + 4, y + 1, 1, 1);
    }
  }
}
