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
export const WORLD_CELL_BYTES = 16;

export const EMBARK_POINTS_BUDGET = 1500;
export const MAX_SKILLS_PER_SETTLER = 10;
export const MAX_STARTING_SKILL_RANK = 5;
export const STARTING_SETTLER_COUNT = 7;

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

export const WorldCellFlag = {
  SHALLOW_METALS: 1 << 0,
  DEEP_METALS: 1 << 1,
  FLUX_STONE: 1 << 2,
  HAS_TREES: 1 << 3,
  HAS_SITE: 1 << 4,
} as const;

export const BiomeId = {
  OCEAN: 1,
  MOUNTAIN_PEAK: 2,
  GLACIER: 3,
  TUNDRA: 4,
  BADLANDS: 5,
  ROCKY_WASTELAND: 6,
  SAND_DESERT: 7,
  HIGHLAND_HILLS: 8,
  GRASSLAND: 9,
  SAVANNA: 10,
  FRESHWATER_MARSH: 11,
  SHRUBLAND: 12,
  SWAMP: 13,
  FOREST: 14,
} as const;
export type BiomeIdValue = (typeof BiomeId)[keyof typeof BiomeId];

export const BIOME_NAMES: Record<number, string> = {
  [BiomeId.OCEAN]: 'Ocean',
  [BiomeId.MOUNTAIN_PEAK]: 'Mountain Peak',
  [BiomeId.GLACIER]: 'Glacier',
  [BiomeId.TUNDRA]: 'Tundra',
  [BiomeId.BADLANDS]: 'Badlands',
  [BiomeId.ROCKY_WASTELAND]: 'Rocky Wasteland',
  [BiomeId.SAND_DESERT]: 'Sand Desert',
  [BiomeId.HIGHLAND_HILLS]: 'Highland Hills',
  [BiomeId.GRASSLAND]: 'Grassland',
  [BiomeId.SAVANNA]: 'Savanna',
  [BiomeId.FRESHWATER_MARSH]: 'Freshwater Marsh',
  [BiomeId.SHRUBLAND]: 'Shrubland',
  [BiomeId.SWAMP]: 'Swamp',
  [BiomeId.FOREST]: 'Forest',
};

export const FactionId = {
  CRAGHOLD_LEAGUE: 0,
  BOUGHKIN_CONCLAVE: 1,
  SUNREACH_FREEHOLDS: 2,
  ASHFANG_HORDE: 3,
} as const;
export type FactionIdValue = (typeof FactionId)[keyof typeof FactionId];

export const FACTION_NAMES: Record<number, string> = {
  [FactionId.CRAGHOLD_LEAGUE]: 'Craghold League',
  [FactionId.BOUGHKIN_CONCLAVE]: 'Boughkin Conclave',
  [FactionId.SUNREACH_FREEHOLDS]: 'Sunreach Freeholds',
  [FactionId.ASHFANG_HORDE]: 'Ashfang Horde',
};

