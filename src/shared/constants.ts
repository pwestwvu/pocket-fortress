import type { MaterialProperty } from './types';

export const PROTOCOL_VERSION = 1 as const;

export const MAP_WIDTH = 96;
export const MAP_HEIGHT = 96;
export const MAP_DEPTH = 72;
export const LEGACY_MAP_DEPTH = 40;
export const LEGACY_Z_SHIFT = 32;
export const SLICE_TILES = MAP_WIDTH * MAP_HEIGHT; // 9,216
export const TOTAL_TILES = SLICE_TILES * MAP_DEPTH; // 663,552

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
  STAIR_UP: 8,
  STAIR_DOWN: 9,
  REMOVE_STAIR_RAMP: 10,
  ENGRAVE: 11,
  CARVE_SLIT: 12,
  REMOVE_CONSTRUCTION: 13,
  FORBID: 14,
  DUMP: 15,
  MELT: 16,
} as const;
export type DesignationTypeValue =
  (typeof DesignationType)[keyof typeof DesignationType];

export const TrafficCost = {
  HIGH: 0,
  NORMAL: 1,
  LOW: 2,
  RESTRICTED: 3,
} as const;
export type TrafficCostValue = (typeof TrafficCost)[keyof typeof TrafficCost];

export const TRAFFIC_WEIGHTS: Record<TrafficCostValue, number> = {
  [TrafficCost.HIGH]: 1,
  [TrafficCost.NORMAL]: 2,
  [TrafficCost.LOW]: 5,
  [TrafficCost.RESTRICTED]: 25,
};

export const StockpileCategory = {
  FOOD: 0,
  WOOD: 1,
  STONE: 2,
  BARS_BLOCKS: 3,
  GEMS: 4,
  FINISHED_GOODS: 5,
  FURNITURE: 6,
  WEAPONS: 7,
  ARMOR: 8,
  AMMO: 9,
  LEATHER: 10,
  CLOTH_THREAD: 11,
  REFUSE_CORPSES: 12,
} as const;
export type StockpileCategoryValue =
  (typeof StockpileCategory)[keyof typeof StockpileCategory];

export const STOCKPILE_CATEGORY_NAMES: Record<StockpileCategoryValue, string> = {
  [StockpileCategory.FOOD]: 'Food',
  [StockpileCategory.WOOD]: 'Wood',
  [StockpileCategory.STONE]: 'Stone',
  [StockpileCategory.BARS_BLOCKS]: 'Bars & Blocks',
  [StockpileCategory.GEMS]: 'Gems',
  [StockpileCategory.FINISHED_GOODS]: 'Finished Goods',
  [StockpileCategory.FURNITURE]: 'Furniture',
  [StockpileCategory.WEAPONS]: 'Weapons',
  [StockpileCategory.ARMOR]: 'Armor',
  [StockpileCategory.AMMO]: 'Ammo',
  [StockpileCategory.LEATHER]: 'Leather',
  [StockpileCategory.CLOTH_THREAD]: 'Cloth & Thread',
  [StockpileCategory.REFUSE_CORPSES]: 'Refuse & Corpses',
};

export const STOCKPILE_ALL_MASK = (1 << 13) - 1;

export const ContainerKind = {
  CASK: 0,
  VAT: 1,
  CRATE: 2,
  SACK: 3,
  HANDCART: 4,
} as const;
export type ContainerKindValue = (typeof ContainerKind)[keyof typeof ContainerKind];

export const CONTAINER_KIND_NAMES: Record<ContainerKindValue, string> = {
  [ContainerKind.CASK]: 'Storage Cask',
  [ContainerKind.VAT]: 'Stone Vat',
  [ContainerKind.CRATE]: 'Goods Crate',
  [ContainerKind.SACK]: 'Woven Sack',
  [ContainerKind.HANDCART]: 'Handcart',
};

export const ItemKind = {
  BOULDER: 0,
  LOG: 1,
  ORE: 2,
  FUEL: 3,
  GEM: 4,
  FOOD: 5,
  DRINK: 6,
  SEED: 7,
  CLOTH: 8,
  THREAD: 9,
  LEATHER: 10,
  TOOL: 11,
  WEAPON: 12,
  ARMOR: 13,
  AMMO: 14,
  MEDICAL: 15,
  FURNITURE: 16,
  CONTAINER: 17,
  REFUSE: 18,
  CORPSE: 19,
} as const;
export type ItemKindValue = (typeof ItemKind)[keyof typeof ItemKind];

export const ItemQuality = {
  PLAIN: 0,
  NEAT: 1,
  FINE: 2,
  SUPERIOR: 3,
  EXQUISITE: 4,
  MASTERCRAFT: 5,
  RELIC: 6,
} as const;
export type ItemQualityValue = (typeof ItemQuality)[keyof typeof ItemQuality];

export const ITEM_QUALITY_NAMES: Record<ItemQualityValue, string> = {
  [ItemQuality.PLAIN]: 'Plain',
  [ItemQuality.NEAT]: 'Neat',
  [ItemQuality.FINE]: 'Fine',
  [ItemQuality.SUPERIOR]: 'Superior',
  [ItemQuality.EXQUISITE]: 'Exquisite',
  [ItemQuality.MASTERCRAFT]: 'Mastercraft',
  [ItemQuality.RELIC]: 'Legendary Relic',
};

export const LaborId = {
  MINING: 0,
  WOODCUTTING: 1,
  HUNTING: 2,
  HERBALISM: 3,
  HAUL_HEAVY: 4,
  HAUL_GOODS: 5,
  BURIAL_REFUSE: 6,
  CONSTRUCTION: 7,
  CARPENTRY: 8,
  MASONRY: 9,
  CRAFTING: 10,
  SMITHING: 11,
  FARMING: 12,
  BREWING: 13,
  COOKING: 14,
  BUTCHERY_TANNING: 15,
  MEDICINE: 16,
  STONE_DETAILING: 17,
} as const;
export type LaborIdValue = (typeof LaborId)[keyof typeof LaborId];

export type LaborGroup =
  | 'Extraction'
  | 'Logistics'
  | 'Crafts & Build'
  | 'Sustenance'
  | 'Support';

export type ExclusiveToolKind = 'pick' | 'broadaxe' | 'crossbow';

export interface LaborMeta {
  id: LaborIdValue;
  key: string;
  label: string;
  shortLabel: string;
  group: LaborGroup;
  skillId: SkillIdValue | null;
  exclusiveTool?: ExclusiveToolKind;
}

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

  // M6 Expanded Ores & Metals
  MALACHITE_ORE: 59,
  REDHEMATITE_ORE: 60,
  LEADGLANCE_ORE: 61,
  ZINCSPAR_ORE: 62,
  NICKELSPAR_ORE: 63,
  STARVEIN_ORE: 64,

  // M6 Expanded Stones & Flux
  CALCITE_SPAR: 65,
  RED_SANDSTONE: 66,
  SERPENTINE_STONE: 67,
  RED_GRANITE: 68,
  PUMICE_TUFF: 69,

  // M6 Expanded Biome Trees
  STONEHEART_CEDAR: 70,
  BOG_WILLOW: 71,
  ASHWOOD_TREE: 72,
  DEEP_IRONWOOD: 73,
  GLACIER_SPRUCE: 74,

  // v1.5 Cavern Flora, Minerals, Stone & Pools
  GLOOM_MOSS: 75,
  LANTERN_CAP: 76,
  SPORE_STALK: 77,
  GLOW_CRYSTAL: 78,
  OBSIDIAN_GLASS: 79,
  CAVERN_POOL: 80,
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
  [MaterialId.MALACHITE_ORE]: 'Malachite Vein',
  [MaterialId.REDHEMATITE_ORE]: 'Redhematite Vein',
  [MaterialId.LEADGLANCE_ORE]: 'Leadglance Ore',
  [MaterialId.ZINCSPAR_ORE]: 'Zincspar Ore',
  [MaterialId.NICKELSPAR_ORE]: 'Nickelspar Ore',
  [MaterialId.STARVEIN_ORE]: 'Starvein Ore',
  [MaterialId.CALCITE_SPAR]: 'Calcite Spar',
  [MaterialId.RED_SANDSTONE]: 'Red Sandstone',
  [MaterialId.SERPENTINE_STONE]: 'Serpentine Stone',
  [MaterialId.RED_GRANITE]: 'Red Granite',
  [MaterialId.PUMICE_TUFF]: 'Pumice Tuff',
  [MaterialId.STONEHEART_CEDAR]: 'Stoneheart Cedar',
  [MaterialId.BOG_WILLOW]: 'Bog Willow',
  [MaterialId.ASHWOOD_TREE]: 'Ashwood',
  [MaterialId.DEEP_IRONWOOD]: 'Deep Ironwood',
  [MaterialId.GLACIER_SPRUCE]: 'Glacier Spruce',
  [MaterialId.GLOOM_MOSS]: 'Gloom-Moss',
  [MaterialId.LANTERN_CAP]: 'Lantern-Cap',
  [MaterialId.SPORE_STALK]: 'Spore-Stalk',
  [MaterialId.GLOW_CRYSTAL]: 'Glow-Crystal',
  [MaterialId.OBSIDIAN_GLASS]: 'Obsidian-Glass',
  [MaterialId.CAVERN_POOL]: 'Cavern Pool',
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
  MaterialId.CALCITE_SPAR,
  MaterialId.RED_SANDSTONE,
];

export const EXTRUSIVE_MATERIALS: readonly MaterialIdValue[] = [
  MaterialId.ASHBASALT,
  MaterialId.FELSITE_ROCK,
  MaterialId.DARKGLASS,
  MaterialId.PUMICE_TUFF,
];

export const METAMORPHIC_MATERIALS: readonly MaterialIdValue[] = [
  MaterialId.QUARRY_SLATE,
  MaterialId.BANDED_GNEISS,
  MaterialId.VEINED_MARBLE,
  MaterialId.MICA_SCHIST,
  MaterialId.STARQUARTZ,
  MaterialId.SERPENTINE_STONE,
];

export const INTRUSIVE_MATERIALS: readonly MaterialIdValue[] = [
  MaterialId.SPECKLE_GRANITE,
  MaterialId.DARK_GABBRO,
  MaterialId.GRAY_DIORITE,
  MaterialId.RED_GRANITE,
];

