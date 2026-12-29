import { Assets, Rectangle, Texture, TextureStyle } from 'pixi.js';
import { MaterialId, SpriteId, TileFlag, TileShape } from '../shared/constants';

interface AtlasJsonFrame {
  frame: { x: number; y: number; w: number; h: number };
}

interface AtlasJson {
  frames: Record<string, AtlasJsonFrame>;
}

const ORDERED_SPRITE_NAMES: string[] = [
  'air_void',
  'soil_loam',
  'soil_silt',
  'grass_surface',
  'river_ford',
  'river_deep',
  'stone_wall_sedimentary',
  'stone_floor_sedimentary',
  'stone_wall_granite',
  'stone_floor_granite',
  'ore_copper',
  'ore_iron',
  'ore_gold',
  'gem_cluster',
  'bedrock',
  'ramp_up',
  'stair_up',
  'stair_down',
  'stair_up_down',
  'wall_constructed',
  'floor_constructed',
  'door_wood',
  'tree_oak_trunk',
  'tree_oak_canopy',
  'tree_pine_trunk',
  'tree_pine_canopy',
  'shrub_berry',
  'workshop_woodwright_0',
  'workshop_woodwright_1',
  'workshop_woodwright_2',
  'workshop_woodwright_3',
  'workshop_woodwright_4',
  'workshop_woodwright_5',
  'workshop_woodwright_6',
  'workshop_woodwright_7',
  'workshop_woodwright_8',
  'workshop_stonecutter_0',
  'workshop_stonecutter_1',
  'workshop_stonecutter_2',
  'workshop_stonecutter_3',
  'workshop_stonecutter_4',
  'workshop_stonecutter_5',
  'workshop_stonecutter_6',
  'workshop_stonecutter_7',
  'workshop_stonecutter_8',
  'furniture_cask',
  'furniture_crate',
  'furniture_bunk',
  'furniture_table',
  'stockpile_wood',
  'stockpile_stone',
  'stockpile_food',
  'settler_miner',
  'settler_woodwright',
  'settler_stonecutter',
  'designation_dig',
  'cursor_select',
  'badge_pick',
  'badge_idle',
  // M6 Tile variants & stone details (59..78)
  'grass_surface_1',
  'grass_surface_2',
  'grass_surface_3',
  'soil_loam_1',
  'soil_loam_2',
  'soil_silt_1',
  'soil_silt_2',
  'stone_floor_sedimentary_1',
  'stone_floor_sedimentary_2',
  'stone_floor_sedimentary_3',
  'stone_floor_granite_1',
  'stone_floor_granite_2',
  'stone_floor_granite_3',
  'stone_wall_sedimentary_1',
  'stone_wall_sedimentary_2',
  'stone_wall_granite_1',
  'stone_wall_granite_2',
  'stone_smoothed',
  'stone_engraved',
  'carved_slit',
  // M6 Distinct ores, fuel & gems (79..88)
  'ore_tin',
  'ore_silver',
  'ore_starvein',
  'coal_vein',
  'gem_ruby',
  'gem_emerald',
  'gem_sky',
  'gem_amber',
  'gem_onyx',
  'gem_diamond',
  // M6 Biome trees (89..102)
  'tree_birch_trunk',
  'tree_birch_canopy',
  'tree_palm_trunk',
  'tree_palm_canopy',
  'tree_willow_trunk',
  'tree_willow_canopy',
  'tree_maple_trunk',
  'tree_maple_canopy',
  'tree_cedar_trunk',
  'tree_cedar_canopy',
  'tree_spruce_trunk',
  'tree_spruce_canopy',
  'tree_ironwood_trunk',
  'tree_ironwood_canopy',
  // M6 Remaining 6 workshops 3x3 (103..156)
  'workshop_artisan_0',
  'workshop_artisan_1',
  'workshop_artisan_2',
  'workshop_artisan_3',
  'workshop_artisan_4',
  'workshop_artisan_5',
  'workshop_artisan_6',
  'workshop_artisan_7',
  'workshop_artisan_8',
  'workshop_brewery_0',
  'workshop_brewery_1',
  'workshop_brewery_2',
  'workshop_brewery_3',
  'workshop_brewery_4',
  'workshop_brewery_5',
  'workshop_brewery_6',
  'workshop_brewery_7',
  'workshop_brewery_8',
  'workshop_kitchen_0',
  'workshop_kitchen_1',
  'workshop_kitchen_2',
  'workshop_kitchen_3',
  'workshop_kitchen_4',
  'workshop_kitchen_5',
  'workshop_kitchen_6',
  'workshop_kitchen_7',
  'workshop_kitchen_8',
  'workshop_butcher_0',
  'workshop_butcher_1',
  'workshop_butcher_2',
  'workshop_butcher_3',
  'workshop_butcher_4',
  'workshop_butcher_5',
  'workshop_butcher_6',
  'workshop_butcher_7',
  'workshop_butcher_8',
  'workshop_tannery_0',
  'workshop_tannery_1',
  'workshop_tannery_2',
  'workshop_tannery_3',
  'workshop_tannery_4',
  'workshop_tannery_5',
  'workshop_tannery_6',
  'workshop_tannery_7',
  'workshop_tannery_8',
  'workshop_smithy_0',
  'workshop_smithy_1',
  'workshop_smithy_2',
  'workshop_smithy_3',
  'workshop_smithy_4',
  'workshop_smithy_5',
  'workshop_smithy_6',
  'workshop_smithy_7',
  'workshop_smithy_8',
  // M6 Furniture (157..165)
  'furniture_chair',
  'furniture_chest',
  'furniture_cabinet',
  'furniture_burial_stone',
  'furniture_armor_stand',
  'furniture_weapon_rack',
  'furniture_statue',
  'furniture_anvil',
  'furniture_infirmary_table',
  // M6 Traps (166..168)
  'trap_cage',
  'trap_spike',
  'trap_stonefall',
  // M6 4-stage crops (169..176)
  'crop_stage_0',
  'crop_stage_1',
  'crop_stage_2',
  'crop_stage_3',
  'crop_fungal_0',
  'crop_fungal_1',
  'crop_fungal_2',
  'crop_fungal_3',
  // v1.5 Cavern, reliefs, variants & cavern creatures (177..193)
  'cavern_moss',
  'cavern_moss_1',
  'lantern_cap',
  'spore_stalk',
  'glow_crystal',
  'obsidian_glass',
  'cavern_pool',
  'cavern_stalagmite',
  'stone_relief',
  'grass_surface_4',
  'stone_floor_cavern_1',
  'stone_floor_cavern_2',
  'creature_cave_crawler',
  'creature_spore_bat',
  'creature_silkmoth',
  'creature_stone_stalker',
  'creature_deepscale_wyrm',
];