export const MaterialId = {
  // M1 preserved IDs (0..17)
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

  // M2 Soils
  PEAT: 18,
  POTTERS_CLAY: 19,
  DUNE_SAND: 20,

  // M2 Sedimentary Stones
  DUNESAND_ROCK: 21,
  MUDSHALE: 22,
  CHALKSTONE: 23,
  WHITESTONE: 24,
  DOLOSTONE: 25,
  FLINTROCK: 26,

  // M2 Igneous Extrusive Stones
  ASHBASALT: 27,
  FELSITE_ROCK: 28,
  DARKGLASS: 29,

  // M2 Metamorphic Stones
  QUARRY_SLATE: 30,
  BANDED_GNEISS: 31,
  VEINED_MARBLE: 32,
  MICA_SCHIST: 33,
  STARQUARTZ: 34,

  // M2 Igneous Intrusive Stones
  DARK_GABBRO: 35,
  GRAY_DIORITE: 36,

  // M2 Fuels
  BLACKSEAM_COAL: 37,
  BROWN_LIGNITE: 38,

  // M2 Metal Ores
  TINSTONE_ORE: 39,
  GLIMMERVEIN_ORE: 40,

  // M2 Precious Gems
  BLOODRUBY_CLUSTER: 41,
  FORESTEMERALD_CLUSTER: 42,
  SUNAMBER_CLUSTER: 43,
  NIGHTONYX_CLUSTER: 44,
  STARLIGHT_DIAMOND_CLUSTER: 45,

  // M2 Surface Trees
  SILVER_BIRCH: 46,
  WEEPING_ALDER: 47,
  FROST_LARCH: 48,
  SUNAPPLE_TREE: 49,
  EMBER_MAPLE: 50,
  DUNE_PALM: 51,
  TIDE_MANGROVE: 52,

  // M2 Surface Wild Shrubs
  GOLDSTALK_SHRUB: 53,
  FLAXREED_SHRUB: 54,
  BITTERROOT_SHRUB: 55,
  SUNPLUM_SHRUB: 56,
  SAFFRONPETAL_SHRUB: 57,

  // M2 Embark Staging Feature
  SUPPLY_CART: 58,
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
  [MaterialId.VERDIGRIS_ORE]: 'Verdigris Vein',
  [MaterialId.RUSTSPIRE_ORE]: 'Rustspire Ore',
  [MaterialId.SUNFLAKE_ORE]: 'Sunflake Vein',
  [MaterialId.SKYGEM_CLUSTER]: 'Skygem Cluster',
  [MaterialId.BEDROCK]: 'Bedrock',
  [MaterialId.IRONBARK_OAK]: 'Ironbark Oak',
  [MaterialId.HIGHLAND_PINE]: 'Highland Pine',
  [MaterialId.CRIMSONBERRY_SHRUB]: 'Crimsonberry Shrub',
  [MaterialId.TIMBER_PLANK]: 'Timber Plank',
  [MaterialId.DRESSED_STONE]: 'Dressed Stone',
  [MaterialId.PEAT]: 'Peat',
  [MaterialId.POTTERS_CLAY]: "Potter's Clay",
  [MaterialId.DUNE_SAND]: 'Dune Sand',
  [MaterialId.DUNESAND_ROCK]: 'Dunesand Rock',
  [MaterialId.MUDSHALE]: 'Mudshale',
  [MaterialId.CHALKSTONE]: 'Chalkstone',
  [MaterialId.WHITESTONE]: 'Whitestone',
  [MaterialId.DOLOSTONE]: 'Dolostone',
  [MaterialId.FLINTROCK]: 'Flintrock',
  [MaterialId.ASHBASALT]: 'Ashbasalt',
  [MaterialId.FELSITE_ROCK]: 'Felsite Rock',
  [MaterialId.DARKGLASS]: 'Darkglass',
  [MaterialId.QUARRY_SLATE]: 'Quarry Slate',
  [MaterialId.BANDED_GNEISS]: 'Banded Gneiss',
  [MaterialId.VEINED_MARBLE]: 'Veined Marble',
  [MaterialId.MICA_SCHIST]: 'Mica Schist',
  [MaterialId.STARQUARTZ]: 'Starquartz',
  [MaterialId.DARK_GABBRO]: 'Dark Gabbro',
  [MaterialId.GRAY_DIORITE]: 'Gray Diorite',
  [MaterialId.BLACKSEAM_COAL]: 'Blackseam Coal',
  [MaterialId.BROWN_LIGNITE]: 'Brown Lignite',
  [MaterialId.TINSTONE_ORE]: 'Tinstone',
  [MaterialId.GLIMMERVEIN_ORE]: 'Glimmervein',
  [MaterialId.BLOODRUBY_CLUSTER]: 'Bloodruby Cluster',
  [MaterialId.FORESTEMERALD_CLUSTER]: 'Forestemerald Cluster',
  [MaterialId.SUNAMBER_CLUSTER]: 'Sunamber Cluster',
  [MaterialId.NIGHTONYX_CLUSTER]: 'Nightonyx Cluster',
  [MaterialId.STARLIGHT_DIAMOND_CLUSTER]: 'Starlight Diamond Cluster',
  [MaterialId.SILVER_BIRCH]: 'Silver Birch',
  [MaterialId.WEEPING_ALDER]: 'Weeping Alder',
  [MaterialId.FROST_LARCH]: 'Frost Larch',
  [MaterialId.SUNAPPLE_TREE]: 'Sunapple Tree',
  [MaterialId.EMBER_MAPLE]: 'Ember Maple',
  [MaterialId.DUNE_PALM]: 'Dune Palm',
  [MaterialId.TIDE_MANGROVE]: 'Tide Mangrove',
  [MaterialId.GOLDSTALK_SHRUB]: 'Goldstalk Shrub',
  [MaterialId.FLAXREED_SHRUB]: 'Flaxreed Shrub',
  [MaterialId.BITTERROOT_SHRUB]: 'Bitterroot Shrub',
  [MaterialId.SUNPLUM_SHRUB]: 'Sunplum Shrub',
  [MaterialId.SAFFRONPETAL_SHRUB]: 'Saffronpetal Shrub',
  [MaterialId.SUPPLY_CART]: 'Expedition Supply Cart',
};

