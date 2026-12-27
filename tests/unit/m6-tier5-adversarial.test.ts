import { zipSync } from 'fflate';
import { describe, expect, it, vi } from 'vitest';
import {
  ItemKind,
  MaterialId,
  StockpileCategory,
  THIRST_THRESHOLDS,
  TileShape,
  WORKSHOP_META,
} from '../../src/shared/constants';
import { Mulberry32 } from '../../src/shared/rng';
import type { SaveSlotMeta } from '../../src/shared/types';
import { CombatManager } from '../../src/sim/combat/combatManager';
import { SimEngine } from '../../src/sim/engine';
import { encodeSimSave } from '../../src/sim/serialization';
import { WorldGrid } from '../../src/sim/world/WorldGrid';
import {
  IndexedDbStorageAdapter,
  type SaveSlotRecord,
  crc32,
} from '../../src/storage/SaveStore';

class MemoryBackedAdapter extends IndexedDbStorageAdapter {
  readonly store = new Map<string, SaveSlotRecord>();

  constructor() {
    super();
    (this as unknown as { getDb: () => Promise<unknown> }).getDb = async () => ({
      put: async (_storeName: string, record: SaveSlotRecord) => {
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

describe('M6 Tier 5 Adversarial Regression Tests', () => {
  it('releases workshop claims, aborts active job, and drops carried item on settler death', () => {
    const engine = new SimEngine(9101);
    engine.initWorld(9101, 'fortress');
    const z = engine.getSurfaceZ();

    const entities = (
      engine as unknown as {
        entities: Array<{
          id: number;
          name: string;
          x: number;
          y: number;
          z: number;
          hpPct: number;
          activeJobId?: number;
          carriedItemId?: number;
        }>;
        handleSettlerDeath: (unitId: number, x: number, y: number, z: number) => void;
      }
    ).entities;

    const victim = entities[0];
    const survivor = entities[1];

    engine.handleCommand({
      type: 'SET_LABOR_LOCK',
      unitId: victim.id,
      laborId: WORKSHOP_META.woodwright.laborId,
      lock: 'on',
    });
    engine.handleCommand({
      type: 'SET_LABOR_LOCK',
      unitId: survivor.id,
      laborId: WORKSHOP_META.woodwright.laborId,
      lock: 'on',
    });

    // Prepare a flat 3x3 walkable area near the fortress clearing to place a Woodwright bench
    const wsX = 38;
    const wsY = 40;
    for (let dy = 0; dy < 3; dy++) {
      for (let dx = 0; dx < 3; dx++) {
        const idx = engine.grid.index(wsX + dx, wsY + dy, z);
        engine.grid.shape[idx] = TileShape.FLOOR;
      }
    }

    // Spawn logs before placing Woodwright bench (1 for construction, 1 for blocks order)
    engine.itemStore.spawnItem({
      kind: ItemKind.LOG,
      category: StockpileCategory.WOOD,
      materialId: MaterialId.IRONBARK_OAK,
      label: 'Build Log',
      x: wsX,
      y: wsY,
      z,
    });
    const logItem = engine.itemStore.spawnItem({
      kind: ItemKind.LOG,
      category: StockpileCategory.WOOD,
      materialId: MaterialId.IRONBARK_OAK,
      label: 'Ironbark Log',
      x: wsX,
      y: wsY,
      z,
    });

    engine.handleCommand({
      type: 'PLACE_BUILDING',
      kind: 'woodwright',
      category: 'workshop',
      x: wsX,
      y: wsY,
      z,
    });
    const ws = engine.workshopManager.getWorkshopAt(wsX, wsY, z);
    expect(ws).toBeDefined();
    if (!ws) return;

    const carriedItem = engine.itemStore.spawnItem({
      kind: ItemKind.BOULDER,
      category: StockpileCategory.STONE,
      materialId: MaterialId.SPECKLE_GRANITE,
      label: 'Speckle Granite Boulder',
      x: wsX + 1,
      y: wsY + 1,
      z,
    });

    engine.handleCommand({
      type: 'QUEUE_WORKSHOP_ORDER',
      workshopId: ws.id,
      recipeId: 'woodwright_blocks',
      action: 'add',
    });

    // Simulate victim actively holding workshop claim + assignment + carried item + active job
    ws.assignedWorkerId = victim.id;
    ws.claimedByUnitId = victim.id;
    victim.carriedItemId = carriedItem.id;

    // Enqueue a designation job and bind it to victim
    engine.handleCommand({
      type: 'ISSUE_DESIGNATION',
      tool: 'dig',
      rect: { x0: wsX + 4, y0: wsY, x1: wsX + 4, y1: wsY },
      z,
      priority: 1,
    });
    const job = engine.jobManager.getJobs()[0];
    if (job) {
      job.assignedUnitId = victim.id;
      job.stage = 'working';
      victim.activeJobId = job.id;
    }

    // Trigger settler death
    (
      engine as unknown as {
        handleSettlerDeath: (unitId: number, x: number, y: number, z: number) => void;
      }
    ).handleSettlerDeath(victim.id, victim.x, victim.y, victim.z);

    expect(victim.hpPct).toBe(0);
    expect(ws.assignedWorkerId).toBeUndefined();
    expect(ws.claimedByUnitId).toBeUndefined();
    expect(victim.activeJobId).toBeUndefined();
    expect(victim.carriedItemId).toBeUndefined();
    expect(carriedItem.x).toBe(victim.x);
    expect(carriedItem.y).toBe(victim.y);
    expect(carriedItem.z).toBe(victim.z);
    expect(logItem.id).toBeGreaterThan(0);

    // Surviving settler must now be able to work the workshop without deadlock
    const workable = engine.workshopManager.findWorkableOrderForSettler(
      survivor.id,
      engine.laborManager,
      engine.itemStore
    );
    expect(workable).not.toBeNull();
    expect(workable?.workshop.id).toBe(ws.id);
  });

  it('rejects corrupt payload.bin inside a valid-CRC32 .pfsave without clobbering existing save slot', async () => {
    const validBytes = encodeSimSave(
      {
        seed: 9102,
        tickCount: 10,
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
    const adapter = new MemoryBackedAdapter();
    const existingMeta: Omit<SaveSlotMeta, 'byteLength'> = {
      id: 'autosave',
      label: 'Existing Autosave',
      savedAt: 1700000000000,
      tick: 10,
      calendarLabel: 'Yr 1 · Thawmarch 1 · Spr',
      population: 7,
    };
    await adapter.saveSlot('autosave', existingMeta, validBytes);

    // Build a .pfsave with valid zip + valid header.json + valid CRC32 over garbage payload
    const garbagePayload = new Uint8Array([0xde, 0xad, 0xbe, 0xef]);
    const corruptArchive = zipSync({
      'header.json': new TextEncoder().encode(
        JSON.stringify({
          format: 'pfsave',
          version: 1,
          meta: { ...existingMeta, byteLength: garbagePayload.byteLength },
          crc32: crc32(garbagePayload),
        })
      ),
      'payload.bin': garbagePayload,
    });

    await expect(adapter.importPfSave(corruptArchive)).rejects.toThrow(
      /Invalid \.pfsave payload/i
    );

    // Existing autosave slot must remain intact
    const preserved = await adapter.loadSlot('autosave');
    expect(preserved).not.toBeNull();
    if (preserved) {
      expect(Buffer.compare(preserved.bytes, validBytes)).toBe(0);
    }
  });

  it('treats CombatManager.resolveAttack on a 0-HP defender as a safe no-op', () => {
    const combat = new CombatManager();
    const rng = new Mulberry32(9103);
    const onDeath = vi.fn();

    const result = combat.resolveAttack(
      {
        id: 1,
        name: 'Ashfang Raider',
        x: 10,
        y: 10,
        z: 20,
        hpPct: 100,
        weaponName: 'Iron Scimitar',
        baseDamage: 40,
        damageType: 'slash',
        combatSkill: 8,
      },
      {
        id: 2,
        name: 'Fallen Settler',
        x: 11,
        y: 10,
        z: 20,
        hpPct: 0,
        dodgeSkill: 0,
        hasShield: false,
        hasWeapon: false,
        armorResist: 0,
        isSettler: true,
      },
      50,
      rng,
      undefined,
      onDeath
    );

    expect(result).toEqual({
      defenseResult: 'hit',
      damageDealt: 0,
      defenderDied: false,
    });
    expect(onDeath).not.toHaveBeenCalled();
    expect(combat.getCombatLog()).toHaveLength(0);
  });

  it('releases workshop claims, aborts active job, drops carried item, and lets a survivor complete the order on starvation/dehydration death', () => {
    const engine = new SimEngine(9104);
    engine.initWorld(9104, 'fortress');
    const z = engine.getSurfaceZ();

    const entities = (
      engine as unknown as {
        entities: Array<{
          id: number;
          name: string;
          x: number;
          y: number;
          z: number;
          hpPct: number;
          thirst: number;
          hunger: number;
          energy: number;
          task: string;
          activeJobId?: number;
          carriedItemId?: number;
        }>;
      }
    ).entities;

    const victim = entities[0];
    const survivor = entities[1];

    engine.handleCommand({
      type: 'SET_LABOR_LOCK',
      unitId: victim.id,
      laborId: WORKSHOP_META.woodwright.laborId,
      lock: 'on',
    });
    engine.handleCommand({
      type: 'SET_LABOR_LOCK',
      unitId: survivor.id,
      laborId: WORKSHOP_META.woodwright.laborId,
      lock: 'on',
    });

    const wsX = 38;
    const wsY = 40;
    for (let dy = 0; dy < 3; dy++) {
      for (let dx = 0; dx < 3; dx++) {
        const idx = engine.grid.index(wsX + dx, wsY + dy, z);
        engine.grid.shape[idx] = TileShape.FLOOR;
      }
    }

    // Spawn logs before placing Woodwright bench (1 for construction, 1 for blocks order)
    engine.itemStore.spawnItem({
      kind: ItemKind.LOG,
      category: StockpileCategory.WOOD,
      materialId: MaterialId.IRONBARK_OAK,
      label: 'Build Log',
      x: wsX,
      y: wsY,
      z,
    });
    engine.itemStore.spawnItem({
      kind: ItemKind.LOG,
      category: StockpileCategory.WOOD,
      materialId: MaterialId.IRONBARK_OAK,
      label: 'Ironbark Log',
      x: wsX,
      y: wsY,
      z,
    });

    engine.handleCommand({
      type: 'PLACE_BUILDING',
      kind: 'woodwright',
      category: 'workshop',
      x: wsX,
      y: wsY,
      z,
    });
    const ws = engine.workshopManager.getWorkshopAt(wsX, wsY, z);
    expect(ws).toBeDefined();
    if (!ws) return;

    const carriedItem = engine.itemStore.spawnItem({
      kind: ItemKind.BOULDER,
      category: StockpileCategory.STONE,
      materialId: MaterialId.SPECKLE_GRANITE,
      label: 'Speckle Granite Boulder',
      x: wsX + 1,
      y: wsY + 1,
      z,
    });

    engine.handleCommand({
      type: 'QUEUE_WORKSHOP_ORDER',
      workshopId: ws.id,
      recipeId: 'woodwright_blocks',
      action: 'add',
    });

    // Simulate victim actively holding workshop claim + assignment + carried item + active job
    ws.assignedWorkerId = victim.id;
    ws.claimedByUnitId = victim.id;
    victim.carriedItemId = carriedItem.id;

    engine.handleCommand({
      type: 'ISSUE_DESIGNATION',
      tool: 'dig',
      rect: { x0: wsX + 4, y0: wsY, x1: wsX + 4, y1: wsY },
      z,
      priority: 1,
    });
    const job = engine.jobManager.getJobs()[0];
    if (job) {
      job.assignedUnitId = victim.id;
      job.stage = 'working';
      victim.activeJobId = job.id;
    }

    // Position survivor at the workshop with full needs so they can immediately take over
    survivor.x = wsX + 1;
    survivor.y = wsY + 1;
    survivor.z = z;
    survivor.thirst = 0;
    survivor.hunger = 0;
    survivor.energy = 100;

    // Trigger dehydration death on victim via normal simulation tick (needsRes.died)
    victim.thirst = THIRST_THRESHOLDS.DEATH + 1;
    engine.handleCommand({ type: 'STEP_TICKS', count: 1 });

    expect(victim.hpPct).toBe(0);
    expect(victim.task).toBe('Deceased');
    expect(ws.assignedWorkerId).toBeUndefined();
    expect(ws.claimedByUnitId).toBeUndefined();
    expect(victim.activeJobId).toBeUndefined();
    expect(victim.carriedItemId).toBeUndefined();
    expect(carriedItem.x).toBe(victim.x);
    expect(carriedItem.y).toBe(victim.y);
    expect(carriedItem.z).toBe(victim.z);

    // Step simulation so surviving settler claims the released workshop and completes the order
    engine.handleCommand({ type: 'STEP_TICKS', count: 250 });

    expect(ws.orders).toHaveLength(0);
    const producedBlocks = engine.itemStore
      .getAllItems()
      .filter(
        (item) =>
          item.kind === ItemKind.BOULDER && item.category === StockpileCategory.BARS_BLOCKS
      );
    expect(producedBlocks.length).toBeGreaterThan(0);
  });
});