export interface LoadedAtlas {
  baseTexture: Texture;
  atlasWidth: number;
  atlasHeight: number;
  whitePixelUv: { u: number; v: number };
  byId: Texture[];
  framesById: Array<{ x: number; y: number; w: number; h: number }>;
  byName: Map<string, Texture>;
}

export async function loadTileAtlas(): Promise<LoadedAtlas> {
  TextureStyle.defaultOptions.scaleMode = 'nearest';
  const baseUrl = import.meta.env.BASE_URL;
  const pngUrl = `${baseUrl}assets/tiles/atlas.png`;
  const jsonUrl = `${baseUrl}assets/tiles/atlas.json`;

  const [baseTexture, atlasJson] = await Promise.all([
    Assets.load<Texture>(pngUrl),
    fetch(jsonUrl).then((r) => {
      if (!r.ok) throw new Error(`Failed to load atlas.json: ${r.status}`);
      return r.json() as Promise<AtlasJson>;
    }),
  ]);

  baseTexture.source.scaleMode = 'nearest';

  const byId: Texture[] = [];
  const framesById: Array<{ x: number; y: number; w: number; h: number }> = [];
  const byName = new Map<string, Texture>();

  for (let id = 0; id < ORDERED_SPRITE_NAMES.length; id++) {
    const name = ORDERED_SPRITE_NAMES[id];
    const entry = atlasJson.frames[name];
    const frame = entry?.frame ?? { x: 0, y: 0, w: 16, h: 16 };
    const tex = new Texture({
      source: baseTexture.source,
      frame: new Rectangle(frame.x, frame.y, frame.w, frame.h),
    });
    byId[id] = tex;
    framesById[id] = frame;
    byName.set(name, tex);
  }

  const atlasWidth = baseTexture.width || 256;
  const atlasHeight = baseTexture.height || 256;

  return {
    baseTexture,
    atlasWidth,
    atlasHeight,
    whitePixelUv: {
      u: 50.5 / atlasWidth,
      v: 58.5 / atlasHeight,
    },
    byId,
    framesById,
    byName,
  };
}

