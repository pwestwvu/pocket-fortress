export interface DocsDrawerCallbacks {
  onToggleLoupe?: (enabled: boolean) => void;
  onToggleMute?: () => boolean;
  onOpenSaves?: () => void;
  onOpenWorldGen?: () => void;
}

export class DocsDrawer {
  readonly el = document.createElement('section');
  private closeBtn = document.createElement('button');
  private loupeBtn = document.createElement('button');
  private muteBtn = document.createElement('button');
  private loupeEnabled = true;

  constructor(callbacks: DocsDrawerCallbacks = {}) {
    this.el.className = 'docs-drawer';
    this.el.setAttribute('data-testid', 'docs-drawer');

    const header = document.createElement('div');
    header.className = 'inspect-header';

    const title = document.createElement('div');
    title.className = 'inspect-title';
    title.textContent = 'Pocket Fortress — Guide, Settings & Credits';

    this.closeBtn.textContent = '✕ Close';
    this.closeBtn.setAttribute('data-testid', 'docs-close');
    this.closeBtn.addEventListener('click', () => this.hide());

    header.append(title, this.closeBtn);

    const settingsCard = document.createElement('div');
    settingsCard.className = 'docs-card';
    const settingsHeading = document.createElement('h3');
    settingsHeading.textContent = 'Settings & Saves';
    const settingsRow = document.createElement('div');
    settingsRow.className = 'save-slot-actions';

    this.loupeBtn.textContent = '🔍 Magnifier Loupe: On';
    this.loupeBtn.className = 'btn-accent';
    this.loupeBtn.setAttribute('data-testid', 'loupe-toggle');
    this.loupeBtn.setAttribute('aria-pressed', 'true');
    this.loupeBtn.addEventListener('click', () => {
      this.loupeEnabled = !this.loupeEnabled;
      this.loupeBtn.textContent = this.loupeEnabled
        ? '🔍 Magnifier Loupe: On'
        : '🔍 Magnifier Loupe: Off';
      this.loupeBtn.setAttribute('aria-pressed', this.loupeEnabled ? 'true' : 'false');
      callbacks.onToggleLoupe?.(this.loupeEnabled);
    });

    this.muteBtn.textContent = '🔊 Audio: On';
    this.muteBtn.className = 'btn-accent';
    this.muteBtn.setAttribute('data-testid', 'docs-mute-btn');
    this.muteBtn.setAttribute('aria-pressed', 'false');
    this.muteBtn.addEventListener('click', () => {
      const muted = callbacks.onToggleMute?.() ?? false;
      this.setMuted(muted);
    });

    const openSavesBtn = document.createElement('button');
    openSavesBtn.textContent = '💾 Colony Saves & .pfsave';
    openSavesBtn.setAttribute('data-testid', 'docs-open-saves');
    openSavesBtn.addEventListener('click', () => {
      this.hide();
      callbacks.onOpenSaves?.();
    });

    const openWorldGenBtn = document.createElement('button');
    openWorldGenBtn.textContent = '🌍 New World & Embark';
    openWorldGenBtn.className = 'btn-confirm';
    openWorldGenBtn.setAttribute('data-testid', 'open-worldgen-btn');
    openWorldGenBtn.addEventListener('click', () => {
      this.hide();
      callbacks.onOpenWorldGen?.();
    });

    settingsRow.append(this.loupeBtn, this.muteBtn, openSavesBtn, openWorldGenBtn);
    settingsCard.append(settingsHeading, settingsRow);

    const controlsCard = document.createElement('div');
    controlsCard.className = 'docs-card';
    controlsCard.innerHTML = `
      <h3>Touch Controls (iPhone &amp; Desktop)</h3>
      <div>• <strong>1-Finger Drag (Look):</strong> Pan camera with gentle inertia</div>
      <div>• <strong>2-Finger Pinch / Wheel:</strong> Smooth pixel-crisp zoom (0.5× – 4×)</div>
      <div>• <strong>Tap (&lt;250 ms):</strong> Inspect Cragkin settler or terrain tile</div>
      <div>• <strong>Long-Press (450 ms):</strong> Radial ring + tile context menu</div>
      <div>• <strong>Tool Mode + Drag:</strong> Sub-tool flyout, 3× Magnifier Loupe, Confirm Bar</div>
      <div>• <strong>Z-Rail (▲ / ▼ / ⌂Z0):</strong> Step across full 40-slice fortress (Bedrock to Sky)</div>
    `;

    const loreCard = document.createElement('div');
    loreCard.className = 'docs-card';
    loreCard.innerHTML = `
      <h3>M1 Fortress Engine &amp; Offline PWA</h3>
      <div>Guiding 7 <strong>Cragkin</strong> settlers across a 96×96×40 world in a dedicated Web Worker at 10 Hz with zero-copy transferable diffs, IndexedDB autosave, and portable .pfsave export.</div>
    `;

    const creditsCard = document.createElement('div');
    creditsCard.className = 'docs-card';
    creditsCard.innerHTML = `
      <h3>Credits &amp; CC0 Licenses</h3>
      <div>• <strong>Visuals:</strong> Kenney CC0 1.0 (Roguelike/RPG, Caves &amp; Dungeons, Tiny Town, Tiny Dungeon) quantized to DawnBringer 32</div>
      <div>• <strong>Audio:</strong> Juhani Junkala 512 Retro SFX (CC0 1.0) &amp; Project-Original 16-bit PCM .wav ambient</div>
    `;

    this.el.append(header, settingsCard, controlsCard, loreCard, creditsCard);
  }

  setMuted(muted: boolean): void {
    this.muteBtn.textContent = muted ? '🔇 Audio: Muted' : '🔊 Audio: On';
    this.muteBtn.setAttribute('aria-pressed', muted ? 'true' : 'false');
    this.muteBtn.className = muted ? 'btn-muted' : 'btn-accent';
  }

  show(): void {
    this.el.classList.add('open');
  }

  hide(): void {
    this.el.classList.remove('open');
  }
}
