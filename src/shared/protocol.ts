import { ENTITY_RECORD_BYTES } from './constants';
import type {
  EntityMetaEntry,
  SimSpeed,
  TileRect,
  UiSnapshot,
  WorldChronicle,
} from './types';

export type SimCommand =
  | { type: 'INIT_WORLD'; seed: number; scenario: 'm0_diorama' | 'fortress' }
  | { type: 'GENERATE_WORLD'; seed: number; size: 'tiny' | 'small'; historyYears: 50 | 100 }
  | { type: 'SELECT_EMBARK'; wx: number; wy: number; cursorSize: 2 | 3; settlementName: string; crew?: unknown }
  | { type: 'SET_SPEED'; speed: SimSpeed; seq?: number }
  | { type: 'STEP_TICKS'; count: number }
  | { type: 'SET_VIEW_Z'; z: number }
  | {
      type: 'ISSUE_DESIGNATION';
      tool: 'dig' | 'build' | 'zone' | 'stockpile';
      rect: TileRect;
      z: number;
      subTool?: string;
      priority?: 1 | 2 | 3 | 4 | 5 | 6 | 7;
    }
  | { type: 'PLACE_BUILDING'; kind: string; x: number; y: number; z: number; materialFilter?: number }
  | { type: 'QUEUE_WORKSHOP_ORDER'; workshopId: number; recipeId: string; repeat?: boolean; suspend?: boolean; standingRule?: unknown }
  | {
      type: 'SET_STOCKPILE_FILTER';
      zoneId: number;
      preset?: string;
      categoriesMask: number;
      maxCasks?: number;
      maxCrates?: number;
      giveWorkshopIds?: number[];
      takeFromIds?: number[];
    }
  | { type: 'SET_LABOR_LOCK'; unitId: number; laborId: string; lock: 'auto' | 'on' | 'off' }
  | {
      type: 'MILITARY_COMMAND';
      action: 'create_squad' | 'set_uniform' | 'set_schedule' | 'station' | 'patrol' | 'attack' | 'toggle_alert';
      squadId?: number;
      payload?: unknown;
    }
  | {
      type: 'TRADE_ACTION';
      action: 'stage_goods' | 'propose' | 'gift' | 'seize' | 'dismiss';
      offerItemIds?: number[];
      requestItemIds?: number[];
    }
  | { type: 'INSPECT_AT'; x: number; y: number; z: number }
  | { type: 'CLEAR_INSPECT' }
  | { type: 'CONTEXT_ACTION'; actionId: string; x: number; y: number; z: number; entityId?: number }
  | { type: 'REQUEST_SAVE'; slotId: string }
  | { type: 'LOAD_SAVE'; buffer: ArrayBuffer };

export const ChunkDiffMode = {
  FullChunk: 0,
  SparseCells: 1,
} as const;
export type ChunkDiffModeValue = (typeof ChunkDiffMode)[keyof typeof ChunkDiffMode];

export interface DirtyChunkDiff {
  z: number;
  cx: number;
  cy: number;
  mode: ChunkDiffModeValue;
  cellCount: number;
  buffer: ArrayBuffer;
}

export interface EntityDelta {
  count: number;
  recordsBuffer: ArrayBuffer;
  removedIdsBuffer: ArrayBuffer;
  metaUpserts?: EntityMetaEntry[];
}

export type WorkerOutMessage =
  | {
      type: 'READY';
      protocolVersion: 1;
      mapWidth: number;
      mapHeight: number;
      mapDepth: number;
      defaultZ: number;
    }
  | {
      type: 'WORLD_GENERATED';
      width: 17 | 33;
      height: 17 | 33;
      gridBuffer: ArrayBuffer;
      chronicle: WorldChronicle;
    }
  | { type: 'EMBARK_REJECTED'; reasonCode: 'NO_VALID_LAND'; message: string }
  | {
      type: 'FRAME_DELTA';
      tick: number;
      chunks: DirtyChunkDiff[];
      entities: EntityDelta;
      snapshot?: UiSnapshot;
    }
  | { type: 'SAVE_EXPORT'; slotId: string; compressedBuffer: ArrayBuffer }
  | { type: 'ERROR'; message: string };

export interface UnpackedEntityRecord {
  id: number;
  sprite: number;
  xFp: number;
  yFp: number;
  z: number;
  kind: number;
  facing: number;
  selected: boolean;
  hostile: boolean;
  hpPct: number;
  status: number;
  badge: number;
}

export function writeEntityRecord(
  view: DataView,
  index: number,
  rec: UnpackedEntityRecord
): void {
  const off = index * ENTITY_RECORD_BYTES;
  const kindAndFacing =
    (rec.kind & 0x0f) |
    ((rec.facing & 0x03) << 4) |
    (rec.selected ? 1 << 6 : 0) |
    (rec.hostile ? 1 << 7 : 0);

  view.setUint32(off + 0, rec.id >>> 0, true);
  view.setUint16(off + 4, rec.sprite & 0xffff, true);
  view.setUint16(off + 6, rec.xFp & 0xffff, true);
  view.setUint16(off + 8, rec.yFp & 0xffff, true);
  view.setUint8(off + 10, rec.z & 0xff);
  view.setUint8(off + 11, kindAndFacing & 0xff);
  view.setUint8(off + 12, rec.hpPct & 0xff);
  view.setUint8(off + 13, rec.status & 0xff);
  view.setUint16(off + 14, rec.badge & 0xffff, true);
}

export function readEntityRecord(view: DataView, index: number): UnpackedEntityRecord {
  const off = index * ENTITY_RECORD_BYTES;
  const kindAndFacing = view.getUint8(off + 11);
  return {
    id: view.getUint32(off + 0, true),
    sprite: view.getUint16(off + 4, true),
    xFp: view.getUint16(off + 6, true),
    yFp: view.getUint16(off + 8, true),
    z: view.getUint8(off + 10),
    kind: kindAndFacing & 0x0f,
    facing: (kindAndFacing >>> 4) & 0x03,
    selected: (kindAndFacing & (1 << 6)) !== 0,
    hostile: (kindAndFacing & (1 << 7)) !== 0,
    hpPct: view.getUint8(off + 12),
    status: view.getUint8(off + 13),
    badge: view.getUint16(off + 14, true),
  };
}