/** Deterministic spatial hash for organic tile variation without flicker. */
export function tileSpatialHash(x: number, y: number, z: number): number {
  let h = (x * 374761393 + y * 668265263 + z * 2147483647) | 0;
  h = ((h ^ (h >>> 13)) * 1274126177) | 0;
  return (h ^ (h >>> 16)) >>> 0;
}

const GRASS_VARIANTS = [
  SpriteId.GRASS_SURFACE,
  SpriteId.GRASS_SURFACE_1,
  SpriteId.GRASS_SURFACE_2,
  SpriteId.GRASS_SURFACE_3,
  SpriteId.GRASS_SURFACE_4,
] as const;

const CAVERN_MOSS_VARIANTS = [
  SpriteId.CAVERN_MOSS,
  SpriteId.CAVERN_MOSS_1,
] as const;

const STONE_FLOOR_CAVERN_VARIANTS = [
  SpriteId.STONE_FLOOR_GRANITE,
  SpriteId.STONE_FLOOR_CAVERN_1,
  SpriteId.STONE_FLOOR_CAVERN_2,
  SpriteId.STONE_FLOOR_GRANITE_1,
] as const;

const SOIL_LOAM_VARIANTS = [
  SpriteId.SOIL_LOAM,
  SpriteId.SOIL_LOAM_1,
  SpriteId.SOIL_LOAM_2,
] as const;

const SOIL_SILT_VARIANTS = [
  SpriteId.SOIL_SILT,
  SpriteId.SOIL_SILT_1,
  SpriteId.SOIL_SILT_2,
] as const;

const STONE_FLOOR_SEDIMENTARY_VARIANTS = [
  SpriteId.STONE_FLOOR_SEDIMENTARY,
  SpriteId.STONE_FLOOR_SEDIMENTARY_1,
  SpriteId.STONE_FLOOR_SEDIMENTARY_2,
  SpriteId.STONE_FLOOR_SEDIMENTARY_3,
] as const;

const STONE_FLOOR_GRANITE_VARIANTS = [
  SpriteId.STONE_FLOOR_GRANITE,
  SpriteId.STONE_FLOOR_GRANITE_1,
  SpriteId.STONE_FLOOR_GRANITE_2,
  SpriteId.STONE_FLOOR_GRANITE_3,
] as const;

const STONE_WALL_SEDIMENTARY_VARIANTS = [
  SpriteId.STONE_WALL_SEDIMENTARY,
  SpriteId.STONE_WALL_SEDIMENTARY_1,
  SpriteId.STONE_WALL_SEDIMENTARY_2,
] as const;

const STONE_WALL_GRANITE_VARIANTS = [
  SpriteId.STONE_WALL_GRANITE,
  SpriteId.STONE_WALL_GRANITE_1,
  SpriteId.STONE_WALL_GRANITE_2,
] as const;

function resolveTreeTrunkSpriteId(materialId: number): number {
  switch (materialId) {
    case MaterialId.SILVER_BIRCH:
      return SpriteId.TREE_BIRCH_TRUNK;
    case MaterialId.DUNE_PALM:
      return SpriteId.TREE_PALM_TRUNK;
    case MaterialId.WEEPING_ALDER:
    case MaterialId.BOG_WILLOW:
    case MaterialId.TIDE_MANGROVE:
      return SpriteId.TREE_WILLOW_TRUNK;
    case MaterialId.EMBER_MAPLE:
    case MaterialId.SUNAPPLE_TREE:
    case MaterialId.ASHWOOD_TREE:
      return SpriteId.TREE_MAPLE_TRUNK;
    case MaterialId.STONEHEART_CEDAR:
      return SpriteId.TREE_CEDAR_TRUNK;
    case MaterialId.GLACIER_SPRUCE:
    case MaterialId.FROST_LARCH:
      return SpriteId.TREE_SPRUCE_TRUNK;
    case MaterialId.DEEP_IRONWOOD:
      return SpriteId.TREE_IRONWOOD_TRUNK;
    case MaterialId.HIGHLAND_PINE:
      return SpriteId.TREE_PINE_TRUNK;
    case MaterialId.IRONBARK_OAK:
    default:
      return SpriteId.TREE_OAK_TRUNK;
  }
}

