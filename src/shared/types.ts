export type ToolMode =
  | 'look'
  | 'dig'
  | 'build'
  | 'zone'
  | 'stockpile'
  | 'orders'
  | 'military';

export type SimSpeed = 0 | 1 | 2 | 4;

export interface TileRect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface InspectedTileInfo {
  kind: 'tile';
  x: number;
  y: number;
  z: number;
  shapeName: string;
  materialName: string;
  flagsLabel: string;
  designationLabel: string;
  overlayLabel: string;
}

export interface InspectedEntityInfo {
  kind: 'entity';
  id: number;
  name: string;
  role: string;
  task: string;
  x: number;
  y: number;
  z: number;
  hpPct: number;
  thirstPct: number;
  hungerPct: number;
  restPct: number;
  moodLabel: string;
}

export type InspectedTarget = InspectedTileInfo | InspectedEntityInfo;

export interface UiAlert {
  id: string;
  tick: number;
  severity: 'info' | 'warn' | 'critical';
  text: string;
  x?: number;
  y?: number;
  z?: number;
}

export interface UiPerf {
  lastTickMs: number;
  avgTickMs: number;
}

export interface UiSnapshot {
  tick: number;
  calendarLabel: string;
  speed: SimSpeed;
  paused: boolean;
  speedSeq?: number;
  pauseReason: string | null;
  activeZ: number;
  surfaceZ: number;
  minZ: number;
  maxZ: number;
  population: number;
  idleCount: number;
  foodCount: number;
  drinkCount: number;
  designatedDigCount: number;
  alerts: UiAlert[];
  inspected: InspectedTarget | null;
  perf: UiPerf;
}

export interface WorldChronicle {
  seed: number;
  worldName: string;
  factions: string[];
  events: string[];
}

export interface EntityMetaEntry {
  id: number;
  name: string;
  role: string;
  kind: number;
}

export interface SaveSlotMeta {
  id: string;
  label: string;
  savedAt: number;
  tick: number;
  calendarLabel: string;
  population: number;
  byteLength: number;
}
