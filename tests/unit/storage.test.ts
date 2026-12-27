import { zipSync } from 'fflate';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SaveSlotMeta } from '../../src/shared/types';
import { encodeSimSave } from '../../src/sim/serialization';
import { WorldGrid } from '../../src/sim/world/WorldGrid';
import {
  IndexedDbStorageAdapter,
  type SaveSlotRecord,
  crc32,
} from '../../src/storage/SaveStore';

class MemoryBackedAdapter extends IndexedDbStorageAdapter {
  readonly store = new Map<string, SaveSlotRecord>();
  throwQuotaOnPut = false;

  constructor() {
    super();
    // Override private getDb via prototype/instance property for Node unit testing
    (this as unknown as { getDb: () => Promise<unknown> }).getDb = async () => ({
      put: async (_storeName: string, record: SaveSlotRecord) => {
        if (this.throwQuotaOnPut) {
          const err = new Error('The quota has been exceeded.');
          err.name = 'QuotaExceededError';
          throw err;
        }
        this.store.set(record.meta.id, record);
      },
      get: async (_storeName: string, id: string) => this.store.get(id),
      getAll: async () => Array.from(this.store.values()),
      delete: async (_storeName: string, id: string) => {
        this.store.delete(id);
      },
    });
  }
}

const SAMPLE_META: Omit<SaveSlotMeta, 'byteLength'> = {
  id: 'slot-1',
  label: 'Craghold Year 1',
  savedAt: 1700000000000,
  tick: 120,
  calendarLabel: 'Yr 1 · Thawmarch 2 · Spr',
  population: 7,
};

describe('SaveStore & .pfsave Codec', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('round-trips saveSlot -> exportPfSave -> importPfSave cleanly', async () => {
    const adapter = new MemoryBackedAdapter();
    const payload = encodeSimSave(
      {
        seed: 42,
        tickCount: 120,
        speed: 1,
        paused: false,
        pauseReason: null,
        surfaceZ: 20,
        minZ: 0,
        maxZ: 39,
        activeZ: 20,
        foodCount: 20,
        drinkCount: 20,
        designatedDigCount: 0,
        alerts: [],
        entities: [],
      },
      new WorldGrid()
    );

    await adapter.saveSlot('slot-1', SAMPLE_META, payload);
    const slots = await adapter.listSlots();
    expect(slots).toHaveLength(1);
    expect(slots[0].byteLength).toBe(payload.byteLength);

    const archive = await adapter.exportPfSave('slot-1');
    expect(archive).not.toBeNull();
    if (!archive) return;

    await adapter.deleteSlot('slot-1');
    expect(await adapter.loadSlot('slot-1')).toBeNull();

    const imported = await adapter.importPfSave(archive);
    expect(imported.meta.id).toBe('slot-1');
    expect(imported.meta.tick).toBe(120);
    expect(Buffer.compare(imported.bytes, payload)).toBe(0);
    const loaded = await adapter.loadSlot('slot-1');
    expect(loaded).not.toBeNull();
    if (loaded) {
      expect(Buffer.compare(loaded.bytes, payload)).toBe(0);
    }
  });

  it('rejects corrupted .pfsave CRC32, bad version, and malformed archives', async () => {
    const adapter = new MemoryBackedAdapter();
    const payload = new Uint8Array([10, 20, 30, 40]);

    // 1. CRC32 mismatch
    const badCrcArchive = zipSync({
      'header.json': new TextEncoder().encode(
        JSON.stringify({
          format: 'pfsave',
          version: 1,
          meta: { ...SAMPLE_META, byteLength: payload.byteLength },
          crc32: crc32(payload) ^ 0x1234,
        })
      ),
      'payload.bin': payload,
    });
    await expect(adapter.importPfSave(badCrcArchive)).rejects.toThrow(/CRC32 mismatch/i);

    // 2. Unsupported version
    const badVersionArchive = zipSync({
      'header.json': new TextEncoder().encode(
        JSON.stringify({
          format: 'pfsave',
          version: 99,
          meta: { ...SAMPLE_META, byteLength: payload.byteLength },
          crc32: crc32(payload),
        })
      ),
      'payload.bin': payload,
    });
    await expect(adapter.importPfSave(badVersionArchive)).rejects.toThrow(
      /Unsupported \.pfsave version/i
    );

    // 3. Missing payload.bin
    const missingPayloadArchive = zipSync({
      'header.json': new TextEncoder().encode('{}'),
    });
    await expect(adapter.importPfSave(missingPayloadArchive)).rejects.toThrow(
      /missing header\.json or payload\.bin/i
    );

    // 4. Not a zip archive
    await expect(adapter.importPfSave(new Uint8Array([0, 1, 2, 3]))).rejects.toThrow(
      /unable to decompress/i
    );
  });

  it('reports storage quota via checkQuota() and surfaces actionable QuotaExceededError', async () => {
    vi.stubGlobal('navigator', {
      storage: {
        persist: async () => true,
        estimate: async () => ({ usage: 900, quota: 1000 }),
      },
    });

    const adapter = new MemoryBackedAdapter();
    const quota = await adapter.checkQuota();
    expect(quota.supported).toBe(true);
    expect(quota.usage).toBe(900);
    expect(quota.quota).toBe(1000);
    expect(quota.available).toBe(100);

    // Pre-flight check rejects payload larger than available quota
    const tooLarge = new Uint8Array(200);
    await expect(adapter.saveSlot('slot-big', SAMPLE_META, tooLarge)).rejects.toThrow(
      /Storage quota exceeded/i
    );

    // Native IndexedDB QuotaExceededError is also caught and translated
    vi.stubGlobal('navigator', {
      storage: {
        persist: async () => true,
        estimate: async () => ({ usage: 0, quota: 10_000_000 }),
      },
    });
    adapter.throwQuotaOnPut = true;
    await expect(
      adapter.saveSlot('slot-2', SAMPLE_META, new Uint8Array([1, 2, 3]))
    ).rejects.toThrow(/Delete an old save slot or export a \.pfsave file/i);
  });
});