function resolveTreeCanopySpriteId(materialId: number): number {
  switch (materialId) {
    case MaterialId.SILVER_BIRCH:
      return SpriteId.TREE_BIRCH_CANOPY;
    case MaterialId.DUNE_PALM:
      return SpriteId.TREE_PALM_CANOPY;
    case MaterialId.WEEPING_ALDER:
    case MaterialId.BOG_WILLOW:
    case MaterialId.TIDE_MANGROVE:
      return SpriteId.TREE_WILLOW_CANOPY;
    case MaterialId.EMBER_MAPLE:
    case MaterialId.SUNAPPLE_TREE:
    case MaterialId.ASHWOOD_TREE:
      return SpriteId.TREE_MAPLE_CANOPY;
    case MaterialId.STONEHEART_CEDAR:
      return SpriteId.TREE_CEDAR_CANOPY;
    case MaterialId.GLACIER_SPRUCE:
    case MaterialId.FROST_LARCH:
      return SpriteId.TREE_SPRUCE_CANOPY;
    case MaterialId.DEEP_IRONWOOD:
      return SpriteId.TREE_IRONWOOD_CANOPY;
    case MaterialId.HIGHLAND_PINE:
      return SpriteId.TREE_PINE_CANOPY;
    case MaterialId.IRONBARK_OAK:
    default:
      return SpriteId.TREE_OAK_CANOPY;
  }
}