export const SOIL_MATERIALS: readonly MaterialIdValue[] = [
  MaterialId.TOPSOIL_LOAM,
  MaterialId.RIVER_SILT,
  MaterialId.PEAT,
  MaterialId.POTTERS_CLAY,
  MaterialId.DUNE_SAND,
];

export const SEDIMENTARY_MATERIALS: readonly MaterialIdValue[] = [
  MaterialId.DUNESAND_ROCK,
  MaterialId.SILT_SHALE,
  MaterialId.MUDSHALE,
  MaterialId.CHALKSTONE,
  MaterialId.WHITESTONE,
  MaterialId.DOLOSTONE,
  MaterialId.FLINTROCK,
];

export const EXTRUSIVE_MATERIALS: readonly MaterialIdValue[] = [
  MaterialId.ASHBASALT,
  MaterialId.FELSITE_ROCK,
  MaterialId.DARKGLASS,
];

export const METAMORPHIC_MATERIALS: readonly MaterialIdValue[] = [
  MaterialId.QUARRY_SLATE,
  MaterialId.BANDED_GNEISS,
  MaterialId.VEINED_MARBLE,
  MaterialId.MICA_SCHIST,
  MaterialId.STARQUARTZ,
];

export const INTRUSIVE_MATERIALS: readonly MaterialIdValue[] = [
  MaterialId.SPECKLE_GRANITE,
  MaterialId.DARK_GABBRO,
  MaterialId.GRAY_DIORITE,
];

export const FLUX_STONE_MATERIALS: readonly MaterialIdValue[] = [
  MaterialId.CHALKSTONE,
  MaterialId.WHITESTONE,
  MaterialId.DOLOSTONE,
  MaterialId.VEINED_MARBLE,
];

export const FUEL_MATERIALS: readonly MaterialIdValue[] = [
  MaterialId.BLACKSEAM_COAL,
  MaterialId.BROWN_LIGNITE,
];

export const ORE_MATERIALS: readonly MaterialIdValue[] = [
  MaterialId.VERDIGRIS_ORE,
  MaterialId.TINSTONE_ORE,
  MaterialId.RUSTSPIRE_ORE,
  MaterialId.GLIMMERVEIN_ORE,
  MaterialId.SUNFLAKE_ORE,
];

export const GEM_MATERIALS: readonly MaterialIdValue[] = [
  MaterialId.SKYGEM_CLUSTER,
  MaterialId.BLOODRUBY_CLUSTER,
  MaterialId.FORESTEMERALD_CLUSTER,
  MaterialId.SUNAMBER_CLUSTER,
  MaterialId.NIGHTONYX_CLUSTER,
  MaterialId.STARLIGHT_DIAMOND_CLUSTER,
];

export const TREE_MATERIALS: readonly MaterialIdValue[] = [
  MaterialId.IRONBARK_OAK,
  MaterialId.SILVER_BIRCH,
  MaterialId.WEEPING_ALDER,
  MaterialId.HIGHLAND_PINE,
  MaterialId.FROST_LARCH,
  MaterialId.SUNAPPLE_TREE,
  MaterialId.EMBER_MAPLE,
  MaterialId.DUNE_PALM,
  MaterialId.TIDE_MANGROVE,
];

