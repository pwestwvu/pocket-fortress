import { Container, Sprite } from 'pixi.js';
import { DB32, EntityKind, SpriteId, TILE_PX } from '../shared/constants';
import { type EntityDelta, readEntityRecord } from '../shared/protocol';
import type { LoadedAtlas } from './AtlasLoader';

interface PooledEntitySprite {
  root: Container;
  body: Sprite;
  badge: Sprite;
  z: number;
}

export class EntityLayer {
  readonly container = new Container();
  private pool = new Map<number, PooledEntitySprite>();
  private atlas: LoadedAtlas;
  private activeZ = 3;

  constructor(atlas: LoadedAtlas) {
    this.atlas = atlas;
  }

  setActiveZ(z: number): void {
    this.activeZ = z;
    for (const item of this.pool.values()) {
      this.applyZVisibility(item);
    }
  }

  clear(): void {
    for (const item of this.pool.values()) {
      this.container.removeChild(item.root);
      item.root.destroy({ children: true });
    }
    this.pool.clear();
  }

  applyDelta(delta: EntityDelta): void {
    const removed = new Uint32Array(delta.removedIdsBuffer);
    for (let i = 0; i < removed.length; i++) {
      const id = removed[i];
      const existing = this.pool.get(id);
      if (existing) {
        this.container.removeChild(existing.root);
        existing.root.destroy({ children: true });
        this.pool.delete(id);
      }
    }

    const view = new DataView(delta.recordsBuffer);
    for (let i = 0; i < delta.count; i++) {
      const rec = readEntityRecord(view, i);
      let item = this.pool.get(rec.id);
      if (!item) {
        const root = new Container();
        const body = new Sprite(
          this.atlas.byId[rec.sprite] ?? this.atlas.byId[SpriteId.SETTLER_MINER]
        );
        body.width = TILE_PX;
        body.height = TILE_PX;

        const badge = new Sprite(this.atlas.byId[SpriteId.BADGE_IDLE]);
        badge.width = 10;
        badge.height = 10;
        badge.x = 6;
        badge.y = -4;
        badge.visible = false;

        root.addChild(body, badge);
        this.container.addChild(root);
        item = { root, body, badge, z: rec.z };
        this.pool.set(rec.id, item);
      }

      item.z = rec.z;
      item.root.x = Math.round((rec.xFp / 256) * TILE_PX);
      item.root.y = Math.round((rec.yFp / 256) * TILE_PX);

      const tex = this.atlas.byId[rec.sprite];
      if (tex && item.body.texture !== tex) {
        item.body.texture = tex;
      }

      if (rec.badge > 0 && this.atlas.byId[rec.badge]) {
        item.badge.texture = this.atlas.byId[rec.badge];
        item.badge.visible = true;
      } else {
        item.badge.visible = false;
      }

      if (rec.selected) {
        item.body.tint = DB32.BRIGHT_GOLD;
      } else if (rec.hostile || rec.kind === EntityKind.RAIDER) {
        item.body.tint = DB32.CORAL_RED;
      } else if (
        rec.kind === EntityKind.WILDLIFE &&
        rec.sprite < SpriteId.CREATURE_CAVE_CRAWLER
      ) {
        item.body.tint = DB32.WARM_SAND;
      } else if (rec.kind === EntityKind.TRADER || rec.kind === EntityKind.PACK_BEAST) {
        item.body.tint = DB32.BRIGHT_GOLD;
      } else {
        item.body.tint = 0xffffff;
      }
      this.applyZVisibility(item);
    }
  }

  private applyZVisibility(item: PooledEntitySprite): void {
    if (item.z === this.activeZ) {
      item.root.visible = true;
      item.root.alpha = 1;
    } else if (item.z === this.activeZ - 1) {
      item.root.visible = true;
      item.root.alpha = 0.5;
    } else {
      item.root.visible = false;
    }
  }
}
