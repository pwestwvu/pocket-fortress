import {
  LEGACY_MAP_DEPTH,
  LEGACY_Z_SHIFT,
  MAP_DEPTH,
  MaterialId,
  SLICE_TILES,
  TOTAL_TILES,
  TileShape,
} from '../shared/constants';
import type { SimSpeed, SupplyItem, UiAlert } from '../shared/types';
import type { WorldGrid } from './world/WorldGrid';

export const SIM_SAVE_MAGIC = 'PFSTATE1';
export const SIM_SAVE_MAGIC_V2 = 'PFSTATE2';
export const SIM_SAVE_VERSION = 3;
export const MIN_SUPPORTED_SAVE_VERSION = 1;

const HEADER_BYTES = 24;
const MAX_META_BYTES = 64 * 1024 * 1024;
const LEGACY_TOTAL_TILES = SLICE_TILES * LEGACY_MAP_DEPTH;
// 7 typed arrays: 4 * Uint8Array (1B) + 3 * Uint16Array (2B) = 10 bytes per tile
const BYTES_PER_TILE = 10;
const GRID_BYTES = TOTAL_TILES * BYTES_PER_TILE;

export interface LegacyGridBuffers {
  shape: Uint8Array;
  materialId: Uint16Array;
  flags: Uint8Array;
  designation: Uint8Array;
  traffic: Uint8Array;
  regionId: Uint16Array;
  overlay: Uint16Array;
}

export interface SerializedEntity {
  id: number;
  name: string;
  role: string;
  sprite: number;
  x: number;
  y: number;
  z: number;
  xFp: number;
  yFp: number;
  facing: number;
  hpPct: number;
  thirst: number;
  hunger: number;
  rest: number;
  task: string;
  badge: number;
  targetX: number;
  targetY: number;
  targetZ: number;
  workProgress: number;
  pauseTicks: number;
  activeJobId?: number;
  carriedItemId?: number;
  skills?: Record<number, number>;
}

export interface SimSaveMetadata {
  saveSchemaVersion?: number;
  seed: number;
  tickCount: number;
  speed: SimSpeed;
  paused: boolean;
  pauseReason: string | null;
  surfaceZ: number;
  minZ: number;
  maxZ: number;
  activeZ: number;
  foodCount: number;
  drinkCount: number;
  designatedDigCount: number;
  alerts: UiAlert[];
  entities: SerializedEntity[];
  prioritizedTiles?: number[];
  worldName?: string;
  settlementName?: string;
  supplies?: SupplyItem[];
  items?: { nextId: number; items: unknown[] };
  stockpiles?: { nextZoneId: number; zones: unknown[]; miasma: Array<[number, number]> };
  jobs?: { nextJobId: number; jobs: unknown[] };
  labors?: { autoLaborEnabled: boolean; records: unknown[] };
  workshops?: unknown;
  rooms?: unknown;
  farming?: unknown;
  needs?: unknown;
  wildlife?: unknown;
  combat?: unknown;
  military?: unknown;
  trade?: unknown;
  social?: unknown;
  society?: {
    social?: unknown;
    visitors?: unknown;
    politics?: unknown;
  };
  breachedCavernLayers?: number[];
}

export interface DecodedSimSave {
  meta: SimSaveMetadata;
  shape: Uint8Array;
  materialId: Uint16Array;
  flags: Uint8Array;
  designation: Uint8Array;
  traffic: Uint8Array;
  regionId: Uint16Array;
  overlay: Uint16Array;
}