export const SHRUB_MATERIALS: readonly MaterialIdValue[] = [
  MaterialId.CRIMSONBERRY_SHRUB,
  MaterialId.GOLDSTALK_SHRUB,
  MaterialId.FLAXREED_SHRUB,
  MaterialId.BITTERROOT_SHRUB,
  MaterialId.SUNPLUM_SHRUB,
  MaterialId.SAFFRONPETAL_SHRUB,
];

export const SkillId = {
  MINING: 0,
  WOODCUTTING: 1,
  CARPENTRY: 2,
  STONECUTTING: 3,
  MASONRY: 4,
  CRAFTING: 5,
  FARMING: 6,
  BREWING: 7,
  COOKING: 8,
  BUTCHERING: 9,
  TANNING: 10,
  HERBALISM: 11,
  SMITHING: 12,
  AXE_COMBAT: 13,
  CROSSBOW_COMBAT: 14,
  MEDICINE: 15,
  APPRAISAL: 16,
  STALKING: 17,
  CONSTRUCTION: 18,
} as const;
export type SkillIdValue = (typeof SkillId)[keyof typeof SkillId];

export const SKILL_NAMES: Record<number, string> = {
  [SkillId.MINING]: 'Mining',
  [SkillId.WOODCUTTING]: 'Woodcutting',
  [SkillId.CARPENTRY]: 'Woodwright',
  [SkillId.STONECUTTING]: 'Stonecutting',
  [SkillId.MASONRY]: 'Masonry',
  [SkillId.CRAFTING]: 'Artisanry',
  [SkillId.FARMING]: 'Farming',
  [SkillId.BREWING]: 'Brewing',
  [SkillId.COOKING]: 'Cooking',
  [SkillId.BUTCHERING]: 'Butchering',
  [SkillId.TANNING]: 'Tanning',
  [SkillId.HERBALISM]: 'Herbalism',
  [SkillId.SMITHING]: 'Smithing',
  [SkillId.AXE_COMBAT]: 'Axeguard',
  [SkillId.CROSSBOW_COMBAT]: 'Marksman',
  [SkillId.MEDICINE]: 'Medicine',
  [SkillId.APPRAISAL]: 'Appraisal',
  [SkillId.STALKING]: 'Stalker',
  [SkillId.CONSTRUCTION]: 'Construction',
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

export const BIOME_COLORS: Record<number, number> = {
  [BiomeId.OCEAN]: DB32.DEEP_COBALT,
  [BiomeId.MOUNTAIN_PEAK]: DB32.ASH_GREY,
  [BiomeId.GLACIER]: DB32.MIST_WHITE_BLUE,
  [BiomeId.TUNDRA]: DB32.STEEL_SILVER,
  [BiomeId.BADLANDS]: DB32.AMBER_ORANGE,
  [BiomeId.ROCKY_WASTELAND]: DB32.BASALT_GREY,
  [BiomeId.SAND_DESERT]: DB32.WARM_SAND,
  [BiomeId.HIGHLAND_HILLS]: DB32.SLATE_GREY,
  [BiomeId.GRASSLAND]: DB32.EMERALD_GREEN,
  [BiomeId.SAVANNA]: DB32.MOSS_OLIVE,
  [BiomeId.FRESHWATER_MARSH]: DB32.TEAL_MOSS,
  [BiomeId.SHRUBLAND]: DB32.BRONZE_OLIVE,
  [BiomeId.SWAMP]: DB32.OLIVE_DIRT,
  [BiomeId.FOREST]: DB32.FOREST_GREEN,
};

export const FACTION_COLORS: Record<number, number> = {
  [FactionId.CRAGHOLD_LEAGUE]: DB32.BRIGHT_GOLD,
  [FactionId.BOUGHKIN_CONCLAVE]: DB32.EMERALD_GREEN,
  [FactionId.SUNREACH_FREEHOLDS]: DB32.SKY_CYAN_BLUE,
  [FactionId.ASHFANG_HORDE]: DB32.CRIMSON_RED,
};

export function packVisualTileCode(shape: number, materialId: number): number {
  return ((shape & 0x0f) << 12) | (materialId & 0x0fff);
}

export function unpackVisualShape(code: number): number {
  return (code >>> 12) & 0x0f;
}

export function unpackVisualMaterial(code: number): number {
  return code & 0x0fff;
}
