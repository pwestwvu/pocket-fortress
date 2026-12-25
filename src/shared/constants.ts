export const PROTOCOL_VERSION = 1 as const;

export const MAP_WIDTH = 96;
export const MAP_HEIGHT = 96;
export const MAP_DEPTH = 40;
export const SLICE_TILES = MAP_WIDTH * MAP_HEIGHT; // 9,216
export const TOTAL_TILES = SLICE_TILES * MAP_DEPTH; // 368,640

export const CHUNK_SIZE = 32;
export const CHUNK_TILES = CHUNK_SIZE * CHUNK_SIZE; // 1,024
export const CHUNKS_PER_AXIS = MAP_WIDTH / CHUNK_SIZE; // 3
export const CHUNKS_PER_SLICE = CHUNKS_PER_AXIS * CHUNKS_PER_AXIS; // 9

export const TILE_PX = 16;
export const TICK_HZ = 10;
export const TICK_MS = 100;
export const TICKS_PER_DAY = 120;
export const DAYS_PER_MONTH = 28;
export const MONTHS_PER_YEAR = 12;

export const FULL_CHUNK_BYTES = 5120; // 2048 (u16 material) + 1024 (u8 flags) + 2048 (u16 overlay)
export const SPARSE_CELL_BYTES = 8;
export const ENTITY_RECORD_BYTES = 16;

export const MONTH_NAMES = [
  'Thawmarch',
  'Sproutrise',
  'Verdantide',
  'Suncrest',
  'Highblaze',
  'Amberwane',
  'Reapfall',
  'Rustleaf',
  'Frostveil',
  'Deepchill',
  'Hearthhold',
  'Rimegate',
] as const;

export const SEASON_NAMES = ['Spring', 'Summer', 'Autumn', 'Winter'] as const;

export const TileShape = {
  OPEN_SPACE: 0,
  FLOOR: 1,
  WALL: 2,
  RAMP: 3,
  STAIR_UP: 4,
  STAIR_DOWN: 5,
  STAIR_UP_DOWN: 6,
  FORTIFICATION: 7,
  TREE_TRUNK: 8,
  TREE_CANOPY: 9,
  RIVER_FORD: 10,
  RIVER_DEEP: 11,
  CONSTRUCTED_FLOOR: 12,
} as const;
export type TileShapeValue = (typeof TileShape)[keyof typeof TileShape];

export const TileFlag = {
  OUTSIDE: 1 << 0,
  LIGHT_ABOVE_GROUND: 1 << 1,
  REVEALED: 1 << 2,
  SMOOTHED: 1 << 3,
  ENGRAVED: 1 << 4,
  CONSTRUCTED: 1 << 5,
  FORBIDDEN: 1 << 6,
} as const;

export const DesignationType = {
  NONE: 0,
  MINE: 1,
  CHANNEL: 2,
  RAMP: 3,
  STAIR_UP_DOWN: 4,
  CHOP: 5,
  GATHER: 6,
  SMOOTH: 7,
} as const;
export type DesignationTypeValue =
  (typeof DesignationType)[keyof typeof DesignationType];

export const TrafficCost = {
  HIGH: 0,
  NORMAL: 1,
  LOW: 2,
  RESTRICTED: 3,
} as const;

export const MaterialId = {
  AIR: 0,
  TOPSOIL_LOAM: 1,
  RIVER_SILT: 2,
  GRASS_TURF: 3,
  RIVER_FORD: 4,
  RIVER_DEEP: 5,
  SILT_SHALE: 6,
  SPECKLE_GRANITE: 7,
  VERDIGRIS_ORE: 8,
  RUSTSPIRE_ORE: 9,
  SUNFLAKE_ORE: 10,
  SKYGEM_CLUSTER: 11,
  BEDROCK: 12,
  IRONBARK_OAK: 13,
  HIGHLAND_PINE: 14,
  CRIMSONBERRY_SHRUB: 15,
  TIMBER_PLANK: 16,
  DRESSED_STONE: 17,
} as const;
export type MaterialIdValue = (typeof MaterialId)[keyof typeof MaterialId];

export const MATERIAL_NAMES: Record<number, string> = {
  [MaterialId.AIR]: 'Open Air',
  [MaterialId.TOPSOIL_LOAM]: 'Topsoil Loam',
  [MaterialId.RIVER_SILT]: 'River Silt',
  [MaterialId.GRASS_TURF]: 'Meadow Grass',
  [MaterialId.RIVER_FORD]: 'Shallow River Ford',
  [MaterialId.RIVER_DEEP]: 'Deep River Channel',
  [MaterialId.SILT_SHALE]: 'Siltshale',
  [MaterialId.SPECKLE_GRANITE]: 'Specklegranite',
  [MaterialId.VERDIGRIS_ORE]: 'Verdigris Ore Vein',
  [MaterialId.RUSTSPIRE_ORE]: 'Rustspire Ore Vein',
  [MaterialId.SUNFLAKE_ORE]: 'Sunflake Ore Vein',
  [MaterialId.SKYGEM_CLUSTER]: 'Skygem Cluster',
  [MaterialId.BEDROCK]: 'Bedrock',
  [MaterialId.IRONBARK_OAK]: 'Ironbark Oak',
  [MaterialId.HIGHLAND_PINE]: 'Highland Pine',
  [MaterialId.CRIMSONBERRY_SHRUB]: 'Crimsonberry Shrub',
  [MaterialId.TIMBER_PLANK]: 'Timber Plank',
  [MaterialId.DRESSED_STONE]: 'Dressed Stone',
};

