import {
  type BiomeIdValue,
  type CropId,
  type LaborIdValue,
  type OfficeId,
  type SeasonName,
  type SentenceKind,
  type ZoneKind,
  ENTITY_RECORD_BYTES,
  WORLD_CELL_BYTES,
} from './constants';
import type {
  DesignationPriority,
  EmbarkCrewPayload,
  EntityMetaEntry,
  LaborLock,
  LaborPresetId,
  SimSpeed,
  TileRect,
  UiSnapshot,
  WorldCell,
  WorldChronicle,
} from './types';

export type SimCommand =
  | { type: 'INIT_WORLD'; seed: number; scenario: 'm0_diorama' | 'fortress' }
  | { type: 'GENERATE_WORLD'; seed: number; size: 'tiny' | 'small'; historyYears: 50 | 100 }
  | { type: 'SELECT_EMBARK'; wx: number; wy: number; cursorSize: 2 | 3; settlementName: string; crew?: EmbarkCrewPayload }
  | { type: 'SET_SPEED'; speed: SimSpeed; seq?: number }
  | { type: 'STEP_TICKS'; count: number }
  | { type: 'SET_VIEW_Z'; z: number }
  | {
      type: 'ISSUE_DESIGNATION';
      tool: 'dig' | 'build' | 'zone' | 'stockpile';
      rect: TileRect;
      z: number;
      subTool?: string;
      priority?: DesignationPriority;
    }
  | {
      type: 'PLACE_BUILDING';
      kind: string;
      category?: 'workshop' | 'furniture' | 'wall' | 'floor' | 'door' | 'trade_post' | 'trap';
      x: number;
      y: number;
      z: number;
      materialFilter?: number;
    }
  | {
      type: 'QUEUE_WORKSHOP_ORDER';
      workshopId: number;
      recipeId: string;
      repeat?: boolean;
      suspend?: boolean;
      standingRule?: unknown;
      action?: 'add' | 'toggle_repeat' | 'toggle_suspend' | 'move_up' | 'move_down' | 'remove';
      orderId?: number;
    }
  | {
      type: 'SET_STANDING_ORDER';
      ruleId: string;
      enabled?: boolean;
      targetStock?: number;
      threshold?: number;
    }
  | {
      type: 'SET_KITCHEN_PERMISSION';
      cropId: CropId;
      brewEnabled?: boolean;
      cookEnabled?: boolean;
    }
  | { type: 'CREATE_ZONE'; kind: ZoneKind; rect: TileRect; z: number }
  | { type: 'DELETE_ZONE'; zoneId: number }
  | { type: 'ASSIGN_ROOM_OWNER'; zoneId: number; unitId: number | null }
  | { type: 'SET_FARM_CROP'; plotId: number; season: SeasonName; cropId: CropId | 'fallow' }
  | { type: 'DECONSTRUCT_BUILDING'; workshopId?: number; x: number; y: number; z: number }
  | { type: 'DISMISS_AUTOPAUSE'; resumeSpeed?: SimSpeed }
  | {
      type: 'SET_STOCKPILE_FILTER';
      zoneId: number;
      preset?: string;
      categoriesMask: number;
      minQuality?: number;
      maxCasks?: number;
      maxCrates?: number;
      allowAnywhere?: boolean;
      giveWorkshopIds?: number[];
      takeFromIds?: number[];
    }
  | { type: 'DELETE_STOCKPILE'; zoneId: number }
  | { type: 'SET_LABOR_LOCK'; unitId: number; laborId: string | LaborIdValue; lock: LaborLock }
  | { type: 'SET_AUTO_LABOR'; enabled: boolean }
  | { type: 'APPLY_LABOR_PRESET'; unitId: number; preset: LaborPresetId }
  | {
      type: 'MILITARY_COMMAND';
      action:
        | 'create_squad'
        | 'assign_member'
        | 'remove_member'
        | 'set_uniform'
        | 'set_schedule'
        | 'station'
        | 'patrol'
        | 'attack'
        | 'stand_down'
        | 'toggle_alert';
      squadId?: number;
      payload?: unknown;
    }
  | {
      type: 'TRADE_ACTION';
      action:
        | 'stage_goods'
        | 'unstage_goods'
        | 'toggle_request'
        | 'propose'
        | 'gift'
        | 'seize'
        | 'dismiss';
      offerItemIds?: number[];
      requestItemIds?: number[];
    }
  | { type: 'RESOLVE_PETITION'; petitionId: number; decision: 'approve' | 'defer' | 'reject' }
  | { type: 'ISSUE_SENTENCE'; caseId: number; sentence: SentenceKind }
  | { type: 'ASSIGN_OFFICE'; officeId: OfficeId; unitId: number | null }
  | { type: 'SET_ZONE_VISITOR_OPEN'; zoneId: number; open: boolean }
  | { type: 'ENGRAVE_MEMORIAL'; deceasedUnitId: number; furnitureId?: number; x?: number; y?: number; z?: number }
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

export function writeWorldCell(
  view: DataView,
  index: number,
  cell: WorldCell
): void {
  const off = index * WORLD_CELL_BYTES;
  view.setUint16(off + 0, cell.elevation & 0xffff, true);
  view.setInt8(off + 2, cell.temperature);
  view.setUint8(off + 3, cell.rainfall & 0xff);
  view.setUint8(off + 4, cell.drainage & 0xff);
  view.setUint8(off + 5, cell.savagery & 0xff);
  view.setUint8(off + 6, cell.biomeId & 0xff);
  view.setUint8(off + 7, cell.riverFlow & 0xff);
  view.setInt8(off + 8, cell.riverOutDir);
  view.setUint8(off + 9, cell.strataProfileId & 0xff);
  view.setInt8(off + 10, cell.ownerFactionId);
  view.setUint8(off + 11, cell.flags & 0xff);
  view.setUint8(off + 12, cell.wx & 0xff);
  view.setUint8(off + 13, cell.wy & 0xff);
  view.setUint16(off + 14, cell.siteId & 0xffff, true);
}

export function readWorldCell(view: DataView, index: number): WorldCell {
  const off = index * WORLD_CELL_BYTES;
  return {
    elevation: view.getUint16(off + 0, true),
    temperature: view.getInt8(off + 2),
    rainfall: view.getUint8(off + 3),
    drainage: view.getUint8(off + 4),
    savagery: view.getUint8(off + 5),
    biomeId: view.getUint8(off + 6) as BiomeIdValue,
    riverFlow: (view.getUint8(off + 7) & 0x03) as 0 | 1 | 2,
    riverOutDir: view.getInt8(off + 8),
    strataProfileId: view.getUint8(off + 9),
    ownerFactionId: view.getInt8(off + 10),
    flags: view.getUint8(off + 11),
    wx: view.getUint8(off + 12),
    wy: view.getUint8(off + 13),
    siteId: view.getUint16(off + 14, true),
  };
}
