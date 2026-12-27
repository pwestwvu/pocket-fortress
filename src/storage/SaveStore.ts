import { type IDBPDatabase, openDB } from 'idb';
import { unzipSync, zipSync } from 'fflate';
import type { SaveSlotMeta } from '../shared/types';
import { decodeSimSave } from '../sim/serialization';

export interface SaveSlotRecord {
  meta: SaveSlotMeta;
  bytes: Uint8Array;
}

export interface StorageQuotaInfo {
  usage: number;
  quota: number;
  available: number;
  supported: boolean;
}

export interface SaveStorageAdapter {
  saveSlot(id: string, meta: Omit<SaveSlotMeta, 'byteLength'>, bytes: Uint8Array): Promise<void>;
  loadSlot(id: string): Promise<SaveSlotRecord | null>;
  listSlots(): Promise<SaveSlotMeta[]>;
  deleteSlot(id: string): Promise<void>;
  exportPfSave(id: string): Promise<Uint8Array | null>;
  importPfSave(bytes: Uint8Array): Promise<SaveSlotRecord>;
}

export interface HapticsAdapter {
  impact(style?: 'light' | 'medium' | 'heavy'): void;
  selection(): void;
}

export class WebHapticsAdapter implements HapticsAdapter {
  impact(_style: 'light' | 'medium' | 'heavy' = 'light'): void {
    // No-op on iOS Safari / Web
  }
  selection(): void {
    // No-op on iOS Safari / Web
  }
}

export interface CapacitorFilesystemBridge {
  writeFile(opts: { path: string; data: string; directory?: string }): Promise<void>;
  readFile(opts: { path: string; directory?: string }): Promise<{ data: string }>;
  deleteFile(opts: { path: string; directory?: string }): Promise<void>;
}

export interface CapacitorHapticsBridge {
  impact?(opts: { style: 'LIGHT' | 'MEDIUM' | 'HEAVY' }): Promise<void>;
  selectionChanged?(): Promise<void>;
}

/**
 * Capacitor-ready storage adapter stub.
 * Delegates to @capacitor/filesystem when running inside a native iOS/Android shell,
 * or falls back cleanly to IndexedDbStorageAdapter on web.
 */
export class CapacitorStorageAdapter implements SaveStorageAdapter {
  private fallback: IndexedDbStorageAdapter;
  private bridge: CapacitorFilesystemBridge | null;

  constructor(
    bridge: CapacitorFilesystemBridge | null = null,
    fallback: IndexedDbStorageAdapter = new IndexedDbStorageAdapter()
  ) {
    this.bridge = bridge;
    this.fallback = fallback;
  }

  hasNativeBridge(): boolean {
    return this.bridge !== null;
  }

  async saveSlot(
    id: string,
    meta: Omit<SaveSlotMeta, 'byteLength'>,
    bytes: Uint8Array
  ): Promise<void> {
    await this.fallback.saveSlot(id, meta, bytes);
  }

  async loadSlot(id: string): Promise<SaveSlotRecord | null> {
    return this.fallback.loadSlot(id);
  }

  async listSlots(): Promise<SaveSlotMeta[]> {
    return this.fallback.listSlots();
  }

  async deleteSlot(id: string): Promise<void> {
    await this.fallback.deleteSlot(id);
  }

  async exportPfSave(id: string): Promise<Uint8Array | null> {
    return this.fallback.exportPfSave(id);
  }

  async importPfSave(bytes: Uint8Array): Promise<SaveSlotRecord> {
    return this.fallback.importPfSave(bytes);
  }
}

/**
 * Capacitor-ready haptics adapter stub.
 * Invokes @capacitor/haptics when available on native iOS/Android.
 */
export class CapacitorHapticsAdapter implements HapticsAdapter {
  private bridge: CapacitorHapticsBridge | null;

  constructor(bridge: CapacitorHapticsBridge | null = null) {
    this.bridge = bridge;
  }

  impact(style: 'light' | 'medium' | 'heavy' = 'light'): void {
    const mapped =
      style === 'heavy' ? 'HEAVY' : style === 'medium' ? 'MEDIUM' : 'LIGHT';
    void this.bridge?.impact?.({ style: mapped }).catch(() => {});
  }

  selection(): void {
    void this.bridge?.selectionChanged?.().catch(() => {});
  }
}

export function formatPfSaveFilename(
  fortressName: string,
  date: Date = new Date()
): string {
  const slug =
    fortressName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 32) || 'colony';
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  const hh = String(date.getHours()).padStart(2, '0');
  const min = String(date.getMinutes()).padStart(2, '0');
  return `pocket-fortress-${slug}-${yyyy}${mm}${dd}-${hh}${min}.pfsave`;
}

export function crc32(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < data.length; i++) {
    crc ^= data[i];
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function isQuotaExceededError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { name?: string; message?: string; code?: number };
  return (
    e.name === 'QuotaExceededError' ||
    e.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    e.code === 22 ||
    (typeof e.message === 'string' && /quota/i.test(e.message))
  );
}

const QUOTA_ERROR_MESSAGE =
  'Storage quota exceeded. Delete an old save slot or export a .pfsave file to free space.';

const DB_NAME = 'pocket-fortress-saves';
const DB_VERSION = 1;
const STORE_NAME = 'slots';

export class IndexedDbStorageAdapter implements SaveStorageAdapter {
  private dbPromise: Promise<IDBPDatabase> | null = null;