export function migrateSaveMetadata(
  meta: SimSaveMetadata,
  _fromVersion: number
): SimSaveMetadata {
  const validSpeed: SimSpeed =
    meta.speed === 0 || meta.speed === 1 || meta.speed === 2 || meta.speed === 4
      ? meta.speed
      : 1;
  return {
    ...meta,
    saveSchemaVersion: SIM_SAVE_VERSION,
    speed: validSpeed,
    paused: Boolean(meta.paused),
    pauseReason: typeof meta.pauseReason === 'string' ? meta.pauseReason : null,
    foodCount: Number.isFinite(meta.foodCount) ? meta.foodCount : 0,
    drinkCount: Number.isFinite(meta.drinkCount) ? meta.drinkCount : 0,
    designatedDigCount: Number.isFinite(meta.designatedDigCount)
      ? meta.designatedDigCount
      : 0,
    prioritizedTiles: Array.isArray(meta.prioritizedTiles)
      ? meta.prioritizedTiles
      : [],
    worldName: typeof meta.worldName === 'string' ? meta.worldName : 'High Craghold',
    settlementName:
      typeof meta.settlementName === 'string'
        ? meta.settlementName
        : 'Craghold Outpost',
    breachedCavernLayers: Array.isArray(meta.breachedCavernLayers)
      ? meta.breachedCavernLayers
      : [],
  };
}