export function resolveTerrainSpriteId(
  shape: number,
  materialId: number,
  flags = 0,
  x = 0,
  y = 0,
  z = 0
): number {
  const hash = tileSpatialHash(x, y, z);

  switch (shape) {
    case TileShape.OPEN_SPACE:
      return SpriteId.AIR_VOID;
    case TileShape.RAMP:
      return SpriteId.RAMP_UP;
    case TileShape.STAIR_UP:
      return SpriteId.STAIR_UP;
    case TileShape.STAIR_DOWN:
      return SpriteId.STAIR_DOWN;
    case TileShape.STAIR_UP_DOWN:
      return SpriteId.STAIR_UP_DOWN;
    case TileShape.FORTIFICATION:
      return SpriteId.CARVED_SLIT;
    case TileShape.RIVER_FORD:
      return materialId === MaterialId.CAVERN_POOL ? SpriteId.CAVERN_POOL : SpriteId.RIVER_FORD;
    case TileShape.RIVER_DEEP:
      return materialId === MaterialId.CAVERN_POOL ? SpriteId.CAVERN_POOL : SpriteId.RIVER_DEEP;
    case TileShape.TREE_TRUNK:
      if (materialId === MaterialId.LANTERN_CAP) return SpriteId.LANTERN_CAP;
      if (materialId === MaterialId.SPORE_STALK) return SpriteId.SPORE_STALK;
      return resolveTreeTrunkSpriteId(materialId);
    case TileShape.TREE_CANOPY:
      if (materialId === MaterialId.LANTERN_CAP) return SpriteId.LANTERN_CAP;
      if (materialId === MaterialId.SPORE_STALK) return SpriteId.SPORE_STALK;
      return resolveTreeCanopySpriteId(materialId);
    case TileShape.CONSTRUCTED_FLOOR:
      if ((flags & TileFlag.ENGRAVED) !== 0) {
        return (hash & 1) === 1 ? SpriteId.STONE_RELIEF : SpriteId.STONE_ENGRAVED;
      }
      if ((flags & TileFlag.SMOOTHED) !== 0) return SpriteId.STONE_SMOOTHED;
      return SpriteId.FLOOR_CONSTRUCTED;
    case TileShape.WALL:
      if ((flags & TileFlag.ENGRAVED) !== 0) {
        return (hash & 1) === 1 ? SpriteId.STONE_RELIEF : SpriteId.STONE_ENGRAVED;
      }
      if ((flags & TileFlag.SMOOTHED) !== 0) return SpriteId.STONE_SMOOTHED;
      switch (materialId) {
        case MaterialId.BEDROCK:
          return SpriteId.BEDROCK;
        case MaterialId.GLOW_CRYSTAL:
          return SpriteId.GLOW_CRYSTAL;
        case MaterialId.OBSIDIAN_GLASS:
          return SpriteId.OBSIDIAN_GLASS;
        case MaterialId.LANTERN_CAP:
          return SpriteId.LANTERN_CAP;
        case MaterialId.SPORE_STALK:
          return SpriteId.SPORE_STALK;
        case MaterialId.GLOOM_MOSS:
          return CAVERN_MOSS_VARIANTS[hash % CAVERN_MOSS_VARIANTS.length];
        case MaterialId.CAVERN_POOL:
          return SpriteId.CAVERN_POOL;
        case MaterialId.BLACKSEAM_COAL:
        case MaterialId.BROWN_LIGNITE:
          return SpriteId.COAL_VEIN;
        case MaterialId.VERDIGRIS_ORE:
        case MaterialId.MALACHITE_ORE:
          return SpriteId.ORE_COPPER;
        case MaterialId.TINSTONE_ORE:
        case MaterialId.ZINCSPAR_ORE:
          return SpriteId.ORE_TIN;
        case MaterialId.RUSTSPIRE_ORE:
        case MaterialId.REDHEMATITE_ORE:
          return SpriteId.ORE_IRON;
        case MaterialId.GLIMMERVEIN_ORE:
        case MaterialId.LEADGLANCE_ORE:
        case MaterialId.NICKELSPAR_ORE:
          return SpriteId.ORE_SILVER;
        case MaterialId.SUNFLAKE_ORE:
          return SpriteId.ORE_GOLD;
        case MaterialId.STARVEIN_ORE:
          return SpriteId.ORE_STARVEIN;
        case MaterialId.BLOODRUBY_CLUSTER:
          return SpriteId.GEM_RUBY;
        case MaterialId.FORESTEMERALD_CLUSTER:
          return SpriteId.GEM_EMERALD;
        case MaterialId.SKYGEM_CLUSTER:
          return SpriteId.GEM_SKY;
        case MaterialId.SUNAMBER_CLUSTER:
          return SpriteId.GEM_AMBER;
        case MaterialId.NIGHTONYX_CLUSTER:
          return SpriteId.GEM_ONYX;
        case MaterialId.STARLIGHT_DIAMOND_CLUSTER:
          return SpriteId.GEM_DIAMOND;
        case MaterialId.SPECKLE_GRANITE:
        case MaterialId.DARK_GABBRO:
        case MaterialId.GRAY_DIORITE:
        case MaterialId.RED_GRANITE:
        case MaterialId.QUARRY_SLATE:
        case MaterialId.BANDED_GNEISS:
        case MaterialId.VEINED_MARBLE:
        case MaterialId.MICA_SCHIST:
        case MaterialId.STARQUARTZ:
        case MaterialId.SERPENTINE_STONE:
        case MaterialId.ASHBASALT:
        case MaterialId.FELSITE_ROCK:
        case MaterialId.DARKGLASS:
        case MaterialId.PUMICE_TUFF:
          if (z <= 34 && (hash & 0x1f) === 0) return SpriteId.CAVERN_STALAGMITE;
          return STONE_WALL_GRANITE_VARIANTS[hash % STONE_WALL_GRANITE_VARIANTS.length];
        case MaterialId.TOPSOIL_LOAM:
        case MaterialId.PEAT:
        case MaterialId.POTTERS_CLAY:
          return SOIL_LOAM_VARIANTS[hash % SOIL_LOAM_VARIANTS.length];
        case MaterialId.RIVER_SILT:
        case MaterialId.DUNE_SAND:
          return SOIL_SILT_VARIANTS[hash % SOIL_SILT_VARIANTS.length];
        case MaterialId.SUPPLY_CART:
          return SpriteId.FURNITURE_CRATE;
        case MaterialId.DRESSED_STONE:
        case MaterialId.TIMBER_PLANK:
          return SpriteId.WALL_CONSTRUCTED;
        default:
          if (z <= 34 && (hash & 0x1f) === 0) return SpriteId.CAVERN_STALAGMITE;
          return STONE_WALL_SEDIMENTARY_VARIANTS[hash % STONE_WALL_SEDIMENTARY_VARIANTS.length];
      }
    case TileShape.FLOOR:
    default:
      if ((flags & TileFlag.ENGRAVED) !== 0) {
        return (hash & 1) === 1 ? SpriteId.STONE_RELIEF : SpriteId.STONE_ENGRAVED;
      }
      if ((flags & TileFlag.SMOOTHED) !== 0) return SpriteId.STONE_SMOOTHED;
      switch (materialId) {
        case MaterialId.GRASS_TURF:
          return GRASS_VARIANTS[hash % GRASS_VARIANTS.length];
        case MaterialId.GLOOM_MOSS:
          return CAVERN_MOSS_VARIANTS[hash % CAVERN_MOSS_VARIANTS.length];
        case MaterialId.LANTERN_CAP:
          return SpriteId.LANTERN_CAP;
        case MaterialId.SPORE_STALK:
          return SpriteId.SPORE_STALK;
        case MaterialId.GLOW_CRYSTAL:
          return SpriteId.GLOW_CRYSTAL;
        case MaterialId.OBSIDIAN_GLASS:
          return SpriteId.OBSIDIAN_GLASS;
        case MaterialId.CAVERN_POOL:
          return SpriteId.CAVERN_POOL;
        case MaterialId.CRIMSONBERRY_SHRUB:
        case MaterialId.GOLDSTALK_SHRUB:
        case MaterialId.FLAXREED_SHRUB:
        case MaterialId.BITTERROOT_SHRUB:
        case MaterialId.SUNPLUM_SHRUB:
        case MaterialId.SAFFRONPETAL_SHRUB:
          return SpriteId.SHRUB_BERRY;
        case MaterialId.TOPSOIL_LOAM:
        case MaterialId.PEAT:
        case MaterialId.POTTERS_CLAY:
          return SOIL_LOAM_VARIANTS[hash % SOIL_LOAM_VARIANTS.length];
        case MaterialId.RIVER_SILT:
        case MaterialId.DUNE_SAND:
          return SOIL_SILT_VARIANTS[hash % SOIL_SILT_VARIANTS.length];
        case MaterialId.SPECKLE_GRANITE:
        case MaterialId.DARK_GABBRO:
        case MaterialId.GRAY_DIORITE:
        case MaterialId.RED_GRANITE:
        case MaterialId.QUARRY_SLATE:
        case MaterialId.BANDED_GNEISS:
        case MaterialId.VEINED_MARBLE:
        case MaterialId.MICA_SCHIST:
        case MaterialId.STARQUARTZ:
        case MaterialId.SERPENTINE_STONE:
        case MaterialId.ASHBASALT:
        case MaterialId.FELSITE_ROCK:
        case MaterialId.DARKGLASS:
        case MaterialId.PUMICE_TUFF:
        case MaterialId.BEDROCK:
          if (z <= 34 && (flags & TileFlag.OUTSIDE) === 0) {
            return STONE_FLOOR_CAVERN_VARIANTS[hash % STONE_FLOOR_CAVERN_VARIANTS.length];
          }
          return STONE_FLOOR_GRANITE_VARIANTS[hash % STONE_FLOOR_GRANITE_VARIANTS.length];
        case MaterialId.SILT_SHALE:
        case MaterialId.DUNESAND_ROCK:
        case MaterialId.MUDSHALE:
        case MaterialId.CHALKSTONE:
        case MaterialId.WHITESTONE:
        case MaterialId.DOLOSTONE:
        case MaterialId.FLINTROCK:
        case MaterialId.CALCITE_SPAR:
        case MaterialId.RED_SANDSTONE:
        case MaterialId.BLACKSEAM_COAL:
        case MaterialId.BROWN_LIGNITE:
        case MaterialId.VERDIGRIS_ORE:
        case MaterialId.TINSTONE_ORE:
        case MaterialId.RUSTSPIRE_ORE:
        case MaterialId.GLIMMERVEIN_ORE:
        case MaterialId.SUNFLAKE_ORE:
        case MaterialId.MALACHITE_ORE:
        case MaterialId.REDHEMATITE_ORE:
        case MaterialId.LEADGLANCE_ORE:
        case MaterialId.ZINCSPAR_ORE:
        case MaterialId.NICKELSPAR_ORE:
        case MaterialId.STARVEIN_ORE:
        case MaterialId.SKYGEM_CLUSTER:
        case MaterialId.BLOODRUBY_CLUSTER:
        case MaterialId.FORESTEMERALD_CLUSTER:
        case MaterialId.SUNAMBER_CLUSTER:
        case MaterialId.NIGHTONYX_CLUSTER:
        case MaterialId.STARLIGHT_DIAMOND_CLUSTER:
          return STONE_FLOOR_SEDIMENTARY_VARIANTS[hash % STONE_FLOOR_SEDIMENTARY_VARIANTS.length];
        case MaterialId.SUPPLY_CART:
          return SpriteId.FURNITURE_CRATE;
        case MaterialId.TIMBER_PLANK:
        case MaterialId.DRESSED_STONE:
          return SpriteId.FLOOR_CONSTRUCTED;
        default:
          return GRASS_VARIANTS[hash % GRASS_VARIANTS.length];
      }
  }
}

