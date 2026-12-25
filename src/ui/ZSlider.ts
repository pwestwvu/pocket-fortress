export interface ZSliderCallbacks {
  onChangeZ: (z: number) => void;
  onSnapSurface: () => void;
}

export class ZSlider {
  readonly el = document.createElement('aside');
  private upBtn = document.createElement('button');
  private labelEl = document.createElement('div');
  private rangeInput = document.createElement('input');
  private downBtn = document.createElement('button');
  private surfaceBtn = document.createElement('button');

  private activeZ = 3;
  private minZ = 0;
  private maxZ = 4;

  constructor(callbacks: ZSliderCallbacks) {
    this.el.className = 'z-rail';
    this.el.setAttribute('aria-label', 'Elevation Z-Level Controls');

    this.upBtn.className = 'z-btn';
    this.upBtn.textContent = '▲';
    this.upBtn.setAttribute('data-testid', 'z-up');
    this.upBtn.setAttribute('aria-label', 'Up One Z-Level');
    this.upBtn.addEventListener('click', () => {
      if (this.activeZ < this.maxZ) {
        callbacks.onChangeZ(this.activeZ + 1);
      }
    });

    this.labelEl.className = 'z-label';
    this.labelEl.setAttribute('data-testid', 'z-label');
    this.labelEl.textContent = 'Z 0';

    const wrap = document.createElement('div');
    wrap.className = 'z-slider-wrap';
    this.rangeInput.type = 'range';
    this.rangeInput.className = 'z-slider-input';
    this.rangeInput.min = String(this.minZ);
    this.rangeInput.max = String(this.maxZ);
    this.rangeInput.value = String(this.activeZ);
    this.rangeInput.setAttribute('aria-label', 'Z-Level Slider');
    this.rangeInput.addEventListener('input', () => {
      callbacks.onChangeZ(Number(this.rangeInput.value));
    });
    wrap.appendChild(this.rangeInput);

    this.downBtn.className = 'z-btn';
    this.downBtn.textContent = '▼';
    this.downBtn.setAttribute('data-testid', 'z-down');
    this.downBtn.setAttribute('aria-label', 'Down One Z-Level');
    this.downBtn.addEventListener('click', () => {
      if (this.activeZ > this.minZ) {
        callbacks.onChangeZ(this.activeZ - 1);
      }
    });

    this.surfaceBtn.className = 'z-btn';
    this.surfaceBtn.textContent = '⌂Z0';
    this.surfaceBtn.setAttribute('data-testid', 'z-surface');
    this.surfaceBtn.setAttribute('aria-label', 'Snap to Surface Z0');
    this.surfaceBtn.addEventListener('click', callbacks.onSnapSurface);

    this.el.append(this.upBtn, this.labelEl, wrap, this.downBtn, this.surfaceBtn);
  }

  update(activeZ: number, surfaceZ: number, minZ: number, maxZ: number): void {
    this.activeZ = activeZ;
    this.minZ = minZ;
    this.maxZ = maxZ;
    this.rangeInput.min = String(minZ);
    this.rangeInput.max = String(maxZ);
    this.rangeInput.value = String(activeZ);

    const displayZ = activeZ - surfaceZ;
    this.labelEl.textContent = displayZ > 0 ? `Z +${displayZ}` : `Z ${displayZ}`;
  }
}
