import { MAP_DEPTH, TOTAL_TILES } from '../shared/constants';
import type { SimSpeed, SupplyItem, UiAlert } from '../shared/types';
import type { WorldGrid } from './world/WorldGrid';

export const SIM_SAVE_MAGIC = 'PFSTATE1';
export const SIM_SAVE_VERSION = 1;

const HEADER_BYTES = 24;
// 7 typed arrays: 4 * Uint8Array (1B) + 3 * Uint16Array (2B) = 10 bytes per tile
const GRID_BYTES = TOTAL_TILES * 10;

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

export function encodeSimSave(meta: SimSaveMetadata, grid: WorldGrid): Uint8Array {
  const metaJson = JSON.stringify(meta);
  const metaBytes = new TextEncoder().encode(metaJson);
  const paddedMetaLen = (metaBytes.byteLength + 3) & ~3;

  const totalBytes = HEADER_BYTES + paddedMetaLen + GRID_BYTES;
  const out = new Uint8Array(totalBytes);
  const view = new DataView(out.buffer);

  // Magic 'PFSTATE1'
  for (let i = 0; i < SIM_SAVE_MAGIC.length; i++) {
    out[i] = SIM_SAVE_MAGIC.charCodeAt(i);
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
  if (magic !== SIM_SAVE_MAGIC) {
    throw new Error(`Invalid save state: bad magic header "${magic}"`);
  }

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const version = view.getUint32(8, true);
  if (version !== SIM_SAVE_VERSION) {
    throw new Error(`Unsupported save state version: ${version}`);
  }

  const metaLen = view.getUint32(12, true);
  const tileCount = view.getUint32(16, true);
  if (tileCount !== TOTAL_TILES) {
    throw new Error(
      `Invalid save state: expected ${TOTAL_TILES} tiles, got ${tileCount}`
    );
  }

  const paddedMetaLen = (metaLen + 3) & ~3;
  const expectedTotal = HEADER_BYTES + paddedMetaLen + GRID_BYTES;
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

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Invalid save state: metadata is not an object');
  }

  const meta = parsed as SimSaveMetadata;
  if (
    typeof meta.seed !== 'number' ||
    typeof meta.tickCount !== 'number' ||
    typeof meta.surfaceZ !== 'number' ||
    typeof meta.minZ !== 'number' ||
    typeof meta.maxZ !== 'number' ||
    typeof meta.activeZ !== 'number' ||
    !Array.isArray(meta.entities) ||
    !Array.isArray(meta.alerts)
  ) {
    throw new Error('Invalid save state: missing required metadata fields');
  }

  if (
    meta.minZ < 0 ||
    meta.maxZ >= MAP_DEPTH ||
    meta.minZ > meta.maxZ ||
    meta.surfaceZ < 0 ||
    meta.surfaceZ >= MAP_DEPTH ||
    meta.activeZ < meta.minZ ||
    meta.activeZ > meta.maxZ
  ) {
    throw new Error(
      `Invalid save state: z-bounds out of range (minZ=${meta.minZ}, maxZ=${meta.maxZ}, activeZ=${meta.activeZ}, surfaceZ=${meta.surfaceZ})`
    );
  }

  const shape = new Uint8Array(TOTAL_TILES);
  const materialId = new Uint16Array(TOTAL_TILES);
  const flags = new Uint8Array(TOTAL_TILES);
  const designation = new Uint8Array(TOTAL_TILES);
  const traffic = new Uint8Array(TOTAL_TILES);
  const regionId = new Uint16Array(TOTAL_TILES);
  const overlay = new Uint16Array(TOTAL_TILES);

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
