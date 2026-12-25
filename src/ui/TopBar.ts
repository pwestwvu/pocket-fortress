import type { SimSpeed, UiSnapshot } from '../shared/types';

export interface TopBarCallbacks {
  onTogglePause: () => void;
  onCycleSpeed: () => void;
  onToggleMute: () => void;
  onOpenDocs: () => void;
}

export class TopBar {
  readonly el = document.createElement('header');
  private pauseBtn = document.createElement('button');
  private speedBtn = document.createElement('button');
  private calendarEl = document.createElement('span');
  private popEl = document.createElement('span');
  private foodEl = document.createElement('span');
  private drinkEl = document.createElement('span');
  private muteBtn = document.createElement('button');
  private docsBtn = document.createElement('button');

  constructor(callbacks: TopBarCallbacks) {
    this.el.className = 'top-bar';

    const left = document.createElement('div');
    left.className = 'top-cluster';

    this.pauseBtn.setAttribute('data-testid', 'pause-btn');
    this.pauseBtn.setAttribute('aria-label', 'Pause or Resume');
    this.pauseBtn.textContent = '⏸';
    this.pauseBtn.addEventListener('click', callbacks.onTogglePause);

    this.speedBtn.setAttribute('data-testid', 'speed-btn');
    this.speedBtn.setAttribute('aria-label', 'Cycle Simulation Speed');
    this.speedBtn.className = 'btn-accent';
    this.speedBtn.textContent = '1×';
    this.speedBtn.addEventListener('click', callbacks.onCycleSpeed);

    this.calendarEl.className = 'stat-pill';
    this.calendarEl.setAttribute('data-testid', 'calendar-label');
    this.calendarEl.textContent = 'Yr 1 · Thawmarch 1 · Spr';

    this.popEl.className = 'stat-pill';
    this.popEl.innerHTML = 'Pop <strong>7</strong>';

    left.append(this.pauseBtn, this.speedBtn, this.calendarEl, this.popEl);

    const right = document.createElement('div');
    right.className = 'top-cluster';

    this.foodEl.className = 'stat-pill';
    this.foodEl.innerHTML = 'F:<strong>42</strong>';

    this.drinkEl.className = 'stat-pill';
    this.drinkEl.innerHTML = 'D:<strong>60</strong>';

    this.muteBtn.setAttribute('data-testid', 'mute-btn');
    this.muteBtn.setAttribute('aria-label', 'Toggle Audio Mute');
    this.muteBtn.textContent = '🔊';
    this.muteBtn.addEventListener('click', callbacks.onToggleMute);

    this.docsBtn.setAttribute('data-testid', 'docs-btn');
    this.docsBtn.setAttribute('aria-label', 'Open Fortress Guide and Credits');
    this.docsBtn.textContent = '☰';
    this.docsBtn.addEventListener('click', callbacks.onOpenDocs);

    right.append(this.foodEl, this.drinkEl, this.muteBtn, this.docsBtn);
    this.el.append(left, right);
  }

  update(snap: UiSnapshot): void {
    this.pauseBtn.textContent = snap.paused ? '▶' : '⏸';
    this.pauseBtn.className = snap.paused ? 'btn-accent' : '';
    const speedLabel: Record<SimSpeed, string> = { 0: '0×', 1: '1×', 2: '2×', 4: '4×' };
    this.speedBtn.textContent = speedLabel[snap.paused ? 0 : snap.speed];
    this.calendarEl.textContent = snap.calendarLabel;
    this.popEl.innerHTML = `Pop <strong>${snap.population}</strong>`;
    this.foodEl.innerHTML = `F:<strong>${snap.foodCount}</strong>`;
    this.foodEl.classList.toggle('warn', snap.foodCount < 10);
    this.drinkEl.innerHTML = `D:<strong>${snap.drinkCount}</strong>`;
    this.drinkEl.classList.toggle('warn', snap.drinkCount < 10);
  }

  setMuted(muted: boolean): void {
    this.muteBtn.textContent = muted ? '🔇' : '🔊';
    this.muteBtn.classList.toggle('btn-muted', muted);
    this.muteBtn.setAttribute('aria-pressed', muted ? 'true' : 'false');
  }
}
