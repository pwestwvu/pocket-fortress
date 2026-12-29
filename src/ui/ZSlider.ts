import { MAP_DEPTH } from '../shared/constants';

export interface ZSliderCallbacks {
  onChangeZ: (z: number) => void;
  onSnapSurface: () => void;
}

export interface ZLayerInfo {
  id: 'bedrock' | 'deep-echo' | 'upper-fungal' | 'subterranean' | 'surface' | 'sky';
  label: string;
}

export function describeZLayer(z: number, surfaceZ: number): ZLayerInfo {
  if (z <= 0) return { id: 'bedrock', label: 'Bedrock' };
  if (z === surfaceZ) return { id: 'surface', label: 'Surface' };
  if (z > surfaceZ) return { id: 'sky', label: 'Mountain Sky' };
  if (surfaceZ >= 40) {
    if (z >= 8 && z <= 16) return { id: 'deep-echo', label: 'Deep Echo Cavern' };
    if (z >= 26 && z <= 34) return { id: 'upper-fungal', label: 'Upper Fungal Cavern' };
  }
  return { id: 'subterranean', label: 'Subterranean Strata' };
}

export class ZSlider {
  readonly el = document.createElement('aside');
  private upBtn = document.createElement('button');
  private labelEl = document.createElement('div');
  private rangeInput = document.createElement('input');
  private downBtn = document.createElement('button');
  private surfaceBtn = document.createElement('button');

  private activeZ = 54;
  private minZ = 0;
  private maxZ = MAP_DEPTH - 1;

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
    this.rangeInput.setAttribute('data-testid', 'z-slider-input');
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
    const zText = displayZ > 0 ? `Z +${displayZ}` : `Z ${displayZ}`;
    this.labelEl.textContent = zText;

    const layer = describeZLayer(activeZ, surfaceZ);
    this.rangeInput.setAttribute('data-layer', layer.id);
    this.rangeInput.setAttribute('data-z', String(activeZ));
    this.rangeInput.setAttribute('aria-valuetext', `${layer.label} (${zText})`);
    this.labelEl.title = `${layer.label} (${zText}, slice ${activeZ}/${maxZ})`;
  }
}
