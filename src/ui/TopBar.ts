import type { SimSpeed, UiAlert, UiSnapshot } from '../shared/types';

export interface TopBarCallbacks {
  onTogglePause: () => void;
  onCycleSpeed: () => void;
  onToggleMute: () => void;
  onOpenDocs: () => void;
  onOpenSaves: () => void;
  onJumpToAlert?: (x: number, y: number, z: number) => void;
}

export class TopBar {
  readonly el = document.createElement('header');
  readonly alertsPopover = document.createElement('div');
  private pauseBtn = document.createElement('button');
  private speedBtn = document.createElement('button');
  private calendarEl = document.createElement('span');
  private popEl = document.createElement('span');
  private foodEl = document.createElement('span');
  private drinkEl = document.createElement('span');
  private alertsBtn = document.createElement('button');
  private alertsBadge = document.createElement('span');
  private savesBtn = document.createElement('button');
  private muteBtn = document.createElement('button');
  private docsBtn = document.createElement('button');
  private alerts: UiAlert[] = [];
  private onJumpToAlert?: (x: number, y: number, z: number) => void;

  constructor(callbacks: TopBarCallbacks) {
    this.onJumpToAlert = callbacks.onJumpToAlert;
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

    this.alertsBtn.className = 'alerts-btn';
    this.alertsBtn.setAttribute('data-testid', 'alerts-btn');
    this.alertsBtn.setAttribute('aria-label', 'Colony Alerts Log');
    this.alertsBadge.className = 'alerts-badge';
    this.alertsBadge.setAttribute('data-testid', 'alerts-badge');
    this.alertsBadge.textContent = '0';
    this.alertsBtn.append(document.createTextNode('🔔'), this.alertsBadge);
    this.alertsBtn.addEventListener('click', () => {
      this.alertsPopover.classList.toggle('open');
      this.renderAlertsPopover();
    });

    this.savesBtn.setAttribute('data-testid', 'saves-btn');
    this.savesBtn.setAttribute('aria-label', 'Open Colony Saves');
    this.savesBtn.textContent = '💾';
    this.savesBtn.addEventListener('click', callbacks.onOpenSaves);

    this.muteBtn.setAttribute('data-testid', 'mute-btn');
    this.muteBtn.setAttribute('aria-label', 'Toggle Audio Mute');
    this.muteBtn.textContent = '🔊';
    this.muteBtn.addEventListener('click', callbacks.onToggleMute);

    this.docsBtn.setAttribute('data-testid', 'docs-btn');
    this.docsBtn.setAttribute('aria-label', 'Open Fortress Guide, Settings and Credits');
    this.docsBtn.textContent = '☰';
    this.docsBtn.addEventListener('click', callbacks.onOpenDocs);

    right.append(
      this.foodEl,
      this.drinkEl,
      this.alertsBtn,
      this.savesBtn,
      this.muteBtn,
      this.docsBtn
    );
    this.el.append(left, right);

    this.alertsPopover.className = 'alerts-popover';
    this.alertsPopover.setAttribute('data-testid', 'alerts-popover');
  }

  hideAlertsPopover(): void {
    this.alertsPopover.classList.remove('open');
  }

  private renderAlertsPopover(): void {
    this.alertsPopover.innerHTML = '';
    const header = document.createElement('div');
    header.className = 'inspect-header';
    const title = document.createElement('div');
    title.className = 'inspect-title';
    title.textContent = 'Event Log';
    const close = document.createElement('button');
    close.textContent = '✕';
    close.addEventListener('click', () => this.hideAlertsPopover());
    header.append(title, close);
    this.alertsPopover.appendChild(header);

    if (this.alerts.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'inspect-meta';
      empty.textContent = 'No colony events yet.';
      this.alertsPopover.appendChild(empty);
      return;
    }

    for (const a of this.alerts.slice(0, 12)) {
      const row = document.createElement('button');
      row.className = `alert-row alert-${a.severity}`;
      row.textContent = `[T${a.tick}] ${a.text}`;
      row.addEventListener('click', () => {
        if (a.x !== undefined && a.y !== undefined && a.z !== undefined) {
          this.onJumpToAlert?.(a.x, a.y, a.z);
        }
        this.hideAlertsPopover();
      });
      this.alertsPopover.appendChild(row);
    }
  }

  setSpeedState(paused: boolean, speed: SimSpeed): void {
    const nextPauseText = paused ? '▶' : '⏸';
    if (this.pauseBtn.textContent !== nextPauseText) {
      this.pauseBtn.textContent = nextPauseText;
    }
    const nextPauseClass = paused ? 'btn-accent' : '';
    if (this.pauseBtn.className !== nextPauseClass) {
      this.pauseBtn.className = nextPauseClass;
    }
    const speedLabel: Record<SimSpeed, string> = { 0: '0×', 1: '1×', 2: '2×', 4: '4×' };
    const nextSpeedText = speedLabel[paused ? 0 : speed];
    if (this.speedBtn.textContent !== nextSpeedText) {
      this.speedBtn.textContent = nextSpeedText;
    }
  }

  update(snap: UiSnapshot): void {
    this.setSpeedState(snap.paused, snap.speed);
    this.calendarEl.textContent = snap.calendarLabel;
    this.calendarEl.dataset.tick = String(snap.tick);
    this.popEl.innerHTML = `Pop <strong>${snap.population}</strong>`;
    this.foodEl.innerHTML = `F:<strong>${snap.foodCount}</strong>`;
    this.foodEl.classList.toggle('warn', snap.foodCount < 10);
    this.drinkEl.innerHTML = `D:<strong>${snap.drinkCount}</strong>`;
    this.drinkEl.classList.toggle('warn', snap.drinkCount < 10);

    this.alerts = snap.alerts;
    this.alertsBadge.textContent = String(snap.alerts.length);
    this.alertsBadge.classList.toggle('has-alerts', snap.alerts.length > 0);
    if (this.alertsPopover.classList.contains('open')) {
      this.renderAlertsPopover();
    }
  }

  setMuted(muted: boolean): void {
    this.muteBtn.textContent = muted ? '🔇' : '🔊';
    this.muteBtn.classList.toggle('btn-muted', muted);
    this.muteBtn.setAttribute('aria-pressed', muted ? 'true' : 'false');
  }
}