export const SHAPE_NAMES: Record<number, string> = {
  [TileShape.OPEN_SPACE]: 'Open Space',
  [TileShape.FLOOR]: 'Natural Floor',
  [TileShape.WALL]: 'Solid Wall',
  [TileShape.RAMP]: 'Natural Ramp',
  [TileShape.STAIR_UP]: 'Stairs Up',
  [TileShape.STAIR_DOWN]: 'Stairs Down',
  [TileShape.STAIR_UP_DOWN]: 'Stairwell (Up/Down)',
  [TileShape.FORTIFICATION]: 'Carved Slit',
  [TileShape.TREE_TRUNK]: 'Tree Trunk',
  [TileShape.TREE_CANOPY]: 'Tree Canopy',
  [TileShape.RIVER_FORD]: 'River Ford',
  [TileShape.RIVER_DEEP]: 'Deep River',
  [TileShape.CONSTRUCTED_FLOOR]: 'Constructed Floor',
};

/** Exact sprite IDs matching assets/manifest.json and public/assets/tiles/atlas.json */
export const SpriteId = {
  AIR_VOID: 0,
  SOIL_LOAM: 1,
  SOIL_SILT: 2,
  GRASS_SURFACE: 3,
  RIVER_FORD: 4,
  RIVER_DEEP: 5,
  STONE_WALL_SEDIMENTARY: 6,
  STONE_FLOOR_SEDIMENTARY: 7,
  STONE_WALL_GRANITE: 8,
  STONE_FLOOR_GRANITE: 9,
  ORE_COPPER: 10,
  ORE_IRON: 11,
  ORE_GOLD: 12,
  GEM_CLUSTER: 13,
  BEDROCK: 14,
  RAMP_UP: 15,
  STAIR_UP: 16,
  STAIR_DOWN: 17,
  STAIR_UP_DOWN: 18,
  WALL_CONSTRUCTED: 19,
  FLOOR_CONSTRUCTED: 20,
  DOOR_WOOD: 21,
  TREE_OAK_TRUNK: 22,
  TREE_OAK_CANOPY: 23,
  TREE_PINE_TRUNK: 24,
  TREE_PINE_CANOPY: 25,
  SHRUB_BERRY: 26,
  WORKSHOP_WOODWRIGHT_0: 27,
  WORKSHOP_STONECUTTER_0: 36,
  FURNITURE_CASK: 45,
  FURNITURE_CRATE: 46,
  FURNITURE_BUNK: 47,
  FURNITURE_TABLE: 48,
  STOCKPILE_WOOD: 49,
  STOCKPILE_STONE: 50,
  STOCKPILE_FOOD: 51,
  SETTLER_MINER: 52,
  SETTLER_WOODWRIGHT: 53,
  SETTLER_STONECUTTER: 54,
  DESIGNATION_DIG: 55,
  CURSOR_SELECT: 56,
  BADGE_PICK: 57,
  BADGE_IDLE: 58,
} as const;

export const DB32 = {
  VOID_BLACK: 0x000000,
  DEEP_SLATE_NIGHT: 0x222034,
  CHARCOAL_TEAL: 0x323c39,
  INDIGO_PANEL: 0x3f3f74,
  DARK_PLUM: 0x45283c,
  BASALT_GREY: 0x595652,
  SLATE_GREY: 0x696a6a,
  ASH_GREY: 0x847e87,
  STEEL_SILVER: 0x9badb7,
  PURE_WHITE: 0xffffff,
  MIST_WHITE_BLUE: 0xcbdbfc,
  BRIGHT_GOLD: 0xfbf236,
  WARM_SAND: 0xd9a066,
  AMBER_ORANGE: 0xdf7126,
  EMERALD_GREEN: 0x6abe30,
  TEAL_MOSS: 0x37946e,
  FOREST_GREEN: 0x4b692f,
  SPRING_LIME: 0x99e550,
  ROYAL_BLUE: 0x5b6ee1,
  SKY_CYAN_BLUE: 0x639bff,
  ICE_CYAN: 0x5fcde4,
  DEEP_COBALT: 0x306082,
  CRIMSON_RED: 0xac3232,
  CORAL_RED: 0xd95763,
  ROYAL_VIOLET: 0x76428a,
  OCHRE_WOOD: 0x8f563b,
  DARK_BARK: 0x663931,
  OLIVE_DIRT: 0x524b24,
  BRONZE_OLIVE: 0x8a6f30,
  MOSS_OLIVE: 0x8f974a,
  PALE_PARCHMENT: 0xeec39a,
  BLOSSOM_PINK: 0xd77bba,
} as const;

export function packVisualTileCode(shape: number, materialId: number): number {
  return ((shape & 0x0f) << 12) | (materialId & 0x0fff);
}

export function unpackVisualShape(code: number): number {
  return (code >>> 12) & 0x0f;
}

export function unpackVisualMaterial(code: number): number {
  return code & 0x0fff;
}