function crc32Bytes(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < data.length; i++) {
    crc ^= data[i];
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function shiftZCoord(z: number): number {
  return z + LEGACY_Z_SHIFT;
}

function shiftTileIndex(idx: number): number {
  return idx + LEGACY_Z_SHIFT * SLICE_TILES;
}

function migrateLegacyMetadataCoords(meta: SimSaveMetadata): SimSaveMetadata {
  const shiftedEntities = meta.entities.map((e) => ({
    ...e,
    z: shiftZCoord(e.z),
    targetZ: shiftZCoord(e.targetZ),
  }));

  const shiftedPrioritizedTiles = Array.isArray(meta.prioritizedTiles)
    ? meta.prioritizedTiles.map(shiftTileIndex)
    : [];

  let items = meta.items;
  if (items && Array.isArray(items.items)) {
    items = {
      ...items,
      items: items.items.map((it) => {
        if (it && typeof it === 'object' && typeof (it as { z?: number }).z === 'number') {
          return { ...it, z: shiftZCoord((it as { z: number }).z) };
        }
        return it;
      }),
    };
  }

  let stockpiles = meta.stockpiles;
  if (stockpiles) {
    stockpiles = {
      ...stockpiles,
      zones: Array.isArray(stockpiles.zones)
        ? stockpiles.zones.map((zObj) => {
            if (!zObj || typeof zObj !== 'object') return zObj;
            const zone = zObj as { z?: number; tiles?: number[] };
            return {
              ...zone,
              ...(typeof zone.z === 'number' ? { z: shiftZCoord(zone.z) } : {}),
              ...(Array.isArray(zone.tiles)
                ? { tiles: zone.tiles.map(shiftTileIndex) }
                : {}),
            };
          })
        : [],
      miasma: Array.isArray(stockpiles.miasma)
        ? stockpiles.miasma.map(([idx, ttl]) => [shiftTileIndex(idx), ttl] as [number, number])
        : [],
    };
  }

  let jobs = meta.jobs;
  if (jobs && Array.isArray(jobs.jobs)) {
    jobs = {
      ...jobs,
      jobs: jobs.jobs.map((jObj) => {
        if (!jObj || typeof jObj !== 'object') return jObj;
        const job = jObj as {
          z?: number;
          standZ?: number;
          destZ?: number;
          destTileIdx?: number;
        };
        return {
          ...job,
          ...(typeof job.z === 'number' ? { z: shiftZCoord(job.z) } : {}),
          ...(typeof job.standZ === 'number' ? { standZ: shiftZCoord(job.standZ) } : {}),
          ...(typeof job.destZ === 'number' ? { destZ: shiftZCoord(job.destZ) } : {}),
          ...(typeof job.destTileIdx === 'number'
            ? { destTileIdx: shiftTileIndex(job.destTileIdx) }
            : {}),
        };
      }),
    };
  }

  let workshops = meta.workshops;
  if (workshops && typeof workshops === 'object') {
    const wsData = workshops as { workshops?: unknown[] };
    if (Array.isArray(wsData.workshops)) {
      workshops = {
        ...wsData,
        workshops: wsData.workshops.map((wObj) => {
          if (!wObj || typeof wObj !== 'object') return wObj;
          const ws = wObj as { z?: number };
          return typeof ws.z === 'number' ? { ...ws, z: shiftZCoord(ws.z) } : ws;
        }),
      };
    }
  }

  let rooms = meta.rooms;
  if (rooms && typeof rooms === 'object') {
    const rData = rooms as { furniture?: unknown[]; zones?: unknown[] };
    rooms = {
      ...rData,
      ...(Array.isArray(rData.furniture)
        ? {
            furniture: rData.furniture.map((fObj) => {
              if (!fObj || typeof fObj !== 'object') return fObj;
              const f = fObj as { z?: number };
              return typeof f.z === 'number' ? { ...f, z: shiftZCoord(f.z) } : f;
            }),
          }
        : {}),
      ...(Array.isArray(rData.zones)
        ? {
            zones: rData.zones.map((zObj) => {
              if (!zObj || typeof zObj !== 'object') return zObj;
              const zone = zObj as { z?: number; tiles?: number[] };
              return {
                ...zone,
                ...(typeof zone.z === 'number' ? { z: shiftZCoord(zone.z) } : {}),
                ...(Array.isArray(zone.tiles)
                  ? { tiles: zone.tiles.map(shiftTileIndex) }
                  : {}),
              };
            }),
          }
        : {}),
    };
  }

  let farming = meta.farming;
  if (farming && typeof farming === 'object') {
    const fData = farming as { plots?: unknown[] };
    if (Array.isArray(fData.plots)) {
      farming = {
        ...fData,
        plots: fData.plots.map((pObj) => {
          if (!pObj || typeof pObj !== 'object') return pObj;
          const plot = pObj as { z?: number; tiles?: unknown[] };
          return {
            ...plot,
            ...(typeof plot.z === 'number' ? { z: shiftZCoord(plot.z) } : {}),
            ...(Array.isArray(plot.tiles)
              ? {
                  tiles: plot.tiles.map((tObj) => {
                    if (!tObj || typeof tObj !== 'object') return tObj;
                    const t = tObj as { tileIdx?: number };
                    return typeof t.tileIdx === 'number'
                      ? { ...t, tileIdx: shiftTileIndex(t.tileIdx) }
                      : t;
                  }),
                }
              : {}),
          };
        }),
      };
    }
  }

  let wildlife = meta.wildlife;
  if (wildlife && typeof wildlife === 'object') {
    const wData = wildlife as { animals?: unknown[] };
    if (Array.isArray(wData.animals)) {
      wildlife = {
        ...wData,
        animals: wData.animals.map((aObj) => {
          if (!aObj || typeof aObj !== 'object') return aObj;
          const a = aObj as { z?: number };
          return typeof a.z === 'number' ? { ...a, z: shiftZCoord(a.z) } : a;
        }),
      };
    }
  }

  let military = meta.military;
  if (military && typeof military === 'object') {
    const mData = military as {
      squads?: unknown[];
      raiders?: unknown[];
      traps?: unknown[];
    };
    military = {
      ...mData,
      ...(Array.isArray(mData.squads)
        ? {
            squads: mData.squads.map((sObj) => {
              if (!sObj || typeof sObj !== 'object') return sObj;
              const sq = sObj as { orderTarget?: { x: number; y: number; z: number } };
              return sq.orderTarget
                ? {
                    ...sq,
                    orderTarget: {
                      ...sq.orderTarget,
                      z: shiftZCoord(sq.orderTarget.z),
                    },
                  }
                : sq;
            }),
          }
        : {}),
      ...(Array.isArray(mData.raiders)
        ? {
            raiders: mData.raiders.map((rObj) => {
              if (!rObj || typeof rObj !== 'object') return rObj;
              const r = rObj as { z?: number };
              return typeof r.z === 'number' ? { ...r, z: shiftZCoord(r.z) } : r;
            }),
          }
        : {}),
      ...(Array.isArray(mData.traps)
        ? {
            traps: mData.traps.map((tObj) => {
              if (!tObj || typeof tObj !== 'object') return tObj;
              const t = tObj as { z?: number };
              return typeof t.z === 'number' ? { ...t, z: shiftZCoord(t.z) } : t;
            }),
          }
        : {}),
    };
  }

  let trade = meta.trade;
  if (trade && typeof trade === 'object') {
    const tData = trade as {
      tradePost?: { x: number; y: number; z: number } | null;
      traders?: unknown[];
    };
    trade = {
      ...tData,
      ...(tData.tradePost
        ? {
            tradePost: {
              ...tData.tradePost,
              z: shiftZCoord(tData.tradePost.z),
            },
          }
        : {}),
      ...(Array.isArray(tData.traders)
        ? {
            traders: tData.traders.map((trObj) => {
              if (!trObj || typeof trObj !== 'object') return trObj;
              const tr = trObj as { z?: number };
              return typeof tr.z === 'number' ? { ...tr, z: shiftZCoord(tr.z) } : tr;
            }),
          }
        : {}),
    };
  }

  const shiftedAlerts = Array.isArray(meta.alerts)
    ? meta.alerts.map((a) =>
        typeof a.z === 'number' ? { ...a, z: shiftZCoord(a.z) } : { ...a }
      )
    : [];

  let needs = meta.needs;
  if (needs && typeof needs === 'object') {
    const nData = needs as { autoPauseModal?: { z?: number } | null };
    if (
      nData.autoPauseModal &&
      typeof nData.autoPauseModal === 'object' &&
      typeof nData.autoPauseModal.z === 'number'
    ) {
      needs = {
        ...nData,
        autoPauseModal: {
          ...nData.autoPauseModal,
          z: shiftZCoord(nData.autoPauseModal.z),
        },
      };
    }
  }

  return {
    ...meta,
    saveSchemaVersion: SIM_SAVE_VERSION,
    surfaceZ: shiftZCoord(meta.surfaceZ),
    minZ: 0,
    maxZ: MAP_DEPTH - 1,
    activeZ: shiftZCoord(meta.activeZ),
    alerts: shiftedAlerts,
    entities: shiftedEntities,
    prioritizedTiles: shiftedPrioritizedTiles,
    items,
    stockpiles,
    jobs,
    workshops,
    rooms,
    farming,
    needs,
    wildlife,
    military,
    trade,
  };
}

export function migrateLegacySaveGrid(
  meta: SimSaveMetadata,
  legacyBuffers: LegacyGridBuffers
): DecodedSimSave {
  const shiftOffset = LEGACY_Z_SHIFT * SLICE_TILES;
  const shape = new Uint8Array(TOTAL_TILES);
  const materialId = new Uint16Array(TOTAL_TILES);
  const flags = new Uint8Array(TOTAL_TILES);
  const designation = new Uint8Array(TOTAL_TILES);
  const traffic = new Uint8Array(TOTAL_TILES);
  const regionId = new Uint16Array(TOTAL_TILES);
  const overlay = new Uint16Array(TOTAL_TILES);

  // Pad z = 0 with BEDROCK and z = 1..31 with solid stone (no retroactive caverns)
  shape.fill(TileShape.WALL, 0, shiftOffset);
  materialId.fill(MaterialId.BEDROCK, 0, SLICE_TILES);
  for (let z = 1; z < LEGACY_Z_SHIFT; z++) {
    const start = z * SLICE_TILES;
    const end = start + SLICE_TILES;
    materialId.fill(
      z < 16 ? MaterialId.SPECKLE_GRANITE : MaterialId.SILT_SHALE,
      start,
      end
    );
  }

  // Copy 40-z layers into z = 32..71
  shape.set(legacyBuffers.shape, shiftOffset);
  materialId.set(legacyBuffers.materialId, shiftOffset);
  flags.set(legacyBuffers.flags, shiftOffset);
  designation.set(legacyBuffers.designation, shiftOffset);
  traffic.set(legacyBuffers.traffic, shiftOffset);
  regionId.set(legacyBuffers.regionId, shiftOffset);
  overlay.set(legacyBuffers.overlay, shiftOffset);

  return {
    meta: migrateLegacyMetadataCoords(meta),
    shape,
    materialId,
    flags,
    designation,
    traffic,
    regionId,
    overlay,
  };
}

export function encodeSimSave(meta: SimSaveMetadata, grid: WorldGrid): Uint8Array {
  const stampedMeta: SimSaveMetadata = {
    ...meta,
    saveSchemaVersion: SIM_SAVE_VERSION,
  };
  const metaJson = JSON.stringify(stampedMeta);
  const metaBytes = new TextEncoder().encode(metaJson);
  const paddedMetaLen = (metaBytes.byteLength + 3) & ~3;

  const totalBytes = HEADER_BYTES + paddedMetaLen + GRID_BYTES;
  const out = new Uint8Array(totalBytes);
  const view = new DataView(out.buffer);

  // Magic 'PFSTATE2' (72-z format)
  for (let i = 0; i < SIM_SAVE_MAGIC_V2.length; i++) {
    out[i] = SIM_SAVE_MAGIC_V2.charCodeAt(i);
  }
  view.setUint32(8, SIM_SAVE_VERSION, true);
  view.setUint32(12, metaBytes.byteLength, true);
  view.setUint32(16, TOTAL_TILES, true);

  let offset = HEADER_BYTES;
  out.set(metaBytes, offset);
  offset += paddedMetaLen;

  // Copy all 7 WorldGrid typed arrays
  const layers: ArrayBufferView[] = [
    grid.shape,
    grid.materialId,
    grid.flags,
    grid.designation,
    grid.traffic,
    grid.regionId,
    grid.overlay,
  ];
  for (const layer of layers) {
    const src = new Uint8Array(layer.buffer, layer.byteOffset, layer.byteLength);
    out.set(src, offset);
    offset += src.byteLength;
  }

  // CRC32 over payload (metadata + grid)
  const payloadCrc = crc32Bytes(out.subarray(HEADER_BYTES));
  view.setUint32(20, payloadCrc, true);

  return out;
}

export function decodeSimSave(input: ArrayBuffer | Uint8Array): DecodedSimSave {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  if (bytes.byteLength < HEADER_BYTES) {
    throw new Error(`Invalid save state: buffer too small (${bytes.byteLength} bytes)`);
  }

  let magic = '';
  for (let i = 0; i < SIM_SAVE_MAGIC.length; i++) {
    magic += String.fromCharCode(bytes[i]);
  }
  if (magic !== SIM_SAVE_MAGIC && magic !== SIM_SAVE_MAGIC_V2) {
    throw new Error(`Invalid save state: bad magic header "${magic}"`);
  }

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const version = view.getUint32(8, true);
  if (version < MIN_SUPPORTED_SAVE_VERSION || version > SIM_SAVE_VERSION) {
    throw new Error(`Unsupported save state version: ${version}`);
  }

  const metaLen = view.getUint32(12, true);
  const tileCount = view.getUint32(16, true);
  const isLegacy40Z = magic === SIM_SAVE_MAGIC && tileCount === LEGACY_TOTAL_TILES;
  if (tileCount !== TOTAL_TILES && !isLegacy40Z) {
    throw new Error(
      `Invalid save state: expected ${TOTAL_TILES} tiles, got ${tileCount}`
    );
  }
  if (metaLen === 0 || metaLen > MAX_META_BYTES) {
    throw new Error(`Invalid save state: metadata length out of bounds (${metaLen})`);
  }

  const paddedMetaLen = (metaLen + 3) & ~3;
  const expectedGridBytes = tileCount * BYTES_PER_TILE;
  const expectedTotal = HEADER_BYTES + paddedMetaLen + expectedGridBytes;
  if (bytes.byteLength !== expectedTotal) {
    throw new Error(
      `Invalid save state: expected ${expectedTotal} bytes, got ${bytes.byteLength}`
    );
  }

  const expectedCrc = view.getUint32(20, true);
  const actualCrc = crc32Bytes(bytes.subarray(HEADER_BYTES));
  if (actualCrc !== expectedCrc) {
    throw new Error('Corrupt save state: CRC32 checksum mismatch');
  }

  let parsed: unknown;
  try {
    const metaJson = new TextDecoder().decode(
      bytes.subarray(HEADER_BYTES, HEADER_BYTES + metaLen)
    );
    parsed = JSON.parse(metaJson);
  } catch (err) {
    throw new Error(
      `Invalid save state: malformed metadata JSON (${
        err instanceof Error ? err.message : String(err)
      })`
    );
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Invalid save state: metadata is not an object');
  }

  const rawMeta = parsed as SimSaveMetadata;
  if (
    typeof rawMeta.seed !== 'number' ||
    !Number.isFinite(rawMeta.seed) ||
    typeof rawMeta.tickCount !== 'number' ||
    !Number.isFinite(rawMeta.tickCount) ||
    typeof rawMeta.surfaceZ !== 'number' ||
    !Number.isFinite(rawMeta.surfaceZ) ||
    typeof rawMeta.minZ !== 'number' ||
    !Number.isFinite(rawMeta.minZ) ||
    typeof rawMeta.maxZ !== 'number' ||
    !Number.isFinite(rawMeta.maxZ) ||
    typeof rawMeta.activeZ !== 'number' ||
    !Number.isFinite(rawMeta.activeZ) ||
    !Array.isArray(rawMeta.entities) ||
    !Array.isArray(rawMeta.alerts)
  ) {
    throw new Error('Invalid save state: missing or non-finite required metadata fields');
  }

  const maxDepth = isLegacy40Z ? LEGACY_MAP_DEPTH : MAP_DEPTH;
  if (
    rawMeta.minZ < 0 ||
    rawMeta.maxZ >= maxDepth ||
    rawMeta.minZ > rawMeta.maxZ ||
    rawMeta.surfaceZ < 0 ||
    rawMeta.surfaceZ >= maxDepth ||
    rawMeta.activeZ < rawMeta.minZ ||
    rawMeta.activeZ > rawMeta.maxZ
  ) {
    throw new Error(
      `Invalid save state: z-bounds out of range (minZ=${rawMeta.minZ}, maxZ=${rawMeta.maxZ}, activeZ=${rawMeta.activeZ}, surfaceZ=${rawMeta.surfaceZ})`
    );
  }

  const meta = migrateSaveMetadata(rawMeta, version);

  const shape = new Uint8Array(tileCount);
  const materialId = new Uint16Array(tileCount);
  const flags = new Uint8Array(tileCount);
  const designation = new Uint8Array(tileCount);
  const traffic = new Uint8Array(tileCount);
  const regionId = new Uint16Array(tileCount);
  const overlay = new Uint16Array(tileCount);

  let offset = HEADER_BYTES + paddedMetaLen;
  const targets: ArrayBufferView[] = [
    shape,
    materialId,
    flags,
    designation,
    traffic,
    regionId,
    overlay,
  ];
  for (const target of targets) {
    const dst = new Uint8Array(target.buffer, target.byteOffset, target.byteLength);
    dst.set(bytes.subarray(offset, offset + dst.byteLength));
    offset += dst.byteLength;
  }

  if (isLegacy40Z) {
    return migrateLegacySaveGrid(meta, {
      shape,
      materialId,
      flags,
      designation,
      traffic,
      regionId,
      overlay,
    });
  }

  return {
    meta,
    shape,
    materialId,
    flags,
    designation,
    traffic,
    regionId,
    overlay,
  };
}