export const FLUX_STONE_MATERIALS: readonly MaterialIdValue[] = [
  MaterialId.CHALKSTONE,
  MaterialId.WHITESTONE,
  MaterialId.DOLOSTONE,
  MaterialId.VEINED_MARBLE,
  MaterialId.CALCITE_SPAR,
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
  MaterialId.MALACHITE_ORE,
  MaterialId.REDHEMATITE_ORE,
  MaterialId.LEADGLANCE_ORE,
  MaterialId.ZINCSPAR_ORE,
  MaterialId.NICKELSPAR_ORE,
  MaterialId.STARVEIN_ORE,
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
  MaterialId.STONEHEART_CEDAR,
  MaterialId.BOG_WILLOW,
  MaterialId.ASHWOOD_TREE,
  MaterialId.DEEP_IRONWOOD,
  MaterialId.GLACIER_SPRUCE,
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
  // M6 Tile variants & stone details (59..78)
  GRASS_SURFACE_1: 59,
  GRASS_SURFACE_2: 60,
  GRASS_SURFACE_3: 61,
  SOIL_LOAM_1: 62,
  SOIL_LOAM_2: 63,
  SOIL_SILT_1: 64,
  SOIL_SILT_2: 65,
  STONE_FLOOR_SEDIMENTARY_1: 66,
  STONE_FLOOR_SEDIMENTARY_2: 67,
  STONE_FLOOR_SEDIMENTARY_3: 68,
  STONE_FLOOR_GRANITE_1: 69,
  STONE_FLOOR_GRANITE_2: 70,
  STONE_FLOOR_GRANITE_3: 71,
  STONE_WALL_SEDIMENTARY_1: 72,
  STONE_WALL_SEDIMENTARY_2: 73,
  STONE_WALL_GRANITE_1: 74,
  STONE_WALL_GRANITE_2: 75,
  STONE_SMOOTHED: 76,
  STONE_ENGRAVED: 77,
  CARVED_SLIT: 78,
  // M6 Distinct ores, fuel & gems (79..88)
  ORE_TIN: 79,
  ORE_SILVER: 80,
  ORE_STARVEIN: 81,
  COAL_VEIN: 82,
  GEM_RUBY: 83,
  GEM_EMERALD: 84,
  GEM_SKY: 85,
  GEM_AMBER: 86,
  GEM_ONYX: 87,
  GEM_DIAMOND: 88,
  // M6 Biome trees (89..102)
  TREE_BIRCH_TRUNK: 89,
  TREE_BIRCH_CANOPY: 90,
  TREE_PALM_TRUNK: 91,
  TREE_PALM_CANOPY: 92,
  TREE_WILLOW_TRUNK: 93,
  TREE_WILLOW_CANOPY: 94,
  TREE_MAPLE_TRUNK: 95,
  TREE_MAPLE_CANOPY: 96,
  TREE_CEDAR_TRUNK: 97,
  TREE_CEDAR_CANOPY: 98,
  TREE_SPRUCE_TRUNK: 99,
  TREE_SPRUCE_CANOPY: 100,
  TREE_IRONWOOD_TRUNK: 101,
  TREE_IRONWOOD_CANOPY: 102,
  // M6 Remaining 6 workshops 3x3 (103..156)
  WORKSHOP_ARTISAN_0: 103,
  WORKSHOP_BREWERY_0: 112,
  WORKSHOP_KITCHEN_0: 121,
  WORKSHOP_BUTCHER_0: 130,
  WORKSHOP_TANNERY_0: 139,
  WORKSHOP_SMITHY_0: 148,
  // M6 Furniture (157..165)
  FURNITURE_CHAIR: 157,
  FURNITURE_CHEST: 158,
  FURNITURE_CABINET: 159,
  FURNITURE_BURIAL_STONE: 160,
  FURNITURE_ARMOR_STAND: 161,
  FURNITURE_WEAPON_RACK: 162,
  FURNITURE_STATUE: 163,
  FURNITURE_ANVIL: 164,
  FURNITURE_INFIRMARY_TABLE: 165,
  // M6 Traps (166..168)
  TRAP_CAGE: 166,
  TRAP_SPIKE: 167,
  TRAP_STONEFALL: 168,
  // M6 4-stage crops (169..176)
  CROP_STAGE_0: 169,
  CROP_STAGE_1: 170,
  CROP_STAGE_2: 171,
  CROP_STAGE_3: 172,
  CROP_FUNGAL_0: 173,
  CROP_FUNGAL_1: 174,
  CROP_FUNGAL_2: 175,
  CROP_FUNGAL_3: 176,
  // v1.5 Cavern, reliefs, variants & cavern creatures (177..193)
  CAVERN_MOSS: 177,
  CAVERN_MOSS_1: 178,
  LANTERN_CAP: 179,
  SPORE_STALK: 180,
  GLOW_CRYSTAL: 181,
  OBSIDIAN_GLASS: 182,
  CAVERN_POOL: 183,
  CAVERN_STALAGMITE: 184,
  STONE_RELIEF: 185,
  GRASS_SURFACE_4: 186,
  STONE_FLOOR_CAVERN_1: 187,
  STONE_FLOOR_CAVERN_2: 188,
  CREATURE_CAVE_CRAWLER: 189,
  CREATURE_SPORE_BAT: 190,
  CREATURE_SILKMOTH: 191,
  CREATURE_STONE_STALKER: 192,
  CREATURE_DEEPSCALE_WYRM: 193,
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

export const LABOR_META: readonly LaborMeta[] = [
  {
    id: LaborId.MINING,
    key: 'mining',
    label: 'Mining',
    shortLabel: 'Mine',
    group: 'Extraction',
    skillId: SkillId.MINING,
    exclusiveTool: 'pick',
  },
  {
    id: LaborId.WOODCUTTING,
    key: 'woodcutting',
    label: 'Woodcutting',
    shortLabel: 'Chop',
    group: 'Extraction',
    skillId: SkillId.WOODCUTTING,
    exclusiveTool: 'broadaxe',
  },
  {
    id: LaborId.HUNTING,
    key: 'hunting',
    label: 'Hunting',
    shortLabel: 'Hunt',
    group: 'Extraction',
    skillId: SkillId.CROSSBOW_COMBAT,
    exclusiveTool: 'crossbow',
  },
  {
    id: LaborId.HERBALISM,
    key: 'herbalism',
    label: 'Herbalism',
    shortLabel: 'Herb',
    group: 'Extraction',
    skillId: SkillId.HERBALISM,
  },
  {
    id: LaborId.HAUL_HEAVY,
    key: 'haul_heavy',
    label: 'Hauling (Heavy/Stone/Wood)',
    shortLabel: 'HaulH',
    group: 'Logistics',
    skillId: null,
  },
  {
    id: LaborId.HAUL_GOODS,
    key: 'haul_goods',
    label: 'Hauling (Food/Goods)',
    shortLabel: 'HaulG',
    group: 'Logistics',
    skillId: null,
  },
  {
    id: LaborId.BURIAL_REFUSE,
    key: 'burial_refuse',
    label: 'Burial & Refuse',
    shortLabel: 'Refuse',
    group: 'Logistics',
    skillId: null,
  },
  {
    id: LaborId.CONSTRUCTION,
    key: 'construction',
    label: 'Construction',
    shortLabel: 'Build',
    group: 'Crafts & Build',
    skillId: SkillId.CONSTRUCTION,
  },
  {
    id: LaborId.CARPENTRY,
    key: 'carpentry',
    label: 'Carpentry',
    shortLabel: 'Wood',
    group: 'Crafts & Build',
    skillId: SkillId.CARPENTRY,
  },
  {
    id: LaborId.MASONRY,
    key: 'masonry',
    label: 'Masonry',
    shortLabel: 'Stone',
    group: 'Crafts & Build',
    skillId: SkillId.MASONRY,
  },
  {
    id: LaborId.CRAFTING,
    key: 'crafting',
    label: 'Crafting & Tailoring',
    shortLabel: 'Craft',
    group: 'Crafts & Build',
    skillId: SkillId.CRAFTING,
  },
  {
    id: LaborId.SMITHING,
    key: 'smithing',
    label: 'Smithing & Smelting',
    shortLabel: 'Smith',
    group: 'Crafts & Build',
    skillId: SkillId.SMITHING,
  },
  {
    id: LaborId.FARMING,
    key: 'farming',
    label: 'Farming',
    shortLabel: 'Farm',
    group: 'Sustenance',
    skillId: SkillId.FARMING,
  },
  {
    id: LaborId.BREWING,
    key: 'brewing',
    label: 'Brewing',
    shortLabel: 'Brew',
    group: 'Sustenance',
    skillId: SkillId.BREWING,
  },
  {
    id: LaborId.COOKING,
    key: 'cooking',
    label: 'Cooking',
    shortLabel: 'Cook',
    group: 'Sustenance',
    skillId: SkillId.COOKING,
  },
  {
    id: LaborId.BUTCHERY_TANNING,
    key: 'butchery_tanning',
    label: 'Butchering & Tanning',
    shortLabel: 'Butch',
    group: 'Sustenance',
    skillId: SkillId.BUTCHERING,
  },
  {
    id: LaborId.MEDICINE,
    key: 'medicine',
    label: 'Medical Care & Rescue',
    shortLabel: 'Med',
    group: 'Support',
    skillId: SkillId.MEDICINE,
  },
  {
    id: LaborId.STONE_DETAILING,
    key: 'stone_detailing',
    label: 'Stone Detailing',
    shortLabel: 'Detail',
    group: 'Support',
    skillId: SkillId.STONECUTTING,
  },
] as const;

export const OverlayFlag = {
  ITEM: 1 << 9,
  MIASMA: 1 << 10,
} as const;

/** Reserved overlay base IDs: 100..116 (designations), 120..132 (stockpiles), 140..149 (zones), 150..169 (crops), 170..177 (workshops), 178 (trade_post), 180..195 (furniture), 200..202 (traps), 210..219 (v2.0 zones). */
export const OVERLAY_DESIGNATION_BASE = 100;
export const OVERLAY_STOCKPILE_BASE = 120;
export const OVERLAY_ZONE_BASE = 140;
export const OVERLAY_CROP_BASE = 150;
export const OVERLAY_WORKSHOP_BASE = 170;
export const OVERLAY_TRADE_POST = 178;
export const OVERLAY_FURNITURE_BASE = 180;
export const OVERLAY_TRAP_BASE = 200;
export const OVERLAY_ZONE_V2_BASE = 210;

export function packOverlay(
  baseId: number,
  hasItem = false,
  hasMiasma = false,
  priority = 0
): number {
  return (
    (baseId & 0x01ff) |
    (hasItem ? OverlayFlag.ITEM : 0) |
    (hasMiasma ? OverlayFlag.MIASMA : 0) |
    ((priority & 0x07) << 11)
  );
}

export function unpackOverlayBase(v: number): number {
  return v & 0x01ff;
}

export function unpackOverlayPriority(v: number): number {
  return (v >>> 11) & 0x07;
}

// ---------------------------------------------------------------------------
// M4: Skills, Quality Tiers, Workshops, Furniture, Zones, Crops, Needs & Moods
// ---------------------------------------------------------------------------

export const SKILL_RANK_NAMES: readonly string[] = [
  'Dabbling',
  'Novice',
  'Adequate',
  'Competent',
  'Skilled',
  'Proficient',
  'Talented',
  'Adept',
  'Expert',
  'Professional',
  'Accomplished',
  'Great',
  'Master',
  'High Master',
  'Grand Master',
  'Legendary',
] as const;

export function xpForNextSkillRank(nextRank: number): number {
  return 400 + 100 * nextRank;
}

export const QUALITY_COMBAT_MULT: Record<ItemQualityValue, number> = {
  [ItemQuality.PLAIN]: 1.0,
  [ItemQuality.NEAT]: 1.2,
  [ItemQuality.FINE]: 1.4,
  [ItemQuality.SUPERIOR]: 1.6,
  [ItemQuality.EXQUISITE]: 1.8,
  [ItemQuality.MASTERCRAFT]: 2.0,
  [ItemQuality.RELIC]: 3.0,
};

export const QUALITY_VALUE_MULT: Record<ItemQualityValue, number> = {
  [ItemQuality.PLAIN]: 1.0,
  [ItemQuality.NEAT]: 1.1,
  [ItemQuality.FINE]: 1.2,
  [ItemQuality.SUPERIOR]: 1.33,
  [ItemQuality.EXQUISITE]: 1.5,
  [ItemQuality.MASTERCRAFT]: 2.0,
  [ItemQuality.RELIC]: 12.0,
};

export type WorkshopKind =
  | 'woodwright'
  | 'stonecutter'
  | 'artisan'
  | 'brewery'
  | 'kitchen'
  | 'butcher'
  | 'tannery'
  | 'smithy';

export const WORKSHOP_KINDS: readonly WorkshopKind[] = [
  'woodwright',
  'stonecutter',
  'artisan',
  'brewery',
  'kitchen',
  'butcher',
  'tannery',
  'smithy',
] as const;

export type FurnitureKind =
  | 'bunk'
  | 'table'
  | 'infirmary_table'
  | 'seat'
  | 'doorway'
  | 'chest'
  | 'cabinet'
  | 'burial_stone'
  | 'armor_pedestal'
  | 'weapon_rack'
  | 'statue'
  | 'anvil'
  | 'altar'
  | 'memorial_slab'
  | 'cell_cage';

export const FURNITURE_KINDS: readonly FurnitureKind[] = [
  'bunk',
  'table',
  'infirmary_table',
  'seat',
  'doorway',
  'chest',
  'cabinet',
  'burial_stone',
  'armor_pedestal',
  'weapon_rack',
  'statue',
  'anvil',
  'altar',
  'memorial_slab',
  'cell_cage',
] as const;

export interface FurnitureMeta {
  id: FurnitureKind;
  index: number;
  label: string;
  baseValue: number;
  blocksMovement: boolean;
  sleepDrainPerTick?: number;
  diningBonus?: number;
}

export const FURNITURE_META: Record<FurnitureKind, FurnitureMeta> = {
  bunk: {
    id: 'bunk',
    index: 0,
    label: 'Timber Bunk',
    baseValue: 20,
    blocksMovement: false,
    sleepDrainPerTick: 35,
  },
  table: {
    id: 'table',
    index: 1,
    label: 'Dining Table',
    baseValue: 20,
    blocksMovement: false,
    diningBonus: 15,
  },
  infirmary_table: {
    id: 'infirmary_table',
    index: 2,
    label: 'Infirmary Table',
    baseValue: 25,
    blocksMovement: false,
  },
  seat: {
    id: 'seat',
    index: 3,
    label: 'Carved Seat',
    baseValue: 15,
    blocksMovement: false,
    diningBonus: 10,
  },
  doorway: {
    id: 'doorway',
    index: 4,
    label: 'Doorway',
    baseValue: 15,
    blocksMovement: false,
  },
  chest: {
    id: 'chest',
    index: 5,
    label: 'Storage Chest',
    baseValue: 20,
    blocksMovement: false,
  },
  cabinet: {
    id: 'cabinet',
    index: 6,
    label: 'Gear Cabinet',
    baseValue: 20,
    blocksMovement: false,
  },
  burial_stone: {
    id: 'burial_stone',
    index: 7,
    label: 'Burial Stone',
    baseValue: 30,
    blocksMovement: true,
  },
  armor_pedestal: {
    id: 'armor_pedestal',
    index: 8,
    label: 'Armor Pedestal',
    baseValue: 25,
    blocksMovement: false,
  },
  weapon_rack: {
    id: 'weapon_rack',
    index: 9,
    label: 'Weapon Rack',
    baseValue: 25,
    blocksMovement: false,
  },
  statue: {
    id: 'statue',
    index: 10,
    label: 'Stone Statue',
    baseValue: 50,
    blocksMovement: true,
  },
  anvil: {
    id: 'anvil',
    index: 11,
    label: "Smith's Anvil",
    baseValue: 100,
    blocksMovement: true,
  },
  altar: {
    id: 'altar',
    index: 12,
    label: 'Devotional Altar',
    baseValue: 35,
    blocksMovement: true,
  },
  memorial_slab: {
    id: 'memorial_slab',
    index: 13,
    label: 'Memorial Slab',
    baseValue: 40,
    blocksMovement: true,
  },
  cell_cage: {
    id: 'cell_cage',
    index: 14,
    label: 'Stockade Cage',
    baseValue: 30,
    blocksMovement: true,
  },
};

export interface WorkshopBuildRequirement {
  kind: 'log' | 'boulder' | 'log_or_boulder' | 'anvil';
  count: number;
}

export interface WorkshopMeta {
  id: WorkshopKind;
  index: number;
  label: string;
  buildCost: readonly WorkshopBuildRequirement[];
  laborId: LaborIdValue;
  skillId: SkillIdValue;
  /** 9-element row-major 3x3 mask: true = passable, false = workbench/blocked. */
  passableMask: readonly boolean[];
  accentColor: number;
}

export const WORKSHOP_META: Record<WorkshopKind, WorkshopMeta> = {
  woodwright: {
    id: 'woodwright',
    index: 0,
    label: "Woodwright's Bench",
    buildCost: [{ kind: 'log', count: 1 }],
    laborId: LaborId.CARPENTRY,
    skillId: SkillId.CARPENTRY,
    passableMask: [true, true, true, true, false, true, true, true, true],
    accentColor: DB32.OCHRE_WOOD,
  },
  stonecutter: {
    id: 'stonecutter',
    index: 1,
    label: "Stonecutter's Yard",
    buildCost: [{ kind: 'boulder', count: 1 }],
    laborId: LaborId.MASONRY,
    skillId: SkillId.MASONRY,
    passableMask: [false, true, true, true, false, true, true, true, true],
    accentColor: DB32.STEEL_SILVER,
  },
  artisan: {
    id: 'artisan',
    index: 2,
    label: "Artisan's Bench",
    buildCost: [{ kind: 'log_or_boulder', count: 1 }],
    laborId: LaborId.CRAFTING,
    skillId: SkillId.CRAFTING,
    passableMask: [true, false, true, true, false, true, true, true, true],
    accentColor: DB32.ROYAL_VIOLET,
  },
  brewery: {
    id: 'brewery',
    index: 3,
    label: 'Brewery Vat',
    buildCost: [{ kind: 'log_or_boulder', count: 1 }],
    laborId: LaborId.BREWING,
    skillId: SkillId.BREWING,
    passableMask: [true, true, false, true, false, true, true, true, true],
    accentColor: DB32.AMBER_ORANGE,
  },
  kitchen: {
    id: 'kitchen',
    index: 4,
    label: 'Hearth Kitchen',
    buildCost: [{ kind: 'log_or_boulder', count: 1 }],
    laborId: LaborId.COOKING,
    skillId: SkillId.COOKING,
    passableMask: [false, false, true, true, false, true, true, true, true],
    accentColor: DB32.CORAL_RED,
  },
  butcher: {
    id: 'butcher',
    index: 5,
    label: "Butcher's Block",
    buildCost: [{ kind: 'log_or_boulder', count: 1 }],
    laborId: LaborId.BUTCHERY_TANNING,
    skillId: SkillId.BUTCHERING,
    passableMask: [true, true, true, true, false, false, true, true, true],
    accentColor: DB32.CRIMSON_RED,
  },
  tannery: {
    id: 'tannery',
    index: 6,
    label: "Currier's Tannery",
    buildCost: [{ kind: 'log_or_boulder', count: 1 }],
    laborId: LaborId.BUTCHERY_TANNING,
    skillId: SkillId.TANNING,
    passableMask: [true, true, true, false, false, true, true, true, true],
    accentColor: DB32.DARK_BARK,
  },
  smithy: {
    id: 'smithy',
    index: 7,
    label: 'Bloomery Smithy',
    buildCost: [
      { kind: 'anvil', count: 1 },
      { kind: 'log_or_boulder', count: 3 },
    ],
    laborId: LaborId.SMITHING,
    skillId: SkillId.SMITHING,
    passableMask: [false, false, false, true, false, true, true, true, true],
    accentColor: DB32.BRIGHT_GOLD,
  },
};

export interface WorkshopRecipeInput {
  label: string;
  itemKind?: ItemKindValue;
  count: number;
  materialTag?: string;
}

export interface WorkshopRecipeOutput {
  label: string;
  itemKind: ItemKindValue;
  category: StockpileCategoryValue;
  count: number;
  furnitureKind?: FurnitureKind;
  containerKind?: ContainerKindValue;
}

export interface WorkshopRecipe {
  id: string;
  workshopKind: WorkshopKind;
  label: string;
  inputs: readonly WorkshopRecipeInput[];
  outputs: readonly WorkshopRecipeOutput[];
  baseTicks: number;
  skillId: SkillIdValue;
  destroysSeeds?: boolean;
}

export const WORKSHOP_RECIPES: readonly WorkshopRecipe[] = [
  // Woodwright's Bench (Carpentry)
  {
    id: 'woodwright_bunk',
    workshopKind: 'woodwright',
    label: 'Timber Bunk',
    inputs: [{ label: 'Timber Log', itemKind: ItemKind.LOG, count: 1 }],
    outputs: [{ label: 'Timber Bunk', itemKind: ItemKind.FURNITURE, category: StockpileCategory.FURNITURE, count: 1, furnitureKind: 'bunk' }],
    baseTicks: 30,
    skillId: SkillId.CARPENTRY,
  },
  {
    id: 'woodwright_cask',
    workshopKind: 'woodwright',
    label: 'Storage Cask',
    inputs: [{ label: 'Timber Log', itemKind: ItemKind.LOG, count: 1 }],
    outputs: [{ label: 'Storage Cask', itemKind: ItemKind.CONTAINER, category: StockpileCategory.FURNITURE, count: 1, containerKind: ContainerKind.CASK }],
    baseTicks: 25,
    skillId: SkillId.CARPENTRY,
  },
  {
    id: 'woodwright_crate',
    workshopKind: 'woodwright',
    label: 'Goods Crate',
    inputs: [{ label: 'Timber Log', itemKind: ItemKind.LOG, count: 1 }],
    outputs: [{ label: 'Goods Crate', itemKind: ItemKind.CONTAINER, category: StockpileCategory.FURNITURE, count: 1, containerKind: ContainerKind.CRATE }],
    baseTicks: 25,
    skillId: SkillId.CARPENTRY,
  },
  {
    id: 'woodwright_table',
    workshopKind: 'woodwright',
    label: 'Dining Table',
    inputs: [{ label: 'Timber Log', itemKind: ItemKind.LOG, count: 1 }],
    outputs: [{ label: 'Dining Table', itemKind: ItemKind.FURNITURE, category: StockpileCategory.FURNITURE, count: 1, furnitureKind: 'table' }],
    baseTicks: 30,
    skillId: SkillId.CARPENTRY,
  },
  {
    id: 'woodwright_infirmary_table',
    workshopKind: 'woodwright',
    label: 'Infirmary Table',
    inputs: [{ label: 'Timber Log', itemKind: ItemKind.LOG, count: 1 }],
    outputs: [{ label: 'Infirmary Table', itemKind: ItemKind.FURNITURE, category: StockpileCategory.FURNITURE, count: 1, furnitureKind: 'infirmary_table' }],
    baseTicks: 35,
    skillId: SkillId.CARPENTRY,
  },
  {
    id: 'woodwright_seat',
    workshopKind: 'woodwright',
    label: 'Carved Seat',
    inputs: [{ label: 'Timber Log', itemKind: ItemKind.LOG, count: 1 }],
    outputs: [{ label: 'Carved Seat', itemKind: ItemKind.FURNITURE, category: StockpileCategory.FURNITURE, count: 1, furnitureKind: 'seat' }],
    baseTicks: 25,
    skillId: SkillId.CARPENTRY,
  },
  {
    id: 'woodwright_doorway',
    workshopKind: 'woodwright',
    label: 'Doorway',
    inputs: [{ label: 'Timber Log', itemKind: ItemKind.LOG, count: 1 }],
    outputs: [{ label: 'Doorway', itemKind: ItemKind.FURNITURE, category: StockpileCategory.FURNITURE, count: 1, furnitureKind: 'doorway' }],
    baseTicks: 25,
    skillId: SkillId.CARPENTRY,
  },
  {
    id: 'woodwright_chest',
    workshopKind: 'woodwright',
    label: 'Storage Chest',
    inputs: [{ label: 'Timber Log', itemKind: ItemKind.LOG, count: 1 }],
    outputs: [{ label: 'Storage Chest', itemKind: ItemKind.FURNITURE, category: StockpileCategory.FURNITURE, count: 1, furnitureKind: 'chest' }],
    baseTicks: 25,
    skillId: SkillId.CARPENTRY,
  },
  {
    id: 'woodwright_handcart',
    workshopKind: 'woodwright',
    label: 'Handcart',
    inputs: [{ label: 'Timber Log', itemKind: ItemKind.LOG, count: 1 }],
    outputs: [{ label: 'Handcart', itemKind: ItemKind.CONTAINER, category: StockpileCategory.FURNITURE, count: 1, containerKind: ContainerKind.HANDCART }],
    baseTicks: 35,
    skillId: SkillId.CARPENTRY,
  },
  {
    id: 'woodwright_ladder',
    workshopKind: 'woodwright',
    label: 'Step-Ladder',
    inputs: [{ label: 'Timber Log', itemKind: ItemKind.LOG, count: 1 }],
    outputs: [{ label: 'Step-Ladder', itemKind: ItemKind.TOOL, category: StockpileCategory.FINISHED_GOODS, count: 1 }],
    baseTicks: 25,
    skillId: SkillId.CARPENTRY,
  },
  {
    id: 'woodwright_shield',
    workshopKind: 'woodwright',
    label: 'Round Shield',
    inputs: [{ label: 'Timber Log', itemKind: ItemKind.LOG, count: 1 }],
    outputs: [{ label: 'Round Shield', itemKind: ItemKind.ARMOR, category: StockpileCategory.ARMOR, count: 1 }],
    baseTicks: 30,
    skillId: SkillId.CARPENTRY,
  },
  {
    id: 'woodwright_training_weapon',
    workshopKind: 'woodwright',
    label: 'Training Weapon',
    inputs: [{ label: 'Timber Log', itemKind: ItemKind.LOG, count: 1 }],
    outputs: [{ label: 'Training Weapon', itemKind: ItemKind.WEAPON, category: StockpileCategory.WEAPONS, count: 1 }],
    baseTicks: 25,
    skillId: SkillId.CARPENTRY,
  },
  {
    id: 'woodwright_crossbow',
    workshopKind: 'woodwright',
    label: 'Wooden Crossbow',
    inputs: [{ label: 'Timber Log', itemKind: ItemKind.LOG, count: 1 }],
    outputs: [{ label: 'Wooden Crossbow', itemKind: ItemKind.WEAPON, category: StockpileCategory.WEAPONS, count: 1 }],
    baseTicks: 35,
    skillId: SkillId.CARPENTRY,
  },
  {
    id: 'woodwright_splint',
    workshopKind: 'woodwright',
    label: 'Splint',
    inputs: [{ label: 'Timber Log', itemKind: ItemKind.LOG, count: 1 }],
    outputs: [{ label: 'Splint', itemKind: ItemKind.MEDICAL, category: StockpileCategory.FINISHED_GOODS, count: 1 }],
    baseTicks: 20,
    skillId: SkillId.CARPENTRY,
  },
  {
    id: 'woodwright_crutch',
    workshopKind: 'woodwright',
    label: 'Crutch',
    inputs: [{ label: 'Timber Log', itemKind: ItemKind.LOG, count: 1 }],
    outputs: [{ label: 'Crutch', itemKind: ItemKind.MEDICAL, category: StockpileCategory.FINISHED_GOODS, count: 1 }],
    baseTicks: 20,
    skillId: SkillId.CARPENTRY,
  },
  {
    id: 'woodwright_blocks',
    workshopKind: 'woodwright',
    label: 'Timber Blocks (4)',
    inputs: [{ label: 'Timber Log', itemKind: ItemKind.LOG, count: 1 }],
    outputs: [{ label: 'Timber Block', itemKind: ItemKind.BOULDER, category: StockpileCategory.BARS_BLOCKS, count: 4 }],
    baseTicks: 25,
    skillId: SkillId.CARPENTRY,
  },

  // Stonecutter's Yard (Masonry)
  {
    id: 'stonecutter_blocks',
    workshopKind: 'stonecutter',
    label: 'Dressed Blocks (4)',
    inputs: [{ label: 'Boulder', itemKind: ItemKind.BOULDER, count: 1 }],
    outputs: [{ label: 'Dressed Block', itemKind: ItemKind.BOULDER, category: StockpileCategory.BARS_BLOCKS, count: 4 }],
    baseTicks: 25,
    skillId: SkillId.MASONRY,
  },
  {
    id: 'stonecutter_doorway',
    workshopKind: 'stonecutter',
    label: 'Stone Doorway',
    inputs: [{ label: 'Boulder', itemKind: ItemKind.BOULDER, count: 1 }],
    outputs: [{ label: 'Doorway', itemKind: ItemKind.FURNITURE, category: StockpileCategory.FURNITURE, count: 1, furnitureKind: 'doorway' }],
    baseTicks: 30,
    skillId: SkillId.MASONRY,
  },
  {
    id: 'stonecutter_table',
    workshopKind: 'stonecutter',
    label: 'Stone Dining Table',
    inputs: [{ label: 'Boulder', itemKind: ItemKind.BOULDER, count: 1 }],
    outputs: [{ label: 'Dining Table', itemKind: ItemKind.FURNITURE, category: StockpileCategory.FURNITURE, count: 1, furnitureKind: 'table' }],
    baseTicks: 30,
    skillId: SkillId.MASONRY,
  },
  {
    id: 'stonecutter_infirmary_table',
    workshopKind: 'stonecutter',
    label: 'Stone Infirmary Table',
    inputs: [{ label: 'Boulder', itemKind: ItemKind.BOULDER, count: 1 }],
    outputs: [{ label: 'Infirmary Table', itemKind: ItemKind.FURNITURE, category: StockpileCategory.FURNITURE, count: 1, furnitureKind: 'infirmary_table' }],
    baseTicks: 35,
    skillId: SkillId.MASONRY,
  },
  {
    id: 'stonecutter_seat',
    workshopKind: 'stonecutter',
    label: 'Stone Carved Seat',
    inputs: [{ label: 'Boulder', itemKind: ItemKind.BOULDER, count: 1 }],
    outputs: [{ label: 'Carved Seat', itemKind: ItemKind.FURNITURE, category: StockpileCategory.FURNITURE, count: 1, furnitureKind: 'seat' }],
    baseTicks: 25,
    skillId: SkillId.MASONRY,
  },
  {
    id: 'stonecutter_chest',
    workshopKind: 'stonecutter',
    label: 'Stone Chest',
    inputs: [{ label: 'Boulder', itemKind: ItemKind.BOULDER, count: 1 }],
    outputs: [{ label: 'Storage Chest', itemKind: ItemKind.FURNITURE, category: StockpileCategory.FURNITURE, count: 1, furnitureKind: 'chest' }],
    baseTicks: 30,
    skillId: SkillId.MASONRY,
  },
  {
    id: 'stonecutter_cabinet',
    workshopKind: 'stonecutter',
    label: 'Gear Cabinet',
    inputs: [{ label: 'Boulder', itemKind: ItemKind.BOULDER, count: 1 }],
    outputs: [{ label: 'Gear Cabinet', itemKind: ItemKind.FURNITURE, category: StockpileCategory.FURNITURE, count: 1, furnitureKind: 'cabinet' }],
    baseTicks: 30,
    skillId: SkillId.MASONRY,
  },
  {
    id: 'stonecutter_burial_stone',
    workshopKind: 'stonecutter',
    label: 'Burial Stone',
    inputs: [{ label: 'Boulder', itemKind: ItemKind.BOULDER, count: 1 }],
    outputs: [{ label: 'Burial Stone', itemKind: ItemKind.FURNITURE, category: StockpileCategory.FURNITURE, count: 1, furnitureKind: 'burial_stone' }],
    baseTicks: 35,
    skillId: SkillId.MASONRY,
  },
  {
    id: 'stonecutter_armor_pedestal',
    workshopKind: 'stonecutter',
    label: 'Armor Pedestal',
    inputs: [{ label: 'Boulder', itemKind: ItemKind.BOULDER, count: 1 }],
    outputs: [{ label: 'Armor Pedestal', itemKind: ItemKind.FURNITURE, category: StockpileCategory.FURNITURE, count: 1, furnitureKind: 'armor_pedestal' }],
    baseTicks: 30,
    skillId: SkillId.MASONRY,
  },
  {
    id: 'stonecutter_weapon_rack',
    workshopKind: 'stonecutter',
    label: 'Weapon Rack',
    inputs: [{ label: 'Boulder', itemKind: ItemKind.BOULDER, count: 1 }],
    outputs: [{ label: 'Weapon Rack', itemKind: ItemKind.FURNITURE, category: StockpileCategory.FURNITURE, count: 1, furnitureKind: 'weapon_rack' }],
    baseTicks: 30,
    skillId: SkillId.MASONRY,
  },
  {
    id: 'stonecutter_statue',
    workshopKind: 'stonecutter',
    label: 'Stone Statue',
    inputs: [{ label: 'Boulder', itemKind: ItemKind.BOULDER, count: 1 }],
    outputs: [{ label: 'Stone Statue', itemKind: ItemKind.FURNITURE, category: StockpileCategory.FURNITURE, count: 1, furnitureKind: 'statue' }],
    baseTicks: 45,
    skillId: SkillId.MASONRY,
  },
  {
    id: 'stonecutter_altar',
    workshopKind: 'stonecutter',
    label: 'Devotional Altar',
    inputs: [{ label: 'Boulder', itemKind: ItemKind.BOULDER, count: 1 }],
    outputs: [{ label: 'Devotional Altar', itemKind: ItemKind.FURNITURE, category: StockpileCategory.FURNITURE, count: 1, furnitureKind: 'altar' }],
    baseTicks: 35,
    skillId: SkillId.MASONRY,
  },
  {
    id: 'stonecutter_memorial_slab',
    workshopKind: 'stonecutter',
    label: 'Memorial Slab',
    inputs: [{ label: 'Boulder', itemKind: ItemKind.BOULDER, count: 1 }],
    outputs: [{ label: 'Memorial Slab', itemKind: ItemKind.FURNITURE, category: StockpileCategory.FURNITURE, count: 1, furnitureKind: 'memorial_slab' }],
    baseTicks: 40,
    skillId: SkillId.MASONRY,
  },

  // Artisan's Bench (Crafting & Tailoring)
  {
    id: 'artisan_trinket',
    workshopKind: 'artisan',
    label: 'Carved Trinket',
    inputs: [{ label: 'Log or Boulder', count: 1, materialTag: 'craft_raw' }],
    outputs: [{ label: 'Carved Trinket', itemKind: ItemKind.TOOL, category: StockpileCategory.FINISHED_GOODS, count: 1 }],
    baseTicks: 25,
    skillId: SkillId.CRAFTING,
  },
  {
    id: 'artisan_mug',
    workshopKind: 'artisan',
    label: 'Carved Mug',
    inputs: [{ label: 'Log or Boulder', count: 1, materialTag: 'craft_raw' }],
    outputs: [{ label: 'Carved Mug', itemKind: ItemKind.TOOL, category: StockpileCategory.FINISHED_GOODS, count: 1 }],
    baseTicks: 25,
    skillId: SkillId.CRAFTING,
  },
  {
    id: 'artisan_figurine',
    workshopKind: 'artisan',
    label: 'Figurine',
    inputs: [{ label: 'Log or Boulder', count: 1, materialTag: 'craft_raw' }],
    outputs: [{ label: 'Figurine', itemKind: ItemKind.TOOL, category: StockpileCategory.FINISHED_GOODS, count: 1 }],
    baseTicks: 30,
    skillId: SkillId.CRAFTING,
  },
  {
    id: 'artisan_stone_vat',
    workshopKind: 'artisan',
    label: 'Stone Vat',
    inputs: [{ label: 'Boulder', itemKind: ItemKind.BOULDER, count: 1 }],
    outputs: [{ label: 'Stone Vat', itemKind: ItemKind.CONTAINER, category: StockpileCategory.FURNITURE, count: 1, containerKind: ContainerKind.VAT }],
    baseTicks: 30,
    skillId: SkillId.CRAFTING,
  },
  {
    id: 'artisan_wooden_bolts',
    workshopKind: 'artisan',
    label: 'Wooden Bolts (10)',
    inputs: [{ label: 'Timber Log', itemKind: ItemKind.LOG, count: 1 }],
    outputs: [{ label: 'Wooden Bolt', itemKind: ItemKind.AMMO, category: StockpileCategory.AMMO, count: 10 }],
    baseTicks: 25,
    skillId: SkillId.CRAFTING,
  },
  {
    id: 'artisan_bone_helm',
    workshopKind: 'artisan',
    label: 'Bone Helm',
    inputs: [{ label: 'Bone', count: 1, materialTag: 'bone' }],
    outputs: [{ label: 'Bone Helm', itemKind: ItemKind.ARMOR, category: StockpileCategory.ARMOR, count: 1 }],
    baseTicks: 30,
    skillId: SkillId.CRAFTING,
  },
  {
    id: 'artisan_process_fiber',
    workshopKind: 'artisan',
    label: 'Process Fiber',
    inputs: [{ label: 'Spindlewort or Flaxreed', itemKind: ItemKind.FOOD, count: 1, materialTag: 'fiber_crop' }],
    outputs: [{ label: 'Spool of Thread', itemKind: ItemKind.THREAD, category: StockpileCategory.CLOTH_THREAD, count: 1 }],
    baseTicks: 20,
    skillId: SkillId.CRAFTING,
  },
  {
    id: 'artisan_weave_cloth',
    workshopKind: 'artisan',
    label: 'Weave Cloth',
    inputs: [{ label: 'Spool of Thread', itemKind: ItemKind.THREAD, count: 1 }],
    outputs: [{ label: 'Woven Cloth', itemKind: ItemKind.CLOTH, category: StockpileCategory.CLOTH_THREAD, count: 1 }],
    baseTicks: 25,
    skillId: SkillId.CRAFTING,
  },
  {
    id: 'artisan_dye_cloth',
    workshopKind: 'artisan',
    label: 'Dye Cloth',
    inputs: [
      { label: 'Woven Cloth', itemKind: ItemKind.CLOTH, count: 1 },
      { label: 'Plant Dye', count: 1, materialTag: 'dye' },
    ],
    outputs: [{ label: 'Dyed Cloth', itemKind: ItemKind.CLOTH, category: StockpileCategory.CLOTH_THREAD, count: 1 }],
    baseTicks: 25,
    skillId: SkillId.CRAFTING,
  },
  {
    id: 'artisan_sew_tunic',
    workshopKind: 'artisan',
    label: 'Sew Padded Tunic',
    inputs: [{ label: 'Woven Cloth', itemKind: ItemKind.CLOTH, count: 1 }],
    outputs: [{ label: 'Padded Tunic', itemKind: ItemKind.ARMOR, category: StockpileCategory.ARMOR, count: 1 }],
    baseTicks: 30,
    skillId: SkillId.CRAFTING,
  },
  {
    id: 'artisan_sew_trousers',
    workshopKind: 'artisan',
    label: 'Sew Trousers',
    inputs: [{ label: 'Woven Cloth', itemKind: ItemKind.CLOTH, count: 1 }],
    outputs: [{ label: 'Trousers', itemKind: ItemKind.ARMOR, category: StockpileCategory.ARMOR, count: 1 }],
    baseTicks: 25,
    skillId: SkillId.CRAFTING,
  },
  {
    id: 'artisan_sew_boots',
    workshopKind: 'artisan',
    label: 'Sew Boots',
    inputs: [{ label: 'Woven Cloth', itemKind: ItemKind.CLOTH, count: 1 }],
    outputs: [{ label: 'Cloth Boots', itemKind: ItemKind.ARMOR, category: StockpileCategory.ARMOR, count: 1 }],
    baseTicks: 25,
    skillId: SkillId.CRAFTING,
  },
  {
    id: 'artisan_sew_sack',
    workshopKind: 'artisan',
    label: 'Sew Woven Sack',
    inputs: [{ label: 'Woven Cloth', itemKind: ItemKind.CLOTH, count: 1 }],
    outputs: [{ label: 'Woven Sack', itemKind: ItemKind.CONTAINER, category: StockpileCategory.FURNITURE, count: 1, containerKind: ContainerKind.SACK }],
    baseTicks: 20,
    skillId: SkillId.CRAFTING,
  },
  {
    id: 'artisan_cut_gem',
    workshopKind: 'artisan',
    label: 'Cut Rough Gem',
    inputs: [{ label: 'Rough Gem', itemKind: ItemKind.GEM, count: 1 }],
    outputs: [{ label: 'Cut Gem', itemKind: ItemKind.GEM, category: StockpileCategory.GEMS, count: 1 }],
    baseTicks: 30,
    skillId: SkillId.CRAFTING,
  },
  {
    id: 'artisan_encrust_item',
    workshopKind: 'artisan',
    label: 'Encrust Item',
    inputs: [
      { label: 'Cut Gem', itemKind: ItemKind.GEM, count: 1 },
      { label: 'Finished Good', count: 1, materialTag: 'finished_good' },
    ],
    outputs: [{ label: 'Gem-Encrusted Good', itemKind: ItemKind.TOOL, category: StockpileCategory.FINISHED_GOODS, count: 1 }],
    baseTicks: 35,
    skillId: SkillId.CRAFTING,
  },

  // Brewery Vat (Brewing)
  {
    id: 'brewery_brew_drink',
    workshopKind: 'brewery',
    label: 'Brew Drink from Crop',
    inputs: [
      { label: 'Brewable Crop', itemKind: ItemKind.FOOD, count: 1, materialTag: 'brewable_crop' },
      { label: 'Empty Cask or Vat', itemKind: ItemKind.CONTAINER, count: 1 },
    ],
    outputs: [{ label: 'Brewed Drink', itemKind: ItemKind.DRINK, category: StockpileCategory.FOOD, count: 5 }],
    baseTicks: 30,
    skillId: SkillId.BREWING,
    destroysSeeds: false,
  },

  // Hearth Kitchen (Cooking & Milling)
  {
    id: 'kitchen_mill_plant',
    workshopKind: 'kitchen',
    label: 'Mill Crop / Dye Plant',
    inputs: [{ label: 'Millable Crop', itemKind: ItemKind.FOOD, count: 1, materialTag: 'millable_crop' }],
    outputs: [{ label: 'Milled Flour / Dye', itemKind: ItemKind.FOOD, category: StockpileCategory.FOOD, count: 1 }],
    baseTicks: 20,
    skillId: SkillId.COOKING,
    destroysSeeds: false,
  },
  {
    id: 'kitchen_prepare_greens',
    workshopKind: 'kitchen',
    label: 'Prepare Greens / Syrup',
    inputs: [{ label: 'Stonefern or Honeybulb', itemKind: ItemKind.FOOD, count: 1, materialTag: 'prep_crop' }],
    outputs: [{ label: 'Prepared Greens / Syrup', itemKind: ItemKind.FOOD, category: StockpileCategory.FOOD, count: 1 }],
    baseTicks: 20,
    skillId: SkillId.COOKING,
    destroysSeeds: false,
  },
  {
    id: 'kitchen_simple_ration',
    workshopKind: 'kitchen',
    label: 'Cook Simple Ration (10)',
    inputs: [{ label: 'Food Stack', itemKind: ItemKind.FOOD, count: 2 }],
    outputs: [{ label: 'Simple Ration', itemKind: ItemKind.FOOD, category: StockpileCategory.FOOD, count: 10 }],
    baseTicks: 25,
    skillId: SkillId.COOKING,
    destroysSeeds: true,
  },
  {
    id: 'kitchen_hearty_stew',
    workshopKind: 'kitchen',
    label: 'Cook Hearty Stew (15)',
    inputs: [{ label: 'Food Stack', itemKind: ItemKind.FOOD, count: 3 }],
    outputs: [{ label: 'Hearty Stew', itemKind: ItemKind.FOOD, category: StockpileCategory.FOOD, count: 15 }],
    baseTicks: 35,
    skillId: SkillId.COOKING,
    destroysSeeds: true,
  },
  {
    id: 'kitchen_feast_platter',
    workshopKind: 'kitchen',
    label: 'Cook Feast Platter (20)',
    inputs: [{ label: 'Food Stack', itemKind: ItemKind.FOOD, count: 4 }],
    outputs: [{ label: 'Feast Platter', itemKind: ItemKind.FOOD, category: StockpileCategory.FOOD, count: 20 }],
    baseTicks: 45,
    skillId: SkillId.COOKING,
    destroysSeeds: true,
  },

  // Butcher's Block (Butchering)
  {
    id: 'butcher_carcass',
    workshopKind: 'butcher',
    label: 'Butcher Carcass',
    inputs: [{ label: 'Animal Carcass', itemKind: ItemKind.CORPSE, count: 1 }],
    outputs: [
      { label: 'Butchered Meat', itemKind: ItemKind.FOOD, category: StockpileCategory.FOOD, count: 4 },
      { label: 'Raw Hide', itemKind: ItemKind.LEATHER, category: StockpileCategory.LEATHER, count: 1 },
    ],
    baseTicks: 35,
    skillId: SkillId.BUTCHERING,
  },

  // Currier's Tannery (Tanning)
  {
    id: 'tannery_cure_hide',
    workshopKind: 'tannery',
    label: 'Cure Raw Hide',
    inputs: [{ label: 'Raw Hide', itemKind: ItemKind.LEATHER, count: 1, materialTag: 'raw_hide' }],
    outputs: [{ label: 'Tanned Hide', itemKind: ItemKind.LEATHER, category: StockpileCategory.LEATHER, count: 1 }],
    baseTicks: 30,
    skillId: SkillId.TANNING,
  },
  {
    id: 'tannery_leather_jerkin',
    workshopKind: 'tannery',
    label: 'Leather Jerkin',
    inputs: [{ label: 'Tanned Hide', itemKind: ItemKind.LEATHER, count: 1 }],
    outputs: [{ label: 'Leather Jerkin', itemKind: ItemKind.ARMOR, category: StockpileCategory.ARMOR, count: 1 }],
    baseTicks: 30,
    skillId: SkillId.TANNING,
  },
  {
    id: 'tannery_leather_leggings',
    workshopKind: 'tannery',
    label: 'Leather Leggings',
    inputs: [{ label: 'Tanned Hide', itemKind: ItemKind.LEATHER, count: 1 }],
    outputs: [{ label: 'Leather Leggings', itemKind: ItemKind.ARMOR, category: StockpileCategory.ARMOR, count: 1 }],
    baseTicks: 30,
    skillId: SkillId.TANNING,
  },
  {
    id: 'tannery_leather_cap',
    workshopKind: 'tannery',
    label: 'Leather Cap',
    inputs: [{ label: 'Tanned Hide', itemKind: ItemKind.LEATHER, count: 1 }],
    outputs: [{ label: 'Leather Cap', itemKind: ItemKind.ARMOR, category: StockpileCategory.ARMOR, count: 1 }],
    baseTicks: 25,
    skillId: SkillId.TANNING,
  },
  {
    id: 'tannery_leather_boots',
    workshopKind: 'tannery',
    label: 'Leather Boots',
    inputs: [{ label: 'Tanned Hide', itemKind: ItemKind.LEATHER, count: 1 }],
    outputs: [{ label: 'Leather Boots', itemKind: ItemKind.ARMOR, category: StockpileCategory.ARMOR, count: 1 }],
    baseTicks: 25,
    skillId: SkillId.TANNING,
  },
  {
    id: 'tannery_leather_quiver',
    workshopKind: 'tannery',
    label: 'Leather Quiver',
    inputs: [{ label: 'Tanned Hide', itemKind: ItemKind.LEATHER, count: 1 }],
    outputs: [{ label: 'Leather Quiver', itemKind: ItemKind.ARMOR, category: StockpileCategory.ARMOR, count: 1 }],
    baseTicks: 25,
    skillId: SkillId.TANNING,
  },
  {
    id: 'tannery_leather_flask',
    workshopKind: 'tannery',
    label: 'Leather Flask',
    inputs: [{ label: 'Tanned Hide', itemKind: ItemKind.LEATHER, count: 1 }],
    outputs: [{ label: 'Leather Flask', itemKind: ItemKind.TOOL, category: StockpileCategory.FINISHED_GOODS, count: 1 }],
    baseTicks: 20,
    skillId: SkillId.TANNING,
  },

  // Bloomery Smithy (Smithing & Smelting - Fuel-fired, zero magma)
  {
    id: 'smithy_burn_charcoal',
    workshopKind: 'smithy',
    label: 'Burn Charcoal (2 Fuel)',
    inputs: [{ label: 'Timber Log', itemKind: ItemKind.LOG, count: 1 }],
    outputs: [{ label: 'Charcoal Fuel', itemKind: ItemKind.FUEL, category: StockpileCategory.BARS_BLOCKS, count: 2 }],
    baseTicks: 25,
    skillId: SkillId.SMITHING,
  },
  {
    id: 'smithy_refine_coke',
    workshopKind: 'smithy',
    label: 'Refine Coke (3 Fuel)',
    inputs: [
      { label: 'Coal or Lignite', itemKind: ItemKind.FUEL, count: 1, materialTag: 'raw_coal' },
      { label: 'Fuel', itemKind: ItemKind.FUEL, count: 1 },
    ],
    outputs: [{ label: 'Refined Coke', itemKind: ItemKind.FUEL, category: StockpileCategory.BARS_BLOCKS, count: 3 }],
    baseTicks: 25,
    skillId: SkillId.SMITHING,
  },
  {
    id: 'smithy_smelt_ore',
    workshopKind: 'smithy',
    label: 'Smelt Ore (4 Ingots)',
    inputs: [
      { label: 'Metal Ore', itemKind: ItemKind.ORE, count: 1 },
      { label: 'Fuel', itemKind: ItemKind.FUEL, count: 1 },
    ],
    outputs: [{ label: 'Metal Ingot', itemKind: ItemKind.BOULDER, category: StockpileCategory.BARS_BLOCKS, count: 4 }],
    baseTicks: 30,
    skillId: SkillId.SMITHING,
  },
  {
    id: 'smithy_alloy_bronze',
    workshopKind: 'smithy',
    label: 'Alloy Cast Bronze (8 Ingots)',
    inputs: [
      { label: 'Verdigris Ore', itemKind: ItemKind.ORE, count: 1, materialTag: 'copper_ore' },
      { label: 'Tinstone Ore', itemKind: ItemKind.ORE, count: 1, materialTag: 'tin_ore' },
      { label: 'Fuel', itemKind: ItemKind.FUEL, count: 1 },
    ],
    outputs: [{ label: 'Cast Bronze Ingot', itemKind: ItemKind.BOULDER, category: StockpileCategory.BARS_BLOCKS, count: 8 }],
    baseTicks: 35,
    skillId: SkillId.SMITHING,
  },
  {
    id: 'smithy_smelt_steel',
    workshopKind: 'smithy',
    label: 'Smelt Hardened Steel (2 Ingots)',
    inputs: [
      { label: 'Forged Iron Ingot', count: 1, materialTag: 'iron_ingot' },
      { label: 'Flux Stone', itemKind: ItemKind.BOULDER, count: 1, materialTag: 'flux_stone' },
      { label: 'Fuel', itemKind: ItemKind.FUEL, count: 2 },
    ],
    outputs: [{ label: 'Hardened Steel Ingot', itemKind: ItemKind.BOULDER, category: StockpileCategory.BARS_BLOCKS, count: 2 }],
    baseTicks: 40,
    skillId: SkillId.SMITHING,
  },
  {
    id: 'smithy_forge_pick',
    workshopKind: 'smithy',
    label: 'Forge Mining Pick',
    inputs: [
      { label: 'Metal Ingot', count: 1, materialTag: 'metal_ingot' },
      { label: 'Fuel', itemKind: ItemKind.FUEL, count: 1 },
    ],
    outputs: [{ label: 'Mining Pick', itemKind: ItemKind.TOOL, category: StockpileCategory.WEAPONS, count: 1 }],
    baseTicks: 35,
    skillId: SkillId.SMITHING,
  },
  {
    id: 'smithy_forge_broadaxe',
    workshopKind: 'smithy',
    label: 'Forge Broadaxe',
    inputs: [
      { label: 'Metal Ingot', count: 1, materialTag: 'metal_ingot' },
      { label: 'Fuel', itemKind: ItemKind.FUEL, count: 1 },
    ],
    outputs: [{ label: 'Broadaxe', itemKind: ItemKind.WEAPON, category: StockpileCategory.WEAPONS, count: 1 }],
    baseTicks: 35,
    skillId: SkillId.SMITHING,
  },
  {
    id: 'smithy_forge_shortsword',
    workshopKind: 'smithy',
    label: 'Forge Shortsword',
    inputs: [
      { label: 'Metal Ingot', count: 1, materialTag: 'metal_ingot' },
      { label: 'Fuel', itemKind: ItemKind.FUEL, count: 1 },
    ],
    outputs: [{ label: 'Shortsword', itemKind: ItemKind.WEAPON, category: StockpileCategory.WEAPONS, count: 1 }],
    baseTicks: 35,
    skillId: SkillId.SMITHING,
  },
  {
    id: 'smithy_forge_cuirass',
    workshopKind: 'smithy',
    label: 'Forge Plate Cuirass',
    inputs: [
      { label: 'Metal Ingot', count: 3, materialTag: 'metal_ingot' },
      { label: 'Fuel', itemKind: ItemKind.FUEL, count: 1 },
    ],
    outputs: [{ label: 'Plate Cuirass', itemKind: ItemKind.ARMOR, category: StockpileCategory.ARMOR, count: 1 }],
    baseTicks: 45,
    skillId: SkillId.SMITHING,
  },
  {
    id: 'smithy_forge_anvil',
    workshopKind: 'smithy',
    label: "Forge Smith's Anvil",
    inputs: [
      { label: 'Metal Ingot', count: 3, materialTag: 'metal_ingot' },
      { label: 'Fuel', itemKind: ItemKind.FUEL, count: 1 },
    ],
    outputs: [{ label: "Smith's Anvil", itemKind: ItemKind.FURNITURE, category: StockpileCategory.FURNITURE, count: 1, furnitureKind: 'anvil' }],
    baseTicks: 50,
    skillId: SkillId.SMITHING,
  },
  {
    id: 'smithy_cell_cage',
    workshopKind: 'smithy',
    label: 'Forge Stockade Cage',
    inputs: [
      { label: 'Metal Ingot', count: 1, materialTag: 'metal_ingot' },
      { label: 'Fuel', itemKind: ItemKind.FUEL, count: 1 },
    ],
    outputs: [{ label: 'Stockade Cage', itemKind: ItemKind.FURNITURE, category: StockpileCategory.FURNITURE, count: 1, furnitureKind: 'cell_cage' }],
    baseTicks: 35,
    skillId: SkillId.SMITHING,
  },
];

export type ZoneKind =
  | 'bedroom'
  | 'dormitory'
  | 'dining_hall'
  | 'meeting_hall'
  | 'barracks'
  | 'infirmary'
  | 'tomb'
  | 'gather_zone'
  | 'safe_zone'
  | 'farm_plot'
  | 'tavern'
  | 'temple'
  | 'guildhall'
  | 'office'
  | 'guardroom';

export const ZONE_KINDS: readonly ZoneKind[] = [
  'bedroom',
  'dormitory',
  'dining_hall',
  'meeting_hall',
  'barracks',
  'infirmary',
  'tomb',
  'gather_zone',
  'safe_zone',
  'farm_plot',
  'tavern',
  'temple',
  'guildhall',
  'office',
  'guardroom',
] as const;

export const ZONE_LABELS: Record<ZoneKind, string> = {
  bedroom: 'Bedroom',
  dormitory: 'Dormitory',
  dining_hall: 'Dining Hall',
  meeting_hall: 'Meeting Hall',
  barracks: 'Barracks',
  infirmary: 'Infirmary',
  tomb: 'Tomb',
  gather_zone: 'Gather Zone',
  safe_zone: 'Safe Zone',
  farm_plot: 'Farm Plot',
  tavern: 'Tavern',
  temple: 'Temple',
  guildhall: 'Guildhall',
  office: 'Office',
  guardroom: 'Guardroom',
};

export type RoomGradeName =
  | 'Sparse'
  | 'Plain'
  | 'Modest'
  | 'Tidy'
  | 'Fine'
  | 'Grand'
  | 'Splendid'
  | 'Magnificent';

export const ROOM_GRADE_THRESHOLDS: readonly { minScore: number; grade: RoomGradeName }[] = [
  { minScore: 0, grade: 'Sparse' },
  { minScore: 50, grade: 'Plain' },
  { minScore: 100, grade: 'Modest' },
  { minScore: 250, grade: 'Tidy' },
  { minScore: 500, grade: 'Fine' },
  { minScore: 1000, grade: 'Grand' },
  { minScore: 2000, grade: 'Splendid' },
  { minScore: 5000, grade: 'Magnificent' },
] as const;

export function getRoomGrade(score: number): RoomGradeName {
  let grade: RoomGradeName = 'Sparse';
  for (const entry of ROOM_GRADE_THRESHOLDS) {
    if (score >= entry.minScore) {
      grade = entry.grade;
    }
  }
  return grade;
}

export type SeasonName = (typeof SEASON_NAMES)[number];
export type CropLight = 'subterranean' | 'surface';

export type CropId =
  | 'glowcap'
  | 'spindlewort'
  | 'cavern_rye'
  | 'honeybulb'
  | 'stonefern'
  | 'indigocap'
  | 'crimsonberry'
  | 'goldstalk'
  | 'flaxreed'
  | 'bitterroot'
  | 'sunplum'
  | 'saffronpetal';

export const CROP_IDS: readonly CropId[] = [
  'glowcap',
  'spindlewort',
  'cavern_rye',
  'honeybulb',
  'stonefern',
  'indigocap',
  'crimsonberry',
  'goldstalk',
  'flaxreed',
  'bitterroot',
  'sunplum',
  'saffronpetal',
] as const;

export interface CropMeta {
  id: CropId;
  index: number;
  label: string;
  light: CropLight;
  seasons: readonly SeasonName[];
  growDays: 25 | 42;
  growTicks: 3000 | 5040;
  edibleRaw: boolean;
  brewable: boolean;
  cookableDefault: boolean;
  seedLabel: string;
  drinkLabel?: string;
}

export const CROP_META: Record<CropId, CropMeta> = {
  glowcap: {
    id: 'glowcap',
    index: 0,
    label: 'Glowcap',
    light: 'subterranean',
    seasons: ['Spring', 'Summer', 'Autumn', 'Winter'],
    growDays: 25,
    growTicks: 3000,
    edibleRaw: true,
    brewable: true,
    cookableDefault: false,
    seedLabel: 'Glowcap Spores',
    drinkLabel: 'Glowcap Ale',
  },
  spindlewort: {
    id: 'spindlewort',
    index: 1,
    label: 'Spindlewort',
    light: 'subterranean',
    seasons: ['Summer', 'Autumn'],
    growDays: 25,
    growTicks: 3000,
    edibleRaw: false,
    brewable: true,
    cookableDefault: false,
    seedLabel: 'Spindle Seeds',
    drinkLabel: 'Spindle Draught',
  },
  cavern_rye: {
    id: 'cavern_rye',
    index: 2,
    label: 'Cavern Rye',
    light: 'subterranean',
    seasons: ['Summer', 'Autumn'],
    growDays: 42,
    growTicks: 5040,
    edibleRaw: false,
    brewable: true,
    cookableDefault: true,
    seedLabel: 'Rye Seeds',
    drinkLabel: 'Deepmalt Beer',
  },
  honeybulb: {
    id: 'honeybulb',
    index: 3,
    label: 'Honeybulb',
    light: 'subterranean',
    seasons: ['Spring', 'Summer'],
    growDays: 42,
    growTicks: 5040,
    edibleRaw: false,
    brewable: true,
    cookableDefault: true,
    seedLabel: 'Honeybulb Seeds',
    drinkLabel: 'Amber Rum',
  },
  stonefern: {
    id: 'stonefern',
    index: 4,
    label: 'Stonefern',
    light: 'subterranean',
    seasons: ['Spring', 'Summer', 'Autumn', 'Winter'],
    growDays: 42,
    growTicks: 5040,
    edibleRaw: false,
    brewable: false,
    cookableDefault: true,
    seedLabel: 'Stonefern Seeds',
  },
  indigocap: {
    id: 'indigocap',
    index: 5,
    label: 'Indigocap',
    light: 'subterranean',
    seasons: ['Spring', 'Summer', 'Autumn', 'Winter'],
    growDays: 42,
    growTicks: 5040,
    edibleRaw: false,
    brewable: false,
    cookableDefault: false,
    seedLabel: 'Indigocap Spores',
  },
  crimsonberry: {
    id: 'crimsonberry',
    index: 6,
    label: 'Crimsonberry',
    light: 'surface',
    seasons: ['Spring', 'Summer', 'Autumn', 'Winter'],
    growDays: 25,
    growTicks: 3000,
    edibleRaw: true,
    brewable: true,
    cookableDefault: true,
    seedLabel: 'Crimsonberry Seeds',
    drinkLabel: 'Crimson Wine',
  },
  goldstalk: {
    id: 'goldstalk',
    index: 7,
    label: 'Goldstalk',
    light: 'surface',
    seasons: ['Spring', 'Summer', 'Autumn', 'Winter'],
    growDays: 25,
    growTicks: 3000,
    edibleRaw: false,
    brewable: true,
    cookableDefault: true,
    seedLabel: 'Goldstalk Seeds',
    drinkLabel: 'Meadow Beer',
  },
  flaxreed: {
    id: 'flaxreed',
    index: 8,
    label: 'Flaxreed',
    light: 'surface',
    seasons: ['Spring', 'Summer'],
    growDays: 25,
    growTicks: 3000,
    edibleRaw: false,
    brewable: false,
    cookableDefault: false,
    seedLabel: 'Flaxreed Seeds',
  },
  bitterroot: {
    id: 'bitterroot',
    index: 9,
    label: 'Bitterroot',
    light: 'surface',
    seasons: ['Spring', 'Autumn'],
    growDays: 25,
    growTicks: 3000,
    edibleRaw: true,
    brewable: true,
    cookableDefault: true,
    seedLabel: 'Bitterroot Seeds',
    drinkLabel: 'Rootshine',
  },
  sunplum: {
    id: 'sunplum',
    index: 10,
    label: 'Sunplum',
    light: 'surface',
    seasons: ['Summer', 'Autumn'],
    growDays: 25,
    growTicks: 3000,
    edibleRaw: true,
    brewable: true,
    cookableDefault: true,
    seedLabel: 'Sunplum Seeds',
    drinkLabel: 'Sunplum Cider',
  },
  saffronpetal: {
    id: 'saffronpetal',
    index: 11,
    label: 'Saffronpetal',
    light: 'surface',
    seasons: ['Spring', 'Summer'],
    growDays: 25,
    growTicks: 3000,
    edibleRaw: false,
    brewable: false,
    cookableDefault: false,
    seedLabel: 'Saffron Seeds',
  },
};

export const THIRST_THRESHOLDS = {
  IDLE_SEEK: 2000,
  THIRSTY: 2500,
  INTERRUPT: 3500,
  DEHYDRATED: 5000,
  DEATH: 7500,
} as const;

export const HUNGER_THRESHOLDS = {
  IDLE_SEEK: 4000,
  HUNGRY: 5000,
  INTERRUPT: 6500,
  STARVING: 7500,
  DEATH: 10000,
} as const;

export const SLEEP_THRESHOLDS = {
  IDLE_SEEK: 5000,
  DROWSY: 5760,
  TIRED: 6500,
  VERY_DROWSY: 15000,
  EXHAUSTED: 16000,
  COLLAPSE: 20000,
} as const;

export const NEED_THRESHOLDS = {
  thirst: THIRST_THRESHOLDS,
  hunger: HUNGER_THRESHOLDS,
  sleep: SLEEP_THRESHOLDS,
} as const;

export type Temperament = 'resilient' | 'balanced' | 'volatile';

export type BreakdownState =
  | 'none'
  | 'outburst'
  | 'gloom'
  | 'stupor'
  | 'frenzied'
  | 'broken'
  | 'vacant'
  | 'delirious';

export type StrangeMoodKind =
  | 'inspired_frenzy'
  | 'guarded_obsession'
  | 'trance_driven'
  | 'dark_compulsion'
  | 'grim_fixation';

export const STRANGE_MOOD_LABELS: Record<StrangeMoodKind, string> = {
  inspired_frenzy: 'Inspired Frenzy',
  guarded_obsession: 'Guarded Obsession',
  trance_driven: 'Trance-Driven',
  dark_compulsion: 'Dark Compulsion',
  grim_fixation: 'Grim Fixation',
};

export type AutoPauseHookId =
  | 'STRANGE_MOOD_START'
  | 'SIEGE_ARRIVED'
  | 'CARAVAN_ARRIVED'
  | 'SETTLER_DIED'
  | 'STRUCTURAL_COLLAPSE'
  | 'STARVATION_CRITICAL'
  | 'CAVERN_BREACHED'
  | 'MAYOR_ELECTED'
  | 'PETITION_ARRIVED'
  | 'CRIME_REPORTED'
  | 'SHADE_HAUNTING';

// ---------------------------------------------------------------------------
// M5: Combat, Wildlife, Military, Traps & Trade
// ---------------------------------------------------------------------------

export const EntityKind = {
  SETTLER: 1,
  WILDLIFE: 2,
  RAIDER: 3,
  TRADER: 4,
  PACK_BEAST: 5,
} as const;
export type EntityKindValue = (typeof EntityKind)[keyof typeof EntityKind];

export type SpeciesCategory = 'prey' | 'pilferer' | 'predator' | 'raider';
export type DamageType = 'slash' | 'pierce' | 'crush';

export interface SpeciesMeta {
  id: string;
  label: string;
  category: SpeciesCategory;
  biomes: readonly BiomeIdValue[];
  hp: number;
  speed: number;
  baseDamage: number;
  damageType: DamageType;
  aggressive: boolean;
  meatYield: number;
  hideYield: number;
  boneYield: number;
  cavernLayer?: 1 | 2;
}

export const WILDLIFE_SPECIES: readonly SpeciesMeta[] = [
  // Grazers & Prey (7)
  {
    id: 'mossback_elk',
    label: 'Mossback Elk',
    category: 'prey',
    biomes: [BiomeId.FOREST, BiomeId.GRASSLAND],
    hp: 120,
    speed: 1.0,
    baseDamage: 14,
    damageType: 'crush',
    aggressive: false,
    meatYield: 6,
    hideYield: 2,
    boneYield: 3,
  },
  {
    id: 'horned_craggoat',
    label: 'Horned Craggoat',
    category: 'prey',
    biomes: [BiomeId.HIGHLAND_HILLS, BiomeId.SHRUBLAND, BiomeId.ROCKY_WASTELAND],
    hp: 85,
    speed: 1.1,
    baseDamage: 12,
    damageType: 'crush',
    aggressive: false,
    meatYield: 4,
    hideYield: 1,
    boneYield: 2,
  },
  {
    id: 'brambleboar',
    label: 'Brambleboar',
    category: 'prey',
    biomes: [BiomeId.FOREST, BiomeId.SHRUBLAND],
    hp: 95,
    speed: 1.0,
    baseDamage: 16,
    damageType: 'pierce',
    aggressive: false,
    meatYield: 4,
    hideYield: 1,
    boneYield: 2,
  },
  {
    id: 'dune_antelope',
    label: 'Dune Antelope',
    category: 'prey',
    biomes: [BiomeId.SAVANNA, BiomeId.BADLANDS, BiomeId.SAND_DESERT],
    hp: 75,
    speed: 1.4,
    baseDamage: 10,
    damageType: 'pierce',
    aggressive: false,
    meatYield: 3,
    hideYield: 1,
    boneYield: 2,
  },
  {
    id: 'tundra_caribou',
    label: 'Tundra Caribou',
    category: 'prey',
    biomes: [BiomeId.TUNDRA, BiomeId.GLACIER],
    hp: 110,
    speed: 1.0,
    baseDamage: 13,
    damageType: 'crush',
    aggressive: false,
    meatYield: 5,
    hideYield: 2,
    boneYield: 3,
  },
  {
    id: 'marsh_tapir',
    label: 'Marsh Tapir',
    category: 'prey',
    biomes: [BiomeId.FRESHWATER_MARSH, BiomeId.SWAMP],
    hp: 100,
    speed: 0.9,
    baseDamage: 11,
    damageType: 'crush',
    aggressive: false,
    meatYield: 4,
    hideYield: 2,
    boneYield: 2,
  },
  {
    id: 'bristlehare',
    label: 'Bristlehare',
    category: 'prey',
    biomes: [BiomeId.GRASSLAND, BiomeId.SHRUBLAND, BiomeId.HIGHLAND_HILLS],
    hp: 35,
    speed: 1.35,
    baseDamage: 4,
    damageType: 'pierce',
    aggressive: false,
    meatYield: 2,
    hideYield: 1,
    boneYield: 1,
  },
  // Pilferers (2)
  {
    id: 'gale_magpie',
    label: 'Gale Magpie',
    category: 'pilferer',
    biomes: [BiomeId.FOREST, BiomeId.HIGHLAND_HILLS, BiomeId.GRASSLAND],
    hp: 30,
    speed: 1.45,
    baseDamage: 5,
    damageType: 'pierce',
    aggressive: false,
    meatYield: 1,
    hideYield: 0,
    boneYield: 1,
  },
  {
    id: 'briar_macaque',
    label: 'Briar Macaque',
    category: 'pilferer',
    biomes: [BiomeId.FOREST, BiomeId.SHRUBLAND, BiomeId.SAVANNA],
    hp: 55,
    speed: 1.25,
    baseDamage: 8,
    damageType: 'slash',
    aggressive: false,
    meatYield: 2,
    hideYield: 1,
    boneYield: 1,
  },
  // Predators (3)
  {
    id: 'cinderwolf',
    label: 'Cinderwolf',
    category: 'predator',
    biomes: [BiomeId.TUNDRA, BiomeId.FOREST, BiomeId.HIGHLAND_HILLS],
    hp: 90,
    speed: 1.25,
    baseDamage: 18,
    damageType: 'slash',
    aggressive: true,
    meatYield: 3,
    hideYield: 1,
    boneYield: 2,
  },
  {
    id: 'thornbear',
    label: 'Thornbear',
    category: 'predator',
    biomes: [BiomeId.FOREST, BiomeId.HIGHLAND_HILLS],
    hp: 160,
    speed: 0.9,
    baseDamage: 26,
    damageType: 'crush',
    aggressive: true,
    meatYield: 6,
    hideYield: 2,
    boneYield: 3,
  },
  {
    id: 'mirelurker',
    label: 'Mirelurker',
    category: 'predator',
    biomes: [BiomeId.SWAMP, BiomeId.FRESHWATER_MARSH],
    hp: 135,
    speed: 0.95,
    baseDamage: 22,
    damageType: 'pierce',
    aggressive: true,
    meatYield: 4,
    hideYield: 2,
    boneYield: 2,
  },
] as const;

export const RAIDER_SPECIES: readonly SpeciesMeta[] = [
  {
    id: 'gnarlkin_scout',
    label: 'Gnarlkin Scout',
    category: 'raider',
    biomes: [BiomeId.FOREST, BiomeId.HIGHLAND_HILLS, BiomeId.BADLANDS, BiomeId.ROCKY_WASTELAND],
    hp: 75,
    speed: 1.2,
    baseDamage: 14,
    damageType: 'slash',
    aggressive: true,
    meatYield: 0,
    hideYield: 0,
    boneYield: 1,
  },
  {
    id: 'gnarlkin_marauder',
    label: 'Gnarlkin Marauder',
    category: 'raider',
    biomes: [BiomeId.FOREST, BiomeId.HIGHLAND_HILLS, BiomeId.BADLANDS, BiomeId.ROCKY_WASTELAND],
    hp: 110,
    speed: 1.0,
    baseDamage: 20,
    damageType: 'slash',
    aggressive: true,
    meatYield: 0,
    hideYield: 0,
    boneYield: 1,
  },
  {
    id: 'gnarlkin_bolter',
    label: 'Gnarlkin Bolter',
    category: 'raider',
    biomes: [BiomeId.FOREST, BiomeId.HIGHLAND_HILLS, BiomeId.BADLANDS, BiomeId.ROCKY_WASTELAND],
    hp: 85,
    speed: 1.0,
    baseDamage: 18,
    damageType: 'pierce',
    aggressive: true,
    meatYield: 0,
    hideYield: 0,
    boneYield: 1,
  },
  {
    id: 'brute_hulker',
    label: 'Brute Hulker',
    category: 'raider',
    biomes: [BiomeId.BADLANDS, BiomeId.ROCKY_WASTELAND, BiomeId.HIGHLAND_HILLS],
    hp: 210,
    speed: 0.75,
    baseDamage: 32,
    damageType: 'crush',
    aggressive: true,
    meatYield: 0,
    hideYield: 0,
    boneYield: 2,
  },
] as const;

export const CAVERN_SPECIES: readonly SpeciesMeta[] = [
  // Layer 1: Upper Fungal Cavern (z = 26..34)
  {
    id: 'blind_cave_crawler',
    label: 'Blind Cave-Crawler',
    category: 'prey',
    biomes: [],
    hp: 55,
    speed: 0.9,
    baseDamage: 7,
    damageType: 'crush',
    aggressive: false,
    meatYield: 2,
    hideYield: 1,
    boneYield: 1,
    cavernLayer: 1,
  },
  {
    id: 'spore_bat',
    label: 'Spore-Bat',
    category: 'pilferer',
    biomes: [],
    hp: 35,
    speed: 1.45,
    baseDamage: 6,
    damageType: 'pierce',
    aggressive: false,
    meatYield: 1,
    hideYield: 0,
    boneYield: 1,
    cavernLayer: 1,
  },
  {
    id: 'silkmoth',
    label: 'Silkmoth',
    category: 'prey',
    biomes: [],
    hp: 25,
    speed: 1.3,
    baseDamage: 3,
    damageType: 'pierce',
    aggressive: false,
    meatYield: 1,
    hideYield: 1,
    boneYield: 0,
    cavernLayer: 1,
  },
  // Layer 2: Deep Echo Cavern (z = 8..16)
  {
    id: 'stone_stalker',
    label: 'Stone-Stalker',
    category: 'predator',
    biomes: [],
    hp: 130,
    speed: 1.15,
    baseDamage: 22,
    damageType: 'slash',
    aggressive: true,
    meatYield: 4,
    hideYield: 2,
    boneYield: 2,
    cavernLayer: 2,
  },
  {
    id: 'deepscale_wyrm',
    label: 'Deepscale Wyrm',
    category: 'predator',
    biomes: [],
    hp: 210,
    speed: 0.95,
    baseDamage: 30,
    damageType: 'crush',
    aggressive: true,
    meatYield: 6,
    hideYield: 3,
    boneYield: 4,
    cavernLayer: 2,
  },
] as const;

export const ALL_CREATURE_SPECIES: readonly SpeciesMeta[] = [
  ...WILDLIFE_SPECIES,
  ...CAVERN_SPECIES,
  ...RAIDER_SPECIES,
] as const;

export type BodyZoneId =
  | 'torso'
  | 'head'
  | 'l_arm'
  | 'r_arm'
  | 'l_hand'
  | 'r_hand'
  | 'l_leg'
  | 'r_leg';

export interface BodyZoneMeta {
  id: BodyZoneId;
  label: string;
  weight: number;
}

export const BODY_ZONES: readonly BodyZoneMeta[] = [
  { id: 'torso', label: 'Torso', weight: 35 },
  { id: 'head', label: 'Head', weight: 15 },
  { id: 'l_arm', label: 'L.Arm', weight: 10 },
  { id: 'r_arm', label: 'R.Arm', weight: 10 },
  { id: 'l_hand', label: 'L.Hand', weight: 5 },
  { id: 'r_hand', label: 'R.Hand', weight: 5 },
  { id: 'l_leg', label: 'L.Leg', weight: 10 },
  { id: 'r_leg', label: 'R.Leg', weight: 10 },
] as const;

export type WoundKind = 'cut' | 'bleed' | 'bruise' | 'fracture' | 'stun';

export const MAX_SQUADS = 4;
export const MAX_SQUAD_SIZE = 10;
export const MAX_SETTLERS_CAP = 60;
export const MAX_WILD_CAP = 20;
export const CAVERN_CREATURE_CAP = 18;

export type UniformPresetId =
  | 'light_skirmisher'
  | 'heavy_infantry'
  | 'marksman'
  | 'custom';

export type MetalTierPreference =
  | 'any'
  | 'copper'
  | 'bronze'
  | 'iron'
  | 'steel';

export type SquadSchedule =
  | 'off_duty'
  | 'train'
  | 'station'
  | 'patrol'
  | 'attack';

export const TRAP_KINDS = [
  'trap_cage',
  'trap_spike',
  'trap_stonefall',
] as const;
export type TrapKind = (typeof TRAP_KINDS)[number];

export interface TrapMeta {
  id: TrapKind;
  index: number;
  label: string;
  buildCost: readonly WorkshopBuildRequirement[];
  damage: number;
  captures: boolean;
  overlayId: number;
  accentColor: number;
}

export const TRAP_META: Record<TrapKind, TrapMeta> = {
  trap_cage: {
    id: 'trap_cage',
    index: 0,
    label: 'Cage Trap',
    buildCost: [{ kind: 'log', count: 1 }],
    damage: 0,
    captures: true,
    overlayId: OVERLAY_TRAP_BASE + 0,
    accentColor: DB32.OCHRE_WOOD,
  },
  trap_spike: {
    id: 'trap_spike',
    index: 1,
    label: 'Spike Trap',
    buildCost: [{ kind: 'log_or_boulder', count: 1 }],
    damage: 30,
    captures: false,
    overlayId: OVERLAY_TRAP_BASE + 1,
    accentColor: DB32.STEEL_SILVER,
  },
  trap_stonefall: {
    id: 'trap_stonefall',
    index: 2,
    label: 'Stonefall Trap',
    buildCost: [{ kind: 'boulder', count: 1 }],
    damage: 45,
    captures: false,
    overlayId: OVERLAY_TRAP_BASE + 2,
    accentColor: DB32.BASALT_GREY,
  },
};

export interface SpecialBuildingMeta {
  id: 'trade_post';
  label: string;
  footprint: number;
  buildCost: readonly WorkshopBuildRequirement[];
  overlayId: number;
  accentColor: number;
}

export const BUILDING_META: Record<'trade_post', SpecialBuildingMeta> = {
  trade_post: {
    id: 'trade_post',
    label: 'Trade Post',
    footprint: 5,
    buildCost: [{ kind: 'log_or_boulder', count: 3 }],
    overlayId: OVERLAY_TRADE_POST,
    accentColor: DB32.BRIGHT_GOLD,
  },
};

export const BOUGHKIN_TABOO_KINDS: readonly ItemKindValue[] = [
  ItemKind.LOG,
  ItemKind.LEATHER,
  ItemKind.FUEL,
] as const;

export const BOUGHKIN_TABOO_MATERIALS: readonly string[] = [
  'log',
  'timber',
  'wood',
  'bone',
  'charcoal',
  'leather',
  'hide',
] as const;

export type MerchantMood =
  | 'ecstatic'
  | 'pleased'
  | 'willing'
  | 'impatient'
  | 'departed';

export const MATERIAL_PROPERTIES: Record<MaterialIdValue, MaterialProperty> = {
  [MaterialId.AIR]: {
    id: MaterialId.AIR,
    name: 'Open Air',
    category: 'air',
    density: 0,
    valueMk: 0,
    weaponMult: 0,
    armorMult: 0,
    woodYield: 0,
    colorHex: DB32.VOID_BLACK,
  },
  [MaterialId.TOPSOIL_LOAM]: {
    id: MaterialId.TOPSOIL_LOAM,
    name: 'Topsoil Loam',
    category: 'soil',
    density: 1350,
    valueMk: 1,
    weaponMult: 0.4,
    armorMult: 0.4,
    woodYield: 0,
    colorHex: DB32.OCHRE_WOOD,
  },
  [MaterialId.RIVER_SILT]: {
    id: MaterialId.RIVER_SILT,
    name: 'River Silt',
    category: 'soil',
    density: 1450,
    valueMk: 1,
    weaponMult: 0.4,
    armorMult: 0.4,
    woodYield: 0,
    colorHex: DB32.WARM_SAND,
  },
  [MaterialId.GRASS_TURF]: {
    id: MaterialId.GRASS_TURF,
    name: 'Meadow Grass',
    category: 'soil',
    density: 1300,
    valueMk: 1,
    weaponMult: 0.4,
    armorMult: 0.4,
    woodYield: 0,
    colorHex: DB32.EMERALD_GREEN,
  },
  [MaterialId.RIVER_FORD]: {
    id: MaterialId.RIVER_FORD,
    name: 'Shallow River Ford',
    category: 'water',
    density: 1000,
    valueMk: 0,
    weaponMult: 0,
    armorMult: 0,
    woodYield: 0,
    colorHex: DB32.SKY_CYAN_BLUE,
  },
  [MaterialId.RIVER_DEEP]: {
    id: MaterialId.RIVER_DEEP,
    name: 'Deep River Channel',
    category: 'water',
    density: 1000,
    valueMk: 0,
    weaponMult: 0,
    armorMult: 0,
    woodYield: 0,
    colorHex: DB32.DEEP_COBALT,
  },
  [MaterialId.SILT_SHALE]: {
    id: MaterialId.SILT_SHALE,
    name: 'Siltshale',
    category: 'sedimentary',
    density: 2450,
    valueMk: 3,
    weaponMult: 0.72,
    armorMult: 0.72,
    woodYield: 0,
    colorHex: DB32.ASH_GREY,
  },
  [MaterialId.SPECKLE_GRANITE]: {
    id: MaterialId.SPECKLE_GRANITE,
    name: 'Specklegranite',
    category: 'intrusive',
    density: 2700,
    valueMk: 5,
    weaponMult: 0.85,
    armorMult: 0.85,
    woodYield: 0,
    colorHex: DB32.STEEL_SILVER,
  },
  [MaterialId.VERDIGRIS_ORE]: {
    id: MaterialId.VERDIGRIS_ORE,
    name: 'Verdigris Vein',
    category: 'ore',
    density: 5800,
    valueMk: 14,
    weaponMult: 1.0,
    armorMult: 1.0,
    woodYield: 0,
    colorHex: DB32.TEAL_MOSS,
  },
  [MaterialId.RUSTSPIRE_ORE]: {
    id: MaterialId.RUSTSPIRE_ORE,
    name: 'Rustspire Ore',
    category: 'ore',
    density: 7400,
    valueMk: 24,
    weaponMult: 1.25,
    armorMult: 1.25,
    woodYield: 0,
    colorHex: DB32.AMBER_ORANGE,
  },
  [MaterialId.SUNFLAKE_ORE]: {
    id: MaterialId.SUNFLAKE_ORE,
    name: 'Sunflake Vein',
    category: 'ore',
    density: 11200,
    valueMk: 45,
    weaponMult: 0.9,
    armorMult: 0.9,
    woodYield: 0,
    colorHex: DB32.BRIGHT_GOLD,
  },
  [MaterialId.SKYGEM_CLUSTER]: {
    id: MaterialId.SKYGEM_CLUSTER,
    name: 'Skygem Cluster',
    category: 'gem',
    density: 3600,
    valueMk: 48,
    weaponMult: 0.8,
    armorMult: 0.8,
    woodYield: 0,
    colorHex: DB32.ICE_CYAN,
  },
  [MaterialId.BEDROCK]: {
    id: MaterialId.BEDROCK,
    name: 'Bedrock',
    category: 'intrusive',
    density: 3500,
    valueMk: 0,
    weaponMult: 1.0,
    armorMult: 1.0,
    woodYield: 0,
    colorHex: DB32.DEEP_SLATE_NIGHT,
  },
  [MaterialId.IRONBARK_OAK]: {
    id: MaterialId.IRONBARK_OAK,
    name: 'Ironbark Oak',
    category: 'tree',
    density: 760,
    valueMk: 6,
    weaponMult: 0.72,
    armorMult: 0.75,
    woodYield: 5,
    colorHex: DB32.OCHRE_WOOD,
  },
  [MaterialId.HIGHLAND_PINE]: {
    id: MaterialId.HIGHLAND_PINE,
    name: 'Highland Pine',
    category: 'tree',
    density: 540,
    valueMk: 4,
    weaponMult: 0.62,
    armorMult: 0.62,
    woodYield: 4,
    colorHex: DB32.FOREST_GREEN,
  },
  [MaterialId.CRIMSONBERRY_SHRUB]: {
    id: MaterialId.CRIMSONBERRY_SHRUB,
    name: 'Crimsonberry Shrub',
    category: 'shrub',
    density: 420,
    valueMk: 3,
    weaponMult: 0.5,
    armorMult: 0.5,
    woodYield: 0,
    colorHex: DB32.CRIMSON_RED,
  },
  [MaterialId.TIMBER_PLANK]: {
    id: MaterialId.TIMBER_PLANK,
    name: 'Timber Plank',
    category: 'constructed',
    density: 650,
    valueMk: 6,
    weaponMult: 0.68,
    armorMult: 0.68,
    woodYield: 0,
    colorHex: DB32.PALE_PARCHMENT,
  },
  [MaterialId.DRESSED_STONE]: {
    id: MaterialId.DRESSED_STONE,
    name: 'Dressed Stone',
    category: 'constructed',
    density: 2650,
    valueMk: 8,
    weaponMult: 0.8,
    armorMult: 0.85,
    woodYield: 0,
    colorHex: DB32.SLATE_GREY,
  },
  [MaterialId.PEAT]: {
    id: MaterialId.PEAT,
    name: 'Peat',
    category: 'soil',
    density: 1100,
    valueMk: 2,
    weaponMult: 0.4,
    armorMult: 0.4,
    woodYield: 0,
    colorHex: DB32.DARK_BARK,
  },
  [MaterialId.POTTERS_CLAY]: {
    id: MaterialId.POTTERS_CLAY,
    name: "Potter's Clay",
    category: 'soil',
    density: 1600,
    valueMk: 3,
    weaponMult: 0.45,
    armorMult: 0.45,
    woodYield: 0,
    colorHex: DB32.AMBER_ORANGE,
  },
  [MaterialId.DUNE_SAND]: {
    id: MaterialId.DUNE_SAND,
    name: 'Dune Sand',
    category: 'soil',
    density: 1520,
    valueMk: 1,
    weaponMult: 0.4,
    armorMult: 0.4,
    woodYield: 0,
    colorHex: DB32.WARM_SAND,
  },
  [MaterialId.DUNESAND_ROCK]: {
    id: MaterialId.DUNESAND_ROCK,
    name: 'Dunesand Rock',
    category: 'sedimentary',
    density: 2250,
    valueMk: 3,
    weaponMult: 0.7,
    armorMult: 0.7,
    woodYield: 0,
    colorHex: DB32.WARM_SAND,
  },
  [MaterialId.MUDSHALE]: {
    id: MaterialId.MUDSHALE,
    name: 'Mudshale',
    category: 'sedimentary',
    density: 2350,
    valueMk: 3,
    weaponMult: 0.7,
    armorMult: 0.7,
    woodYield: 0,
    colorHex: DB32.BASALT_GREY,
  },
  [MaterialId.CHALKSTONE]: {
    id: MaterialId.CHALKSTONE,
    name: 'Chalkstone',
    category: 'sedimentary',
    density: 2200,
    valueMk: 6,
    weaponMult: 0.72,
    armorMult: 0.72,
    woodYield: 0,
    colorHex: DB32.MIST_WHITE_BLUE,
    isFlux: true,
  },
  [MaterialId.WHITESTONE]: {
    id: MaterialId.WHITESTONE,
    name: 'Whitestone',
    category: 'sedimentary',
    density: 2480,
    valueMk: 7,
    weaponMult: 0.76,
    armorMult: 0.76,
    woodYield: 0,
    colorHex: DB32.PURE_WHITE,
    isFlux: true,
  },
  [MaterialId.DOLOSTONE]: {
    id: MaterialId.DOLOSTONE,
    name: 'Dolostone',
    category: 'sedimentary',
    density: 2620,
    valueMk: 7,
    weaponMult: 0.78,
    armorMult: 0.78,
    woodYield: 0,
    colorHex: DB32.PALE_PARCHMENT,
    isFlux: true,
  },
  [MaterialId.FLINTROCK]: {
    id: MaterialId.FLINTROCK,
    name: 'Flintrock',
    category: 'sedimentary',
    density: 2600,
    valueMk: 5,
    weaponMult: 0.84,
    armorMult: 0.8,
    woodYield: 0,
    colorHex: DB32.CHARCOAL_TEAL,
  },
  [MaterialId.ASHBASALT]: {
    id: MaterialId.ASHBASALT,
    name: 'Ashbasalt',
    category: 'extrusive',
    density: 2900,
    valueMk: 5,
    weaponMult: 0.84,
    armorMult: 0.85,
    woodYield: 0,
    colorHex: DB32.BASALT_GREY,
  },
  [MaterialId.FELSITE_ROCK]: {
    id: MaterialId.FELSITE_ROCK,
    name: 'Felsite Rock',
    category: 'extrusive',
    density: 2680,
    valueMk: 5,
    weaponMult: 0.8,
    armorMult: 0.8,
    woodYield: 0,
    colorHex: DB32.ASH_GREY,
  },
  [MaterialId.DARKGLASS]: {
    id: MaterialId.DARKGLASS,
    name: 'Darkglass',
    category: 'extrusive',
    density: 2400,
    valueMk: 9,
    weaponMult: 0.94,
    armorMult: 0.76,
    woodYield: 0,
    colorHex: DB32.DARK_PLUM,
  },
  [MaterialId.QUARRY_SLATE]: {
    id: MaterialId.QUARRY_SLATE,
    name: 'Quarry Slate',
    category: 'metamorphic',
    density: 2720,
    valueMk: 5,
    weaponMult: 0.78,
    armorMult: 0.8,
    woodYield: 0,
    colorHex: DB32.SLATE_GREY,
  },
  [MaterialId.BANDED_GNEISS]: {
    id: MaterialId.BANDED_GNEISS,
    name: 'Banded Gneiss',
    category: 'metamorphic',
    density: 2780,
    valueMk: 6,
    weaponMult: 0.82,
    armorMult: 0.82,
    woodYield: 0,
    colorHex: DB32.INDIGO_PANEL,
  },
  [MaterialId.VEINED_MARBLE]: {
    id: MaterialId.VEINED_MARBLE,
    name: 'Veined Marble',
    category: 'metamorphic',
    density: 2710,
    valueMk: 12,
    weaponMult: 0.8,
    armorMult: 0.82,
    woodYield: 0,
    colorHex: DB32.MIST_WHITE_BLUE,
    isFlux: true,
  },
  [MaterialId.MICA_SCHIST]: {
    id: MaterialId.MICA_SCHIST,
    name: 'Mica Schist',
    category: 'metamorphic',
    density: 2680,
    valueMk: 5,
    weaponMult: 0.76,
    armorMult: 0.78,
    woodYield: 0,
    colorHex: DB32.STEEL_SILVER,
  },
  [MaterialId.STARQUARTZ]: {
    id: MaterialId.STARQUARTZ,
    name: 'Starquartz',
    category: 'metamorphic',
    density: 2650,
    valueMk: 10,
    weaponMult: 0.85,
    armorMult: 0.85,
    woodYield: 0,
    colorHex: DB32.BLOSSOM_PINK,
  },
  [MaterialId.DARK_GABBRO]: {
    id: MaterialId.DARK_GABBRO,
    name: 'Dark Gabbro',
    category: 'intrusive',
    density: 2950,
    valueMk: 6,
    weaponMult: 0.86,
    armorMult: 0.88,
    woodYield: 0,
    colorHex: DB32.CHARCOAL_TEAL,
  },
  [MaterialId.GRAY_DIORITE]: {
    id: MaterialId.GRAY_DIORITE,
    name: 'Gray Diorite',
    category: 'intrusive',
    density: 2850,
    valueMk: 6,
    weaponMult: 0.85,
    armorMult: 0.85,
    woodYield: 0,
    colorHex: DB32.SLATE_GREY,
  },
  [MaterialId.BLACKSEAM_COAL]: {
    id: MaterialId.BLACKSEAM_COAL,
    name: 'Blackseam Coal',
    category: 'fuel',
    density: 1350,
    valueMk: 10,
    weaponMult: 0.5,
    armorMult: 0.5,
    woodYield: 0,
    colorHex: DB32.DEEP_SLATE_NIGHT,
  },
  [MaterialId.BROWN_LIGNITE]: {
    id: MaterialId.BROWN_LIGNITE,
    name: 'Brown Lignite',
    category: 'fuel',
    density: 1200,
    valueMk: 7,
    weaponMult: 0.45,
    armorMult: 0.45,
    woodYield: 0,
    colorHex: DB32.DARK_BARK,
  },
  [MaterialId.TINSTONE_ORE]: {
    id: MaterialId.TINSTONE_ORE,
    name: 'Tinstone',
    category: 'ore',
    density: 6950,
    valueMk: 14,
    weaponMult: 0.95,
    armorMult: 0.95,
    woodYield: 0,
    colorHex: DB32.STEEL_SILVER,
  },
  [MaterialId.GLIMMERVEIN_ORE]: {
    id: MaterialId.GLIMMERVEIN_ORE,
    name: 'Glimmervein',
    category: 'ore',
    density: 8400,
    valueMk: 32,
    weaponMult: 1.05,
    armorMult: 1.05,
    woodYield: 0,
    colorHex: DB32.MIST_WHITE_BLUE,
  },
  [MaterialId.BLOODRUBY_CLUSTER]: {
    id: MaterialId.BLOODRUBY_CLUSTER,
    name: 'Bloodruby Cluster',
    category: 'gem',
    density: 4000,
    valueMk: 60,
    weaponMult: 0.85,
    armorMult: 0.85,
    woodYield: 0,
    colorHex: DB32.CRIMSON_RED,
  },
  [MaterialId.FORESTEMERALD_CLUSTER]: {
    id: MaterialId.FORESTEMERALD_CLUSTER,
    name: 'Forestemerald Cluster',
    category: 'gem',
    density: 3700,
    valueMk: 58,
    weaponMult: 0.85,
    armorMult: 0.85,
    woodYield: 0,
    colorHex: DB32.EMERALD_GREEN,
  },
  [MaterialId.SUNAMBER_CLUSTER]: {
    id: MaterialId.SUNAMBER_CLUSTER,
    name: 'Sunamber Cluster',
    category: 'gem',
    density: 2100,
    valueMk: 42,
    weaponMult: 0.75,
    armorMult: 0.75,
    woodYield: 0,
    colorHex: DB32.AMBER_ORANGE,
  },
  [MaterialId.NIGHTONYX_CLUSTER]: {
    id: MaterialId.NIGHTONYX_CLUSTER,
    name: 'Nightonyx Cluster',
    category: 'gem',
    density: 3400,
    valueMk: 50,
    weaponMult: 0.85,
    armorMult: 0.85,
    woodYield: 0,
    colorHex: DB32.ROYAL_VIOLET,
  },
  [MaterialId.STARLIGHT_DIAMOND_CLUSTER]: {
    id: MaterialId.STARLIGHT_DIAMOND_CLUSTER,
    name: 'Starlight Diamond Cluster',
    category: 'gem',
    density: 3520,
    valueMk: 95,
    weaponMult: 0.95,
    armorMult: 0.95,
    woodYield: 0,
    colorHex: DB32.PURE_WHITE,
  },
  [MaterialId.SILVER_BIRCH]: {
    id: MaterialId.SILVER_BIRCH,
    name: 'Silver Birch',
    category: 'tree',
    density: 620,
    valueMk: 5,
    weaponMult: 0.65,
    armorMult: 0.65,
    woodYield: 4,
    colorHex: DB32.SPRING_LIME,
  },
  [MaterialId.WEEPING_ALDER]: {
    id: MaterialId.WEEPING_ALDER,
    name: 'Weeping Alder',
    category: 'tree',
    density: 560,
    valueMk: 4,
    weaponMult: 0.62,
    armorMult: 0.62,
    woodYield: 4,
    colorHex: DB32.TEAL_MOSS,
  },
  [MaterialId.FROST_LARCH]: {
    id: MaterialId.FROST_LARCH,
    name: 'Frost Larch',
    category: 'tree',
    density: 590,
    valueMk: 5,
    weaponMult: 0.64,
    armorMult: 0.64,
    woodYield: 4,
    colorHex: DB32.ICE_CYAN,
  },
  [MaterialId.SUNAPPLE_TREE]: {
    id: MaterialId.SUNAPPLE_TREE,
    name: 'Sunapple Tree',
    category: 'tree',
    density: 640,
    valueMk: 6,
    weaponMult: 0.65,
    armorMult: 0.65,
    woodYield: 4,
    colorHex: DB32.MOSS_OLIVE,
  },
  [MaterialId.EMBER_MAPLE]: {
    id: MaterialId.EMBER_MAPLE,
    name: 'Ember Maple',
    category: 'tree',
    density: 680,
    valueMk: 6,
    weaponMult: 0.68,
    armorMult: 0.68,
    woodYield: 5,
    colorHex: DB32.AMBER_ORANGE,
  },
  [MaterialId.DUNE_PALM]: {
    id: MaterialId.DUNE_PALM,
    name: 'Dune Palm',
    category: 'tree',
    density: 520,
    valueMk: 4,
    weaponMult: 0.58,
    armorMult: 0.58,
    woodYield: 3,
    colorHex: DB32.WARM_SAND,
  },
  [MaterialId.TIDE_MANGROVE]: {
    id: MaterialId.TIDE_MANGROVE,
    name: 'Tide Mangrove',
    category: 'tree',
    density: 710,
    valueMk: 5,
    weaponMult: 0.68,
    armorMult: 0.7,
    woodYield: 4,
    colorHex: DB32.OLIVE_DIRT,
  },
  [MaterialId.GOLDSTALK_SHRUB]: {
    id: MaterialId.GOLDSTALK_SHRUB,
    name: 'Goldstalk Shrub',
    category: 'shrub',
    density: 410,
    valueMk: 3,
    weaponMult: 0.5,
    armorMult: 0.5,
    woodYield: 0,
    colorHex: DB32.BRIGHT_GOLD,
  },
  [MaterialId.FLAXREED_SHRUB]: {
    id: MaterialId.FLAXREED_SHRUB,
    name: 'Flaxreed Shrub',
    category: 'shrub',
    density: 400,
    valueMk: 4,
    weaponMult: 0.5,
    armorMult: 0.5,
    woodYield: 0,
    colorHex: DB32.SPRING_LIME,
  },
  [MaterialId.BITTERROOT_SHRUB]: {
    id: MaterialId.BITTERROOT_SHRUB,
    name: 'Bitterroot Shrub',
    category: 'shrub',
    density: 430,
    valueMk: 3,
    weaponMult: 0.5,
    armorMult: 0.5,
    woodYield: 0,
    colorHex: DB32.OLIVE_DIRT,
  },
  [MaterialId.SUNPLUM_SHRUB]: {
    id: MaterialId.SUNPLUM_SHRUB,
    name: 'Sunplum Shrub',
    category: 'shrub',
    density: 420,
    valueMk: 4,
    weaponMult: 0.5,
    armorMult: 0.5,
    woodYield: 0,
    colorHex: DB32.ROYAL_VIOLET,
  },
  [MaterialId.SAFFRONPETAL_SHRUB]: {
    id: MaterialId.SAFFRONPETAL_SHRUB,
    name: 'Saffronpetal Shrub',
    category: 'shrub',
    density: 400,
    valueMk: 5,
    weaponMult: 0.5,
    armorMult: 0.5,
    woodYield: 0,
    colorHex: DB32.CORAL_RED,
  },
  [MaterialId.SUPPLY_CART]: {
    id: MaterialId.SUPPLY_CART,
    name: 'Expedition Supply Cart',
    category: 'special',
    density: 700,
    valueMk: 25,
    weaponMult: 0.7,
    armorMult: 0.7,
    woodYield: 2,
    colorHex: DB32.OCHRE_WOOD,
  },
  [MaterialId.MALACHITE_ORE]: {
    id: MaterialId.MALACHITE_ORE,
    name: 'Malachite Vein',
    category: 'ore',
    density: 6200,
    valueMk: 18,
    weaponMult: 1.05,
    armorMult: 1.05,
    woodYield: 0,
    colorHex: DB32.EMERALD_GREEN,
  },
  [MaterialId.REDHEMATITE_ORE]: {
    id: MaterialId.REDHEMATITE_ORE,
    name: 'Redhematite Vein',
    category: 'ore',
    density: 7850,
    valueMk: 28,
    weaponMult: 1.32,
    armorMult: 1.32,
    woodYield: 0,
    colorHex: DB32.CRIMSON_RED,
  },
  [MaterialId.LEADGLANCE_ORE]: {
    id: MaterialId.LEADGLANCE_ORE,
    name: 'Leadglance Ore',
    category: 'ore',
    density: 11340,
    valueMk: 22,
    weaponMult: 1.02,
    armorMult: 1.08,
    woodYield: 0,
    colorHex: DB32.STEEL_SILVER,
  },
  [MaterialId.ZINCSPAR_ORE]: {
    id: MaterialId.ZINCSPAR_ORE,
    name: 'Zincspar Ore',
    category: 'ore',
    density: 7140,
    valueMk: 16,
    weaponMult: 1.05,
    armorMult: 1.05,
    woodYield: 0,
    colorHex: DB32.BRONZE_OLIVE,
  },
  [MaterialId.NICKELSPAR_ORE]: {
    id: MaterialId.NICKELSPAR_ORE,
    name: 'Nickelspar Ore',
    category: 'ore',
    density: 8900,
    valueMk: 26,
    weaponMult: 1.18,
    armorMult: 1.22,
    woodYield: 0,
    colorHex: DB32.ICE_CYAN,
  },
  [MaterialId.STARVEIN_ORE]: {
    id: MaterialId.STARVEIN_ORE,
    name: 'Starvein Ore',
    category: 'ore',
    density: 9200,
    valueMk: 80,
    weaponMult: 1.75,
    armorMult: 1.75,
    woodYield: 0,
    colorHex: DB32.ROYAL_VIOLET,
  },
  [MaterialId.CALCITE_SPAR]: {
    id: MaterialId.CALCITE_SPAR,
    name: 'Calcite Spar',
    category: 'sedimentary',
    density: 2710,
    valueMk: 9,
    weaponMult: 0.78,
    armorMult: 0.78,
    woodYield: 0,
    colorHex: DB32.MIST_WHITE_BLUE,
    isFlux: true,
  },
  [MaterialId.RED_SANDSTONE]: {
    id: MaterialId.RED_SANDSTONE,
    name: 'Red Sandstone',
    category: 'sedimentary',
    density: 2380,
    valueMk: 4,
    weaponMult: 0.74,
    armorMult: 0.74,
    woodYield: 0,
    colorHex: DB32.CORAL_RED,
  },
  [MaterialId.SERPENTINE_STONE]: {
    id: MaterialId.SERPENTINE_STONE,
    name: 'Serpentine Stone',
    category: 'metamorphic',
    density: 2580,
    valueMk: 7,
    weaponMult: 0.82,
    armorMult: 0.84,
    woodYield: 0,
    colorHex: DB32.TEAL_MOSS,
  },
  [MaterialId.RED_GRANITE]: {
    id: MaterialId.RED_GRANITE,
    name: 'Red Granite',
    category: 'intrusive',
    density: 2750,
    valueMk: 7,
    weaponMult: 0.86,
    armorMult: 0.86,
    woodYield: 0,
    colorHex: DB32.OCHRE_WOOD,
  },
  [MaterialId.PUMICE_TUFF]: {
    id: MaterialId.PUMICE_TUFF,
    name: 'Pumice Tuff',
    category: 'extrusive',
    density: 1950,
    valueMk: 4,
    weaponMult: 0.7,
    armorMult: 0.72,
    woodYield: 0,
    colorHex: DB32.ASH_GREY,
  },
  [MaterialId.STONEHEART_CEDAR]: {
    id: MaterialId.STONEHEART_CEDAR,
    name: 'Stoneheart Cedar',
    category: 'tree',
    density: 740,
    valueMk: 7,
    weaponMult: 0.74,
    armorMult: 0.76,
    woodYield: 6,
    colorHex: DB32.DARK_BARK,
  },
  [MaterialId.BOG_WILLOW]: {
    id: MaterialId.BOG_WILLOW,
    name: 'Bog Willow',
    category: 'tree',
    density: 500,
    valueMk: 4,
    weaponMult: 0.6,
    armorMult: 0.6,
    woodYield: 4,
    colorHex: DB32.TEAL_MOSS,
  },
  [MaterialId.ASHWOOD_TREE]: {
    id: MaterialId.ASHWOOD_TREE,
    name: 'Ashwood',
    category: 'tree',
    density: 690,
    valueMk: 6,
    weaponMult: 0.75,
    armorMult: 0.7,
    woodYield: 5,
    colorHex: DB32.ASH_GREY,
  },
  [MaterialId.DEEP_IRONWOOD]: {
    id: MaterialId.DEEP_IRONWOOD,
    name: 'Deep Ironwood',
    category: 'tree',
    density: 1080,
    valueMk: 12,
    weaponMult: 0.92,
    armorMult: 0.95,
    woodYield: 7,
    colorHex: DB32.CHARCOAL_TEAL,
  },
  [MaterialId.GLACIER_SPRUCE]: {
    id: MaterialId.GLACIER_SPRUCE,
    name: 'Glacier Spruce',
    category: 'tree',
    density: 530,
    valueMk: 5,
    weaponMult: 0.62,
    armorMult: 0.64,
    woodYield: 4,
    colorHex: DB32.ICE_CYAN,
  },
  [MaterialId.GLOOM_MOSS]: {
    id: MaterialId.GLOOM_MOSS,
    name: 'Gloom-Moss',
    category: 'fungus',
    density: 420,
    valueMk: 3,
    weaponMult: 0.45,
    armorMult: 0.45,
    woodYield: 0,
    colorHex: DB32.TEAL_MOSS,
  },
  [MaterialId.LANTERN_CAP]: {
    id: MaterialId.LANTERN_CAP,
    name: 'Lantern-Cap',
    category: 'fungus',
    density: 620,
    valueMk: 8,
    weaponMult: 0.65,
    armorMult: 0.65,
    woodYield: 4,
    colorHex: DB32.ICE_CYAN,
  },
  [MaterialId.SPORE_STALK]: {
    id: MaterialId.SPORE_STALK,
    name: 'Spore-Stalk',
    category: 'fungus',
    density: 660,
    valueMk: 7,
    weaponMult: 0.68,
    armorMult: 0.68,
    woodYield: 5,
    colorHex: DB32.ROYAL_VIOLET,
  },
  [MaterialId.GLOW_CRYSTAL]: {
    id: MaterialId.GLOW_CRYSTAL,
    name: 'Glow-Crystal',
    category: 'gem',
    density: 3400,
    valueMk: 55,
    weaponMult: 0.85,
    armorMult: 0.85,
    woodYield: 0,
    colorHex: DB32.SKY_CYAN_BLUE,
  },
  [MaterialId.OBSIDIAN_GLASS]: {
    id: MaterialId.OBSIDIAN_GLASS,
    name: 'Obsidian-Glass',
    category: 'extrusive',
    density: 2550,
    valueMk: 12,
    weaponMult: 1.05,
    armorMult: 0.82,
    woodYield: 0,
    colorHex: DB32.DEEP_SLATE_NIGHT,
  },
  [MaterialId.CAVERN_POOL]: {
    id: MaterialId.CAVERN_POOL,
    name: 'Cavern Pool',
    category: 'water',
    density: 1000,
    valueMk: 0,
    weaponMult: 0,
    armorMult: 0,
    woodYield: 0,
    colorHex: DB32.DEEP_COBALT,
  },
};

export function getMaterialProperties(id: number): MaterialProperty {
  return (
    MATERIAL_PROPERTIES[id as MaterialIdValue] ??
    MATERIAL_PROPERTIES[MaterialId.SILT_SHALE]
  );
}

// ---------------------------------------------------------------------------
// v2.0: Living Society, Personalities, Offices, Politics & Justice
// ---------------------------------------------------------------------------

export const PERSONALITY_TRAIT_IDS = [
  'stoic',
  'gregarious',
  'hot_tempered',
  'pious',
  'ambitious',
  'artistic',
  'frugal',
  'brooding',
  'jovial',
  'vigilant',
  'curious',
  'steadfast',
] as const;
export type PersonalityTraitId = (typeof PERSONALITY_TRAIT_IDS)[number];

export interface PersonalityTraitMeta {
  id: PersonalityTraitId;
  label: string;
  description: string;
  stressMult: number;
  socialAffinity: number;
  brawlWeight: number;
  pietyWeight: number;
  artistryWeight: number;
  ambitionWeight: number;
}

export const PERSONALITY_TRAITS: Record<PersonalityTraitId, PersonalityTraitMeta> = {
  stoic: {
    id: 'stoic',
    label: 'Stoic',
    description: 'Endures hardship quietly and resists daily stress spikes.',
    stressMult: 0.82,
    socialAffinity: 0.8,
    brawlWeight: 0.4,
    pietyWeight: 1.0,
    artistryWeight: 0.9,
    ambitionWeight: 0.8,
  },
  gregarious: {
    id: 'gregarious',
    label: 'Gregarious',
    description: 'Seeks company in halls and taverns and forms friendships swiftly.',
    stressMult: 0.95,
    socialAffinity: 1.45,
    brawlWeight: 0.8,
    pietyWeight: 1.0,
    artistryWeight: 1.0,
    ambitionWeight: 1.1,
  },
  hot_tempered: {
    id: 'hot_tempered',
    label: 'Hot-Tempered',
    description: 'Quick to flare up during tense shifts or crowded tavern nights.',
    stressMult: 1.18,
    socialAffinity: 0.9,
    brawlWeight: 1.8,
    pietyWeight: 0.8,
    artistryWeight: 1.0,
    ambitionWeight: 1.2,
  },
  pious: {
    id: 'pious',
    label: 'Pious',
    description: 'Draws serenity from shrines and feels uneasy without an altar.',
    stressMult: 0.95,
    socialAffinity: 1.05,
    brawlWeight: 0.6,
    pietyWeight: 1.75,
    artistryWeight: 1.1,
    ambitionWeight: 0.9,
  },
  ambitious: {
    id: 'ambitious',
    label: 'Ambitious',
    description: 'Aspires to civic office, fine quarters, and lasting renown.',
    stressMult: 1.08,
    socialAffinity: 1.15,
    brawlWeight: 1.1,
    pietyWeight: 0.9,
    artistryWeight: 1.0,
    ambitionWeight: 1.75,
  },
  artistic: {
    id: 'artistic',
    label: 'Artistic',
    description: 'Treasures fine stonework, relics, and lively performances.',
    stressMult: 1.05,
    socialAffinity: 1.1,
    brawlWeight: 0.7,
    pietyWeight: 1.1,
    artistryWeight: 1.75,
    ambitionWeight: 1.0,
  },
  frugal: {
    id: 'frugal',
    label: 'Frugal',
    description: 'Content in modest quarters and untroubled by plain rations.',
    stressMult: 0.88,
    socialAffinity: 0.95,
    brawlWeight: 0.6,
    pietyWeight: 1.0,
    artistryWeight: 0.85,
    ambitionWeight: 0.7,
  },
  brooding: {
    id: 'brooding',
    label: 'Brooding',
    description: 'Dwells on slights and losses longer than most peers.',
    stressMult: 1.2,
    socialAffinity: 0.7,
    brawlWeight: 1.2,
    pietyWeight: 1.1,
    artistryWeight: 1.2,
    ambitionWeight: 0.9,
  },
  jovial: {
    id: 'jovial',
    label: 'Jovial',
    description: 'Raises tavern spirits and softens bitter rivalries nearby.',
    stressMult: 0.86,
    socialAffinity: 1.35,
    brawlWeight: 0.5,
    pietyWeight: 0.95,
    artistryWeight: 1.15,
    ambitionWeight: 0.9,
  },
  vigilant: {
    id: 'vigilant',
    label: 'Vigilant',
    description: 'Respects fair law and grows restless when crimes go unaddressed.',
    stressMult: 0.96,
    socialAffinity: 0.9,
    brawlWeight: 0.9,
    pietyWeight: 1.0,
    artistryWeight: 0.9,
    ambitionWeight: 1.25,
  },
  curious: {
    id: 'curious',
    label: 'Curious',
    description: 'Drawn to guildhall study, travelers, and strange tales.',
    stressMult: 1.0,
    socialAffinity: 1.2,
    brawlWeight: 0.8,
    pietyWeight: 1.0,
    artistryWeight: 1.3,
    ambitionWeight: 1.1,
  },
  steadfast: {
    id: 'steadfast',
    label: 'Steadfast',
    description: 'Stands by close companions and keeps steady nerves in crises.',
    stressMult: 0.85,
    socialAffinity: 1.2,
    brawlWeight: 0.55,
    pietyWeight: 1.1,
    artistryWeight: 1.0,
    ambitionWeight: 1.0,
  },
};

export type RelationshipKind =
  | 'acquaintance'
  | 'friend'
  | 'close_friend'
  | 'spouse'
  | 'rival'
  | 'grudge';

export type VisitorRole =
  | 'traveler'
  | 'bard'
  | 'pilgrim'
  | 'scholar'
  | 'mercenary';

export const OFFICE_IDS = [
  'expedition_leader',
  'mayor',
  'broker',
  'bookkeeper',
  'captain_of_guard',
  'noble_envoy',
] as const;
export type OfficeId = (typeof OFFICE_IDS)[number];

export interface OfficeRoomDemand {
  zoneKind: ZoneKind;
  minGrade: RoomGradeName;
}

export interface OfficeMeta {
  id: OfficeId;
  label: string;
  minPopulation: number;
  minWealthMk: number;
  elected: boolean;
  requiredRooms: readonly OfficeRoomDemand[];
  description: string;
}

export const OFFICE_META: Record<OfficeId, OfficeMeta> = {
  expedition_leader: {
    id: 'expedition_leader',
    label: 'Expedition Leader',
    minPopulation: 1,
    minWealthMk: 0,
    elected: false,
    requiredRooms: [],
    description: 'Leads the founding expedition until the settlement elects a Mayor.',
  },
  mayor: {
    id: 'mayor',
    label: 'Elected Mayor',
    minPopulation: 20,
    minWealthMk: 0,
    elected: true,
    requiredRooms: [
      { zoneKind: 'office', minGrade: 'Tidy' },
      { zoneKind: 'bedroom', minGrade: 'Tidy' },
      { zoneKind: 'dining_hall', minGrade: 'Modest' },
    ],
    description: 'Elected civic head at 20+ residents; issues seasonal mandates and hears petitions.',
  },
  broker: {
    id: 'broker',
    label: 'Trade Broker',
    minPopulation: 7,
    minWealthMk: 0,
    elected: false,
    requiredRooms: [],
    description: 'Appraises caravan goods accurately and guides barter negotiations.',
  },
  bookkeeper: {
    id: 'bookkeeper',
    label: 'Bookkeeper',
    minPopulation: 7,
    minWealthMk: 0,
    elected: false,
    requiredRooms: [{ zoneKind: 'office', minGrade: 'Plain' }],
    description: 'Maintains exact stockpile ledgers from a dedicated office.',
  },
  captain_of_guard: {
    id: 'captain_of_guard',
    label: 'Captain of the Guard',
    minPopulation: 10,
    minWealthMk: 0,
    elected: false,
    requiredRooms: [{ zoneKind: 'guardroom', minGrade: 'Plain' }],
    description: 'Enforces player-chosen sentences and escorts convicts to the stockade.',
  },
  noble_envoy: {
    id: 'noble_envoy',
    label: 'Noble Envoy',
    minPopulation: 25,
    minWealthMk: 5000,
    elected: false,
    requiredRooms: [
      { zoneKind: 'office', minGrade: 'Fine' },
      { zoneKind: 'bedroom', minGrade: 'Fine' },
      { zoneKind: 'dining_hall', minGrade: 'Tidy' },
    ],
    description: 'High-ranking dignitary representing the homeland; expects stately quarters and mandates.',
  },
};

export const CRIME_KINDS = [
  'tavern_brawl',
  'tantrum_vandalism',
  'mandate_breach',
  'petty_theft',
] as const;
export type CrimeKind = (typeof CRIME_KINDS)[number];

export const CRIME_LABELS: Record<CrimeKind, string> = {
  tavern_brawl: 'Tavern Brawl',
  tantrum_vandalism: 'Workshop Vandalism',
  mandate_breach: 'Violated Mandate',
  petty_theft: 'Petty Pilfering',
};

export const SENTENCE_KINDS = ['reprimand', 'fine', 'stockade'] as const;
export type SentenceKind = (typeof SENTENCE_KINDS)[number];

export interface SentenceMeta {
  id: SentenceKind;
  label: string;
  unrestDelta: number;
  convictStressDelta: number;
  requiresGuardroom: boolean;
  description: string;
}

export const SENTENCE_META: Record<SentenceKind, SentenceMeta> = {
  reprimand: {
    id: 'reprimand',
    label: 'Reprimand',
    unrestDelta: -4,
    convictStressDelta: 8,
    requiresGuardroom: false,
    description: 'Public warning recorded by the Captain; light stress, minimal backlash.',
  },
  fine: {
    id: 'fine',
    label: 'Fine',
    unrestDelta: -8,
    convictStressDelta: 16,
    requiresGuardroom: false,
    description: 'Confiscates Marks equivalent; satisfies law-abiding citizens.',
  },
  stockade: {
    id: 'stockade',
    label: 'Stockade',
    unrestDelta: -14,
    convictStressDelta: 28,
    requiresGuardroom: true,
    description: 'Captain escorts the offender to a Guardroom cell cage for a short term.',
  },
};

export const PETITION_KINDS = [
  'build_temple',
  'raise_guildhall',
  'open_tavern',
  'visitor_residency',
] as const;
export type PetitionKind = (typeof PETITION_KINDS)[number];

export const PETITION_LABELS: Record<PetitionKind, string> = {
  build_temple: 'Establish a Temple',
  raise_guildhall: 'Charter a Guildhall',
  open_tavern: 'Open a Tavern',
  visitor_residency: 'Petition for Residency',
};

export const MANDATE_KINDS = ['craft_item', 'export_ban'] as const;
export type MandateKind = (typeof MANDATE_KINDS)[number];

export const MANDATE_LABELS: Record<MandateKind, string> = {
  craft_item: 'Production Quota',
  export_ban: 'Export Restriction',
};



