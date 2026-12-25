export class DocsDrawer {
  readonly el = document.createElement('section');
  private closeBtn = document.createElement('button');

  constructor() {
    this.el.className = 'docs-drawer';
    this.el.setAttribute('data-testid', 'docs-drawer');

    const header = document.createElement('div');
    header.className = 'inspect-header';

    const title = document.createElement('div');
    title.className = 'inspect-title';
    title.textContent = 'Pocket Fortress — M0 Guide & Credits';

    this.closeBtn.textContent = '✕ Close';
    this.closeBtn.setAttribute('data-testid', 'docs-close');
    this.closeBtn.addEventListener('click', () => this.hide());

    header.append(title, this.closeBtn);

    const controlsCard = document.createElement('div');
    controlsCard.className = 'docs-card';
    controlsCard.innerHTML = `
      <h3>Touch Controls (iPhone & Desktop)</h3>
      <div>• <strong>1-Finger Drag (Look):</strong> Pan camera across the outpost</div>
      <div>• <strong>2-Finger Pinch / Wheel:</strong> Smooth pixel-crisp zoom (0.5× – 4×)</div>
      <div>• <strong>Tap (&lt;250 ms):</strong> Inspect Cragkin settler or terrain tile</div>
      <div>• <strong>Long-Press (450 ms):</strong> Open tile context menu</div>
      <div>• <strong>Dig Mode + Drag:</strong> Mark rock/ore walls for mining, then tap <strong>✓ Apply</strong></div>
      <div>• <strong>Z-Rail (▲ / ▼ / ⌂Z0):</strong> Step between Z +1 Canopy, Z 0 Surface, and Z -3 Bedrock</div>
    `;

    const loreCard = document.createElement('div');
    loreCard.className = 'docs-card';
    loreCard.innerHTML = `
      <h3>M0 Interactive Diorama</h3>
      <div>Guiding 7 <strong>Cragkin</strong> settlers across 5 elevation slices (Bedrock Z-3 to Canopy Z+1). Simulation runs in a dedicated Web Worker at 10 Hz with zero-copy transferable diffs.</div>
    `;

    const creditsCard = document.createElement('div');
    creditsCard.className = 'docs-card';
    creditsCard.innerHTML = `
      <h3>Credits &amp; CC0 Licenses</h3>
      <div>• <strong>Visuals:</strong> Kenney CC0 1.0 (Roguelike/RPG, Caves &amp; Dungeons, Tiny Town, Tiny Dungeon) quantized to DawnBringer 32</div>
      <div>• <strong>Audio:</strong> Juhani Junkala 512 Retro SFX (CC0 1.0) &amp; Project-Original 16-bit PCM .wav ambient</div>
    `;

    this.el.append(header, controlsCard, loreCard, creditsCard);
  }

  show(): void {
    this.el.classList.add('open');
  }

  hide(): void {
    this.el.classList.remove('open');
  }
}