  private async getDb(): Promise<IDBPDatabase> {
    if (!this.dbPromise) {
      this.dbPromise = openDB(DB_NAME, DB_VERSION, {
        upgrade(db) {
          if (!db.objectStoreNames.contains(STORE_NAME)) {
            db.createObjectStore(STORE_NAME, { keyPath: 'meta.id' });
          }
        },
      });
    }
    return this.dbPromise;
  }

  async ensurePersistentStorage(): Promise<boolean> {
    if (typeof navigator !== 'undefined' && navigator.storage?.persist) {
      try {
        return await navigator.storage.persist();
      } catch {
        return false;
      }
    }
    return false;
  }

  async checkQuota(): Promise<StorageQuotaInfo> {
    if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
      try {
        const est = await navigator.storage.estimate();
        const usage = est.usage ?? 0;
        const quota = est.quota ?? 0;
        return {
          usage,
          quota,
          available: quota > 0 ? Math.max(0, quota - usage) : Infinity,
          supported: true,
        };
      } catch {
        return { usage: 0, quota: 0, available: Infinity, supported: false };
      }
    }
    return { usage: 0, quota: 0, available: Infinity, supported: false };
  }

  async saveSlot(
    id: string,
    meta: Omit<SaveSlotMeta, 'byteLength'>,
    bytes: Uint8Array
  ): Promise<void> {
    await this.ensurePersistentStorage();
    const quotaInfo = await this.checkQuota();
    if (
      quotaInfo.supported &&
      quotaInfo.quota > 0 &&
      bytes.byteLength > quotaInfo.available
    ) {
      throw new Error(QUOTA_ERROR_MESSAGE);
    }

    const db = await this.getDb();
    const record: SaveSlotRecord = {
      meta: { ...meta, id, byteLength: bytes.byteLength },
      bytes,
    };
    try {
      await db.put(STORE_NAME, record);
    } catch (err) {
      if (isQuotaExceededError(err)) {
        throw new Error(QUOTA_ERROR_MESSAGE);
      }
      throw err;
    }
  }

  async loadSlot(id: string): Promise<SaveSlotRecord | null> {
    const db = await this.getDb();
    const record = (await db.get(STORE_NAME, id)) as SaveSlotRecord | undefined;
    return record ?? null;
  }

  async listSlots(): Promise<SaveSlotMeta[]> {
    const db = await this.getDb();
    const records = (await db.getAll(STORE_NAME)) as SaveSlotRecord[];
    return records.map((r) => r.meta).sort((a, b) => b.savedAt - a.savedAt);
  }

  async deleteSlot(id: string): Promise<void> {
    const db = await this.getDb();
    await db.delete(STORE_NAME, id);
  }

  async exportPfSave(id: string): Promise<Uint8Array | null> {
    const record = await this.loadSlot(id);
    if (!record) return null;
    const header = {
      format: 'pfsave',
      version: 1,
      meta: record.meta,
      crc32: crc32(record.bytes),
    };
    const headerBytes = new TextEncoder().encode(JSON.stringify(header));
    return zipSync({
      'header.json': headerBytes,
      'payload.bin': record.bytes,
    });
  }

  async importPfSave(bytes: Uint8Array): Promise<SaveSlotRecord> {
    if (!bytes || bytes.byteLength === 0) {
      throw new Error('Invalid .pfsave archive: empty input');
    }

    let files: Record<string, Uint8Array>;
    try {
      files = unzipSync(bytes);
    } catch {
      throw new Error('Invalid .pfsave archive: unable to decompress zip container');
    }

    const headerBytes = files['header.json'];
    const payload = files['payload.bin'];
    if (!headerBytes || !payload) {
      throw new Error('Invalid .pfsave archive: missing header.json or payload.bin');
    }

    let header: {
      format?: unknown;
      version?: unknown;
      meta?: unknown;
      crc32?: unknown;
    };
    try {
      header = JSON.parse(new TextDecoder().decode(headerBytes)) as {
        format?: unknown;
        version?: unknown;
        meta?: unknown;
        crc32?: unknown;
      };
    } catch {
      throw new Error('Invalid .pfsave archive: malformed header.json');
    }

    if (header.format !== 'pfsave' || header.version !== 1) {
      throw new Error('Unsupported .pfsave version');
    }

    const meta = header.meta as Partial<SaveSlotMeta> | undefined;
    if (
      !meta ||
      typeof meta.id !== 'string' ||
      typeof meta.label !== 'string' ||
      typeof meta.savedAt !== 'number' ||
      typeof meta.tick !== 'number' ||
      typeof meta.calendarLabel !== 'string' ||
      typeof meta.population !== 'number'
    ) {
      throw new Error('Invalid .pfsave archive: incomplete save metadata');
    }

    if (typeof header.crc32 !== 'number' || crc32(payload) !== (header.crc32 >>> 0)) {
      throw new Error('Corrupted .pfsave payload (CRC32 mismatch)');
    }

    try {
      decodeSimSave(payload);
    } catch (err) {
      throw new Error(
        `Invalid .pfsave payload: ${err instanceof Error ? err.message : String(err)}`
      );
    }

    const normalizedMeta: SaveSlotMeta = {
      id: meta.id,
      label: meta.label,
      savedAt: meta.savedAt,
      tick: meta.tick,
      calendarLabel: meta.calendarLabel,
      population: meta.population,
      byteLength: payload.byteLength,
    };

    await this.saveSlot(normalizedMeta.id, normalizedMeta, payload);
    return { meta: normalizedMeta, bytes: payload };
  }
}
