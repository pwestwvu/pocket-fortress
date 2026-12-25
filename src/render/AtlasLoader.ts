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
      return materialId === MaterialId.HIGHLAND_PINE
        ? SpriteId.TREE_PINE_TRUNK
        : SpriteId.TREE_OAK_TRUNK;
    case TileShape.TREE_CANOPY:
      return materialId === MaterialId.HIGHLAND_PINE
        ? SpriteId.TREE_PINE_CANOPY
        : SpriteId.TREE_OAK_CANOPY;
    case TileShape.CONSTRUCTED_FLOOR:
      return SpriteId.FLOOR_CONSTRUCTED;
    case TileShape.WALL:
      switch (materialId) {
        case MaterialId.BEDROCK:
          return SpriteId.BEDROCK;
        case MaterialId.VERDIGRIS_ORE:
          return SpriteId.ORE_COPPER;
        case MaterialId.RUSTSPIRE_ORE:
          return SpriteId.ORE_IRON;
        case MaterialId.SUNFLAKE_ORE:
          return SpriteId.ORE_GOLD;
        case MaterialId.SKYGEM_CLUSTER:
          return SpriteId.GEM_CLUSTER;
        case MaterialId.SPECKLE_GRANITE:
          return SpriteId.STONE_WALL_GRANITE;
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
        case MaterialId.CRIMSONBERRY_SHRUB:
          return SpriteId.GRASS_SURFACE;
        case MaterialId.TOPSOIL_LOAM:
          return SpriteId.SOIL_LOAM;
        case MaterialId.RIVER_SILT:
          return SpriteId.SOIL_SILT;
        case MaterialId.SPECKLE_GRANITE:
          return SpriteId.STONE_FLOOR_GRANITE;
        case MaterialId.SILT_SHALE:
          return SpriteId.STONE_FLOOR_SEDIMENTARY;
        case MaterialId.TIMBER_PLANK:
        case MaterialId.DRESSED_STONE:
          return SpriteId.FLOOR_CONSTRUCTED;
        default:
          return SpriteId.GRASS_SURFACE;
      }
  }
}
