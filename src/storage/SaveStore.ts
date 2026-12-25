import { type IDBPDatabase, openDB } from 'idb';
import { unzipSync, zipSync } from 'fflate';
import type { SaveSlotMeta } from '../shared/types';

export interface SaveSlotRecord {
  meta: SaveSlotMeta;
  bytes: Uint8Array;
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

function crc32(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < data.length; i++) {
    crc ^= data[i];
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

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

  async saveSlot(
    id: string,
    meta: Omit<SaveSlotMeta, 'byteLength'>,
    bytes: Uint8Array
  ): Promise<void> {
    await this.ensurePersistentStorage();
    const db = await this.getDb();
    const record: SaveSlotRecord = {
      meta: { ...meta, id, byteLength: bytes.byteLength },
      bytes,
    };
    await db.put(STORE_NAME, record);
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
    const files = unzipSync(bytes);
    const headerBytes = files['header.json'];
    const payload = files['payload.bin'];
    if (!headerBytes || !payload) {
      throw new Error('Invalid .pfsave archive: missing header.json or payload.bin');
    }
    const header = JSON.parse(new TextDecoder().decode(headerBytes)) as {
      format: string;
      version: number;
      meta: SaveSlotMeta;
      crc32: number;
    };
    if (header.format !== 'pfsave' || header.version !== 1) {
      throw new Error('Unsupported .pfsave version');
    }
    if (crc32(payload) !== header.crc32) {
      throw new Error('Corrupted .pfsave payload (CRC32 mismatch)');
    }
    await this.saveSlot(header.meta.id, header.meta, payload);
    return { meta: header.meta, bytes: payload };
  }
}
