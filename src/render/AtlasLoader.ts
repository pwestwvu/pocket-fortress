import { Assets, Rectangle, Texture, TextureStyle } from 'pixi.js';
import { MaterialId, SpriteId, TileShape } from '../shared/constants';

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
];

export interface LoadedAtlas {
  baseTexture: Texture;
  atlasWidth: number;
  atlasHeight: number;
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

  return {
    baseTexture,
    atlasWidth: baseTexture.width || 128,
    atlasHeight: baseTexture.height || 128,
    byId,
    framesById,
    byName,
  };
}

export function resolveTerrainSpriteId(shape: number, materialId: number): number {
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
    case TileShape.RIVER_FORD:
      return SpriteId.RIVER_FORD;
    case TileShape.RIVER_DEEP:
      return SpriteId.RIVER_DEEP;
    case TileShape.TREE_TRUNK:
      return materialId === MaterialId.HIGHLAND_PINE ||
        materialId === MaterialId.FROST_LARCH
        ? SpriteId.TREE_PINE_TRUNK
        : SpriteId.TREE_OAK_TRUNK;
    case TileShape.TREE_CANOPY:
      return materialId === MaterialId.HIGHLAND_PINE ||
        materialId === MaterialId.FROST_LARCH
        ? SpriteId.TREE_PINE_CANOPY
        : SpriteId.TREE_OAK_CANOPY;
    case TileShape.CONSTRUCTED_FLOOR:
      return SpriteId.FLOOR_CONSTRUCTED;
    case TileShape.WALL:
      switch (materialId) {
        case MaterialId.BEDROCK:
        case MaterialId.BLACKSEAM_COAL:
        case MaterialId.BROWN_LIGNITE:
          return SpriteId.BEDROCK;
        case MaterialId.VERDIGRIS_ORE:
          return SpriteId.ORE_COPPER;
        case MaterialId.RUSTSPIRE_ORE:
        case MaterialId.TINSTONE_ORE:
          return SpriteId.ORE_IRON;
        case MaterialId.SUNFLAKE_ORE:
        case MaterialId.GLIMMERVEIN_ORE:
          return SpriteId.ORE_GOLD;
        case MaterialId.SKYGEM_CLUSTER:
        case MaterialId.BLOODRUBY_CLUSTER:
        case MaterialId.FORESTEMERALD_CLUSTER:
        case MaterialId.SUNAMBER_CLUSTER:
        case MaterialId.NIGHTONYX_CLUSTER:
        case MaterialId.STARLIGHT_DIAMOND_CLUSTER:
          return SpriteId.GEM_CLUSTER;
        case MaterialId.SPECKLE_GRANITE:
        case MaterialId.DARK_GABBRO:
        case MaterialId.GRAY_DIORITE:
        case MaterialId.QUARRY_SLATE:
        case MaterialId.BANDED_GNEISS:
        case MaterialId.VEINED_MARBLE:
        case MaterialId.MICA_SCHIST:
        case MaterialId.STARQUARTZ:
        case MaterialId.ASHBASALT:
        case MaterialId.FELSITE_ROCK:
        case MaterialId.DARKGLASS:
          return SpriteId.STONE_WALL_GRANITE;
        case MaterialId.TOPSOIL_LOAM:
        case MaterialId.PEAT:
        case MaterialId.POTTERS_CLAY:
          return SpriteId.SOIL_LOAM;
        case MaterialId.RIVER_SILT:
        case MaterialId.DUNE_SAND:
          return SpriteId.SOIL_SILT;
        case MaterialId.SUPPLY_CART:
          return SpriteId.FURNITURE_CRATE;
        case MaterialId.DRESSED_STONE:
        case MaterialId.TIMBER_PLANK:
          return SpriteId.WALL_CONSTRUCTED;
        default:
          return SpriteId.STONE_WALL_SEDIMENTARY;
      }
    case TileShape.FLOOR:
    default:
      switch (materialId) {
        case MaterialId.GRASS_TURF:
          return SpriteId.GRASS_SURFACE;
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
          return SpriteId.SOIL_LOAM;
        case MaterialId.RIVER_SILT:
        case MaterialId.DUNE_SAND:
          return SpriteId.SOIL_SILT;
        case MaterialId.SPECKLE_GRANITE:
        case MaterialId.DARK_GABBRO:
        case MaterialId.GRAY_DIORITE:
        case MaterialId.QUARRY_SLATE:
        case MaterialId.BANDED_GNEISS:
        case MaterialId.VEINED_MARBLE:
        case MaterialId.MICA_SCHIST:
        case MaterialId.STARQUARTZ:
        case MaterialId.ASHBASALT:
        case MaterialId.FELSITE_ROCK:
        case MaterialId.DARKGLASS:
        case MaterialId.BEDROCK:
          return SpriteId.STONE_FLOOR_GRANITE;
        case MaterialId.SILT_SHALE:
        case MaterialId.DUNESAND_ROCK:
        case MaterialId.MUDSHALE:
        case MaterialId.CHALKSTONE:
        case MaterialId.WHITESTONE:
        case MaterialId.DOLOSTONE:
        case MaterialId.FLINTROCK:
        case MaterialId.BLACKSEAM_COAL:
        case MaterialId.BROWN_LIGNITE:
        case MaterialId.VERDIGRIS_ORE:
        case MaterialId.TINSTONE_ORE:
        case MaterialId.RUSTSPIRE_ORE:
        case MaterialId.GLIMMERVEIN_ORE:
        case MaterialId.SUNFLAKE_ORE:
        case MaterialId.SKYGEM_CLUSTER:
        case MaterialId.BLOODRUBY_CLUSTER:
        case MaterialId.FORESTEMERALD_CLUSTER:
        case MaterialId.SUNAMBER_CLUSTER:
        case MaterialId.NIGHTONYX_CLUSTER:
        case MaterialId.STARLIGHT_DIAMOND_CLUSTER:
          return SpriteId.STONE_FLOOR_SEDIMENTARY;
        case MaterialId.SUPPLY_CART:
          return SpriteId.FURNITURE_CRATE;
        case MaterialId.TIMBER_PLANK:
        case MaterialId.DRESSED_STONE:
          return SpriteId.FLOOR_CONSTRUCTED;
        default:
          return SpriteId.GRASS_SURFACE;
      }
  }
}
