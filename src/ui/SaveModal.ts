import type { SaveSlotMeta } from '../shared/types';

export interface SaveModalCallbacks {
  onRequestSave: (slotId: string) => void;
  onRequestLoad: (slotId: string) => void;
  onRequestDelete: (slotId: string) => Promise<void>;
  onExportPfSave: (slotId: string) => Promise<void>;
  onImportPfSave: (bytes: Uint8Array) => Promise<void>;
  listSlots: () => Promise<SaveSlotMeta[]>;
  onOpenWorldGen?: () => void;
}

const SLOT_DEFS: Array<{ id: string; title: string }> = [
  { id: 'autosave', title: 'Autosave' },
  { id: 'slot-1', title: 'Manual Slot 1' },
  { id: 'slot-2', title: 'Manual Slot 2' },
  { id: 'slot-3', title: 'Manual Slot 3' },
];

export class SaveModal {
  readonly el = document.createElement('section');
  private listEl = document.createElement('div');
  private statusEl = document.createElement('div');
  private fileInput = document.createElement('input');
  private callbacks: SaveModalCallbacks;

  constructor(callbacks: SaveModalCallbacks) {
    this.callbacks = callbacks;
    this.el.className = 'docs-drawer save-modal';
    this.el.setAttribute('data-testid', 'save-modal');

    const header = document.createElement('div');
    header.className = 'inspect-header';

    const title = document.createElement('div');
    title.className = 'inspect-title';
    title.textContent = 'Colony Saves & .pfsave Transfer';

    const closeBtn = document.createElement('button');
    closeBtn.textContent = '✕ Close';
    closeBtn.setAttribute('data-testid', 'save-close');
    closeBtn.addEventListener('click', () => this.hide());

    header.append(title, closeBtn);

    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      Boolean((navigator as { standalone?: boolean }).standalone);

    this.el.append(header);

    if (!isStandalone) {
      const banner = document.createElement('div');
      banner.className = 'docs-card save-banner';
      banner.setAttribute('data-testid', 'safari-isolation-banner');
      banner.innerHTML =
        '<strong>Safari Storage Note:</strong> Add to Home Screen to protect saves. Safari and Home Screen PWA storage are isolated—use <strong>.pfsave</strong> Export/Import to transfer colonies.';
      this.el.append(banner);
    }

    this.listEl.className = 'save-slot-list';

    const importCard = document.createElement('div');
    importCard.className = 'docs-card save-import-row';

    this.fileInput.type = 'file';
    this.fileInput.accept = '.pfsave,application/octet-stream';
    this.fileInput.className = 'sr-only-input';
    this.fileInput.setAttribute('data-testid', 'import-pfsave-input');
    this.fileInput.addEventListener('change', async () => {
      const file = this.fileInput.files?.[0];
      if (!file) return;
      try {
        if (!file.name.toLowerCase().endsWith('.pfsave')) {
          throw new Error('Please choose a valid .pfsave colony archive.');
        }
        if (file.size === 0) {
          throw new Error('Selected .pfsave file is empty.');
        }
        if (file.size > 32 * 1024 * 1024) {
          throw new Error('Selected .pfsave file exceeds 32 MB limit.');
        }
        this.setStatus(`Validating ${file.name}…`);
        const buf = await file.arrayBuffer();
        await this.callbacks.onImportPfSave(new Uint8Array(buf));
        this.setStatus(`Imported ${file.name} successfully.`, 'ok');
        await this.refresh();
      } catch (err) {
        this.setStatus(
          `Import failed: ${err instanceof Error ? err.message : String(err)}`,
          'error'
        );
      } finally {
        this.fileInput.value = '';
      }
    });

    const importBtn = document.createElement('button');
    importBtn.className = 'btn-accent';
    importBtn.textContent = '📥 Import .pfsave';
    importBtn.setAttribute('data-testid', 'import-pfsave-btn');
    importBtn.addEventListener('click', () => this.fileInput.click());

    const newWorldBtn = document.createElement('button');
    newWorldBtn.className = 'btn-confirm';
    newWorldBtn.textContent = '🌍 New World & Embark';
    newWorldBtn.setAttribute('data-testid', 'save-new-world-btn');
    newWorldBtn.addEventListener('click', () => {
      this.hide();
      this.callbacks.onOpenWorldGen?.();
    });

    this.statusEl.className = 'inspect-meta save-status';
    this.statusEl.setAttribute('data-testid', 'save-status');
    this.statusEl.setAttribute('role', 'status');
    this.statusEl.setAttribute('aria-live', 'polite');
    this.statusEl.textContent = 'Saves stored locally in IndexedDB.';

    importCard.append(importBtn, newWorldBtn, this.fileInput, this.statusEl);
    this.el.append(this.listEl, importCard);
  }