const WORKSHOP_BASE_SPRITES = [
  SpriteId.WORKSHOP_WOODWRIGHT_0,
  SpriteId.WORKSHOP_STONECUTTER_0,
  SpriteId.WORKSHOP_ARTISAN_0,
  SpriteId.WORKSHOP_BREWERY_0,
  SpriteId.WORKSHOP_KITCHEN_0,
  SpriteId.WORKSHOP_BUTCHER_0,
  SpriteId.WORKSHOP_TANNERY_0,
  SpriteId.WORKSHOP_SMITHY_0,
] as const;

export function resolveWorkshopSpriteId(wsIdx: number, subIdx = 4): number {
  const base = WORKSHOP_BASE_SPRITES[wsIdx];
  if (base === undefined) return 0;
  return base + Math.max(0, Math.min(8, subIdx));
}

const FURNITURE_SPRITES = [
  SpriteId.FURNITURE_BUNK, // 0: bunk
  SpriteId.FURNITURE_TABLE, // 1: table
  SpriteId.FURNITURE_INFIRMARY_TABLE, // 2: infirmary_table
  SpriteId.FURNITURE_CHAIR, // 3: seat
  SpriteId.DOOR_WOOD, // 4: doorway
  SpriteId.FURNITURE_CHEST, // 5: chest
  SpriteId.FURNITURE_CABINET, // 6: cabinet
  SpriteId.FURNITURE_BURIAL_STONE, // 7: burial_stone
  SpriteId.FURNITURE_ARMOR_STAND, // 8: armor_pedestal
  SpriteId.FURNITURE_WEAPON_RACK, // 9: weapon_rack
  SpriteId.FURNITURE_STATUE, // 10: statue
  SpriteId.FURNITURE_ANVIL, // 11: anvil
] as const;

export function resolveFurnitureSpriteId(furnIdx: number): number {
  return FURNITURE_SPRITES[furnIdx] ?? 0;
}

const TRAP_SPRITES = [
  SpriteId.TRAP_CAGE,
  SpriteId.TRAP_SPIKE,
  SpriteId.TRAP_STONEFALL,
] as const;

export function resolveTrapSpriteId(trapIdx: number): number {
  return TRAP_SPRITES[trapIdx] ?? 0;
}

export function resolveCropSpriteId(cropOffset: number): number {
  const isFungal = cropOffset < 6;
  const stage = cropOffset % 4;
  return (isFungal ? SpriteId.CROP_FUNGAL_0 : SpriteId.CROP_STAGE_0) + stage;
}