  setStatus(msg: string, tone: 'neutral' | 'ok' | 'error' = 'neutral'): void {
    this.statusEl.textContent = msg;
    this.statusEl.classList.toggle('save-status-ok', tone === 'ok');
    this.statusEl.classList.toggle('save-status-error', tone === 'error');
  }

  async show(): Promise<void> {
    this.el.classList.add('open');
    await this.refresh();
  }

  hide(): void {
    this.el.classList.remove('open');
  }

  async refresh(): Promise<void> {
    let metas: SaveSlotMeta[] = [];
    try {
      metas = await this.callbacks.listSlots();
    } catch {
      metas = [];
    }
    const byId = new Map(metas.map((m) => [m.id, m]));
    this.listEl.innerHTML = '';

    for (const def of SLOT_DEFS) {
      const meta = byId.get(def.id);
      const card = document.createElement('div');
      card.className = 'docs-card save-slot-card';
      card.setAttribute('data-testid', `save-card-${def.id}`);

      const info = document.createElement('div');
      info.className = 'save-slot-info';
      const heading = document.createElement('div');
      heading.className = 'save-slot-title';
      heading.textContent = def.title;

      const sub = document.createElement('div');
      sub.className = 'inspect-meta';
      if (meta) {
        const kb = Math.max(1, Math.round(meta.byteLength / 1024));
        const when = new Date(meta.savedAt).toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
        });
        sub.textContent = `${meta.calendarLabel} · Tick ${meta.tick} · Pop ${meta.population} · ${kb} KB (${when})`;
      } else {
        sub.textContent = 'Empty slot';
      }
      info.append(heading, sub);

      const actions = document.createElement('div');
      actions.className = 'save-slot-actions';

      const saveBtn = document.createElement('button');
      saveBtn.className = 'btn-confirm';
      saveBtn.textContent = 'Save';
      saveBtn.setAttribute('data-testid', `save-slot-${def.id}`);
      saveBtn.addEventListener('click', () => {
        this.callbacks.onRequestSave(def.id);
      });

      const loadBtn = document.createElement('button');
      loadBtn.className = 'btn-accent';
      loadBtn.textContent = 'Load';
      loadBtn.disabled = !meta;
      loadBtn.setAttribute('data-testid', `load-slot-${def.id}`);
      loadBtn.addEventListener('click', () => {
        this.callbacks.onRequestLoad(def.id);
      });

      const exportBtn = document.createElement('button');
      exportBtn.textContent = 'Export .pfsave';
      exportBtn.disabled = !meta;
      exportBtn.setAttribute('data-testid', `export-pfsave-${def.id}`);
      exportBtn.addEventListener('click', async () => {
        await this.callbacks.onExportPfSave(def.id);
      });

      const deleteBtn = document.createElement('button');
      deleteBtn.className = 'btn-cancel';
      deleteBtn.textContent = 'Delete';
      deleteBtn.disabled = !meta;
      deleteBtn.setAttribute('data-testid', `delete-slot-${def.id}`);
      deleteBtn.addEventListener('click', async () => {
        await this.callbacks.onRequestDelete(def.id);
        await this.refresh();
      });

      actions.append(saveBtn, loadBtn, exportBtn, deleteBtn);
      card.append(info, actions);
      this.listEl.appendChild(card);
    }
  }
}
