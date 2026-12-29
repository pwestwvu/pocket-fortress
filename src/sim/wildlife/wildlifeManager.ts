import {
  BiomeId,
  type BiomeIdValue,
  CAVERN_CREATURE_CAP,
  CAVERN_SPECIES,
  EntityKind,
  ItemKind,
  LaborId,
  MAP_HEIGHT,
  MAP_WIDTH,
  MAX_WILD_CAP,
  MaterialId,
  SkillId,
  type SkillIdValue,
  type SpeciesMeta,
  SpriteId,
  StockpileCategory,
  WILDLIFE_SPECIES,
} from '../../shared/constants';
import type { Mulberry32 } from '../../shared/rng';
import type { CavernAnchor, UiAlert } from '../../shared/types';
import type { CombatManager } from '../combat/combatManager';
import type { ItemStore } from '../items/itemStore';
import type { LaborManager } from '../labors/laborManager';
import type { NeedsMoodManager } from '../needs/needsMoodManager';
import type { SerializedEntity } from '../serialization';
import { awardSkillXp } from '../workshops/skillQuality';
import type { WorldGrid } from '../world/WorldGrid';
import { isWalkable as isTileWalkable } from '../world/geometry';

export interface WildlifeEntity {
  id: number;
  speciesId: string;
  label: string;
  category: 'prey' | 'pilferer' | 'predator';
  sprite: number;
  x: number;
  y: number;
  z: number;
  xFp: number;
  yFp: number;
  facing: number;
  hp: number;
  maxHp: number;
  hpPct: number;
  speed: number;
  baseDamage: number;
  damageType: 'slash' | 'pierce' | 'crush';
  aggressive: boolean;
  meatYield: number;
  hideYield: number;
  boneYield: number;
  targetX: number;
  targetY: number;
  pauseTicks: number;
  stolenItemId?: number;
  fleeing?: boolean;
  attackCooldown: number;
  cavernLayer?: 1 | 2;
}

const DEFAULT_BIOMES: readonly BiomeIdValue[] = [
  BiomeId.FOREST,
  BiomeId.GRASSLAND,
  BiomeId.HIGHLAND_HILLS,
];

function spriteForWildlifeCategory(category: 'prey' | 'pilferer' | 'predator'): number {
  if (category === 'predator') return SpriteId.SETTLER_MINER;
  if (category === 'pilferer') return SpriteId.SETTLER_WOODWRIGHT;
  return SpriteId.SETTLER_STONECUTTER;
}

function spriteForSpecies(speciesId: string, category: 'prey' | 'pilferer' | 'predator'): number {
  switch (speciesId) {
    case 'blind_cave_crawler':
      return SpriteId.CREATURE_CAVE_CRAWLER;
    case 'spore_bat':
      return SpriteId.CREATURE_SPORE_BAT;
    case 'silkmoth':
      return SpriteId.CREATURE_SILKMOTH;
    case 'stone_stalker':
      return SpriteId.CREATURE_STONE_STALKER;
    case 'deepscale_wyrm':
      return SpriteId.CREATURE_DEEPSCALE_WYRM;
    default:
      return spriteForWildlifeCategory(category);
  }
}

export class WildlifeManager {
  private nextId = 10000;
  private animals: WildlifeEntity[] = [];
  private localBiomes: BiomeIdValue[] = [...DEFAULT_BIOMES];
  private cavernAnchors: CavernAnchor[] = [];
  private pendingRemovedIds: number[] = [];

  clear(): void {
    this.nextId = 10000;
    this.animals = [];
    this.localBiomes = [...DEFAULT_BIOMES];
    this.cavernAnchors = [];
    this.pendingRemovedIds = [];
  }

  setLocalBiomes(biomes: readonly BiomeIdValue[]): void {
    this.localBiomes = biomes.length > 0 ? [...biomes] : [...DEFAULT_BIOMES];
  }

  getLocalBiomes(): BiomeIdValue[] {
    return [...this.localBiomes];
  }

  getCavernAnchors(): CavernAnchor[] {
    return this.cavernAnchors.map((a) => ({ ...a }));
  }

  getAnimals(): WildlifeEntity[] {
    return this.animals;
  }

  getCount(): number {
    return this.animals.length;
  }

  getCavernCount(): number {
    let count = 0;
    for (let i = 0; i < this.animals.length; i++) {
      if (this.animals[i].cavernLayer !== undefined) count++;
    }
    return count;
  }

  getSurfaceCount(): number {
    let count = 0;
    for (let i = 0; i < this.animals.length; i++) {
      if (this.animals[i].cavernLayer === undefined) count++;
    }
    return count;
  }

  getAnimalById(id: number): WildlifeEntity | undefined {
    return this.animals.find((a) => a.id === id);
  }

  getAnimalAt(x: number, y: number, z: number): WildlifeEntity | undefined {
    return this.animals.find((a) => a.z === z && a.x === x && a.y === y);
  }

  drainRemovedIds(): number[] {
    if (this.pendingRemovedIds.length === 0) return [];
    const out = [...this.pendingRemovedIds];
    this.pendingRemovedIds.length = 0;
    return out;
  }

  private getMatchingSpecies(): SpeciesMeta[] {
    const matching = WILDLIFE_SPECIES.filter((s) =>
      s.biomes.some((b) => this.localBiomes.includes(b))
    );
    return matching.length > 0 ? matching : [...WILDLIFE_SPECIES];
  }

  spawnSpecies(
    speciesId: string,
    x: number,
    y: number,
    z: number
  ): WildlifeEntity | null {
    const meta =
      WILDLIFE_SPECIES.find((s) => s.id === speciesId) ??
      CAVERN_SPECIES.find((s) => s.id === speciesId);
    if (!meta) return null;
    if (meta.cavernLayer !== undefined) {
      if (this.getCavernCount() >= CAVERN_CREATURE_CAP) return null;
    } else {
      if (this.getSurfaceCount() >= MAX_WILD_CAP) return null;
    }
    const cx = Math.max(0, Math.min(MAP_WIDTH - 1, Math.floor(x)));
    const cy = Math.max(0, Math.min(MAP_HEIGHT - 1, Math.floor(y)));
    const entity: WildlifeEntity = {
      id: this.nextId++,
      speciesId: meta.id,
      label: meta.label,
      category: meta.category === 'raider' ? 'predator' : meta.category,
      sprite: spriteForSpecies(
        meta.id,
        meta.category === 'raider' ? 'predator' : meta.category
      ),
      x: cx,
      y: cy,
      z,
      xFp: cx * 256,
      yFp: cy * 256,
      facing: 0,
      hp: meta.hp,
      maxHp: meta.hp,
      hpPct: 100,
      speed: meta.speed,
      baseDamage: meta.baseDamage,
      damageType: meta.damageType,
      aggressive: meta.aggressive,
      meatYield: meta.meatYield,
      hideYield: meta.hideYield,
      boneYield: meta.boneYield,
      targetX: cx,
      targetY: cy,
      pauseTicks: 0,
      attackCooldown: 0,
      ...(meta.cavernLayer !== undefined ? { cavernLayer: meta.cavernLayer } : {}),
    };
    this.animals.push(entity);
    return entity;
  }

  spawnNearEdge(
    grid: WorldGrid,
    surfaceZ: number,
    rng: Mulberry32,
    speciesId?: string
  ): WildlifeEntity | null {
    if (this.getSurfaceCount() >= MAX_WILD_CAP) return null;
    const pool = this.getMatchingSpecies();
    const meta = speciesId
      ? WILDLIFE_SPECIES.find((s) => s.id === speciesId) ?? pool[0]
      : pool[rng.nextInt(0, pool.length - 1)];
    if (!meta) return null;

    for (let attempt = 0; attempt < 24; attempt++) {
      const edge = rng.nextInt(0, 3);
      let x = 2;
      let y = 2;
      if (edge === 0) {
        x = rng.nextInt(1, 5);
        y = rng.nextInt(4, MAP_HEIGHT - 5);
      } else if (edge === 1) {
        x = rng.nextInt(MAP_WIDTH - 6, MAP_WIDTH - 2);
        y = rng.nextInt(4, MAP_HEIGHT - 5);
      } else if (edge === 2) {
        x = rng.nextInt(4, MAP_WIDTH - 5);
        y = rng.nextInt(1, 5);
      } else {
        x = rng.nextInt(4, MAP_WIDTH - 5);
        y = rng.nextInt(MAP_HEIGHT - 6, MAP_HEIGHT - 2);
      }
      if (isTileWalkable(grid, x, y, surfaceZ)) {
        return this.spawnSpecies(meta.id, x, y, surfaceZ);
      }
    }
    return null;
  }

  private findWalkableNearAnchor(
    grid: WorldGrid,
    anchor: CavernAnchor,
    rng: Mulberry32
  ): { x: number; y: number; z: number } | null {
    if (isTileWalkable(grid, anchor.x, anchor.y, anchor.z)) {
      return { x: anchor.x, y: anchor.y, z: anchor.z };
    }
    for (let attempt = 0; attempt < 12; attempt++) {
      const nx = Math.max(1, Math.min(MAP_WIDTH - 2, anchor.x + rng.nextInt(-2, 2)));
      const ny = Math.max(1, Math.min(MAP_HEIGHT - 2, anchor.y + rng.nextInt(-2, 2)));
      if (isTileWalkable(grid, nx, ny, anchor.z)) {
        return { x: nx, y: ny, z: anchor.z };
      }
    }
    return null;
  }

  spawnCavernEcology(
    grid: WorldGrid,
    anchors: readonly CavernAnchor[],
    rng: Mulberry32
  ): WildlifeEntity[] {
    this.cavernAnchors = anchors.map((a) => ({ ...a }));
    const spawned: WildlifeEntity[] = [];
    if (this.cavernAnchors.length === 0) return spawned;

    const layer1Anchors = this.cavernAnchors.filter((a) => a.layer === 1);
    const layer2Anchors = this.cavernAnchors.filter((a) => a.layer === 2);
    const layer1Species = CAVERN_SPECIES.filter((s) => s.cavernLayer === 1);
    const layer2Species = CAVERN_SPECIES.filter((s) => s.cavernLayer === 2);

    const targetLayer1 =
      layer1Anchors.length > 0 && layer2Anchors.length > 0
        ? Math.floor(CAVERN_CREATURE_CAP / 2)
        : layer1Anchors.length > 0
          ? CAVERN_CREATURE_CAP
          : 0;

    for (let i = 0; i < targetLayer1 && this.getCavernCount() < CAVERN_CREATURE_CAP; i++) {
      const anchor = layer1Anchors[i % layer1Anchors.length];
      const pos = this.findWalkableNearAnchor(grid, anchor, rng);
      if (!pos) continue;
      const spec = layer1Species[rng.nextInt(0, layer1Species.length - 1)];
      const ent = this.spawnSpecies(spec.id, pos.x, pos.y, pos.z);
      if (ent) spawned.push(ent);
    }

    for (
      let i = 0;
      i < CAVERN_CREATURE_CAP &&
      layer2Anchors.length > 0 &&
      this.getCavernCount() < CAVERN_CREATURE_CAP;
      i++
    ) {
      const anchor = layer2Anchors[i % layer2Anchors.length];
      const pos = this.findWalkableNearAnchor(grid, anchor, rng);
      if (!pos) continue;
      const spec = layer2Species[rng.nextInt(0, layer2Species.length - 1)];
      const ent = this.spawnSpecies(spec.id, pos.x, pos.y, pos.z);
      if (ent) spawned.push(ent);
    }

    return spawned;
  }

  spawnDeepCavernReplacement(
    grid: WorldGrid,
    rng: Mulberry32
  ): WildlifeEntity | null {
    if (this.getCavernCount() >= CAVERN_CREATURE_CAP) return null;
    const layer2Anchors = this.cavernAnchors.filter((a) => a.layer === 2);
    if (layer2Anchors.length === 0) return null;
    const layer2Species = CAVERN_SPECIES.filter((s) => s.cavernLayer === 2);
    if (layer2Species.length === 0) return null;

    for (let attempt = 0; attempt < 8; attempt++) {
      const anchor = layer2Anchors[rng.nextInt(0, layer2Anchors.length - 1)];
      const pos = this.findWalkableNearAnchor(grid, anchor, rng);
      if (!pos) continue;
      const spec = layer2Species[rng.nextInt(0, layer2Species.length - 1)];
      return this.spawnSpecies(spec.id, pos.x, pos.y, pos.z);
    }
    return null;
  }

  killAnimal(
    animal: WildlifeEntity,
    itemStore: ItemStore,
    combatManager: CombatManager
  ): void {
    const idx = this.animals.findIndex((a) => a.id === animal.id);
    if (idx < 0) return;
    this.animals.splice(idx, 1);
    this.pendingRemovedIds.push(animal.id);
    combatManager.removeUnitState(animal.id);

    // Drop stolen item if pilferer was carrying one
    if (animal.stolenItemId !== undefined) {
      itemStore.moveItem(animal.stolenItemId, animal.x, animal.y, animal.z);
    }

    // Drop Animal Carcass (ItemKind.CORPSE) for hauling to Butcher's Block
    itemStore.spawnItem({
      kind: ItemKind.CORPSE,
      category: StockpileCategory.REFUSE_CORPSES,
      materialId: MaterialId.SPECKLE_GRANITE,
      label: `${animal.label} Carcass`,
      x: animal.x,
      y: animal.y,
      z: animal.z,
      stackCount: 1,
    });
  }

  applyDamageToAnimal(
    animal: WildlifeEntity,
    damage: number,
    itemStore: ItemStore,
    combatManager: CombatManager
  ): boolean {
    animal.hp = Math.max(0, animal.hp - damage);
    animal.hpPct = Math.max(0, Math.round((animal.hp / Math.max(1, animal.maxHp)) * 100));
    if (animal.hp <= 0) {
      this.killAnimal(animal, itemStore, combatManager);
      return true;
    }
    return false;
  }

  stepTick(
    grid: WorldGrid,
    surfaceZ: number,
    tick: number,
    rng: Mulberry32,
    settlers: SerializedEntity[],
    itemStore: ItemStore,
    combatManager: CombatManager,
    laborManager: LaborManager,
    needsMoodManager: NeedsMoodManager,
    alerts: UiAlert[],
    onSettlerDeath: (unitId: number, x: number, y: number, z: number) => void
  ): void {
    // Periodic biome-aware surface wildlife spawning near map edges (starts at tick 120)
    if (tick >= 120 && tick % 180 === 120 && this.getSurfaceCount() < Math.min(MAX_WILD_CAP, 12)) {
      if (tick < 3600) {
        const preyPool = this.getMatchingSpecies().filter((s) => s.category === 'prey');
        const pick = preyPool[rng.nextInt(0, Math.max(0, preyPool.length - 1))];
        this.spawnNearEdge(grid, surfaceZ, rng, pick?.id);
      } else {
        this.spawnNearEdge(grid, surfaceZ, rng);
      }
    }

    // Periodic Deep Echo Cavern (layer 2) respawn up to CAVERN_CREATURE_CAP
    if (
      tick >= 120 &&
      tick % 180 === 120 &&
      this.cavernAnchors.length > 0 &&
      this.getCavernCount() < CAVERN_CREATURE_CAP
    ) {
      this.spawnDeepCavernReplacement(grid, rng);
    }

    // Update each wild animal
    for (let i = this.animals.length - 1; i >= 0; i--) {
      const a = this.animals[i];
      if (!a) continue;
      if (a.attackCooldown > 0) a.attackCooldown -= 1;

      if (a.pauseTicks > 0) {
        a.pauseTicks -= 1;
        continue;
      }

      if (a.category === 'predator') {
        this.stepPredator(
          a,
          grid,
          tick,
          rng,
          settlers,
          itemStore,
          combatManager,
          alerts,
          onSettlerDeath
        );
      } else if (a.category === 'pilferer') {
        this.stepPilferer(a, grid, rng, itemStore);
      } else {
        this.stepPrey(a, grid, rng, settlers);
      }
    }

    // Crossbow hunting job integration (LaborId.HUNTING)
    if (tick % 2 === 0 && this.animals.length > 0) {
      this.stepHunters(
        grid,
        tick,
        rng,
        settlers,
        itemStore,
        combatManager,
        laborManager,
        needsMoodManager,
        alerts
      );
    }
  }

  private stepPrey(
    a: WildlifeEntity,
    grid: WorldGrid,
    rng: Mulberry32,
    settlers: SerializedEntity[]
  ): void {
    // Flee if any settler is within 6 tiles
    let nearestThreat: SerializedEntity | null = null;
    let bestDist = 7;
    for (const s of settlers) {
      if (s.hpPct <= 0 || s.z !== a.z) continue;
      const d = Math.hypot(s.x - a.x, s.y - a.y);
      if (d < bestDist) {
        bestDist = d;
        nearestThreat = s;
      }
    }

    if (nearestThreat) {
      const dx = Math.sign(a.x - nearestThreat.x) || (rng.next() < 0.5 ? 1 : -1);
      const dy = Math.sign(a.y - nearestThreat.y) || (rng.next() < 0.5 ? 1 : -1);
      a.targetX = Math.max(1, Math.min(MAP_WIDTH - 2, a.x + dx * 4));
      a.targetY = Math.max(1, Math.min(MAP_HEIGHT - 2, a.y + dy * 4));
      this.stepMove(a, grid, a.targetX, a.targetY);
      return;
    }

    if (a.x === a.targetX && a.y === a.targetY) {
      a.pauseTicks = rng.nextInt(5, 16);
      const nx = Math.max(1, Math.min(MAP_WIDTH - 2, a.x + rng.nextInt(-5, 5)));
      const ny = Math.max(1, Math.min(MAP_HEIGHT - 2, a.y + rng.nextInt(-5, 5)));
      if (isTileWalkable(grid, nx, ny, a.z)) {
        a.targetX = nx;
        a.targetY = ny;
      }
      return;
    }
    this.stepMove(a, grid, a.targetX, a.targetY);
  }

  private stepPilferer(
    a: WildlifeEntity,
    grid: WorldGrid,
    rng: Mulberry32,
    itemStore: ItemStore
  ): void {
    // If carrying stolen item, flee toward nearest map edge
    if (a.stolenItemId !== undefined) {
      const edgeX = a.x < MAP_WIDTH / 2 ? 0 : MAP_WIDTH - 1;
      const edgeY = a.y < MAP_HEIGHT / 2 ? 0 : MAP_HEIGHT - 1;
      const tx = Math.abs(a.x - edgeX) < Math.abs(a.y - edgeY) ? edgeX : a.x;
      const ty = tx === edgeX ? a.y : edgeY;
      this.stepMove(a, grid, tx, ty);
      itemStore.moveItem(a.stolenItemId, a.x, a.y, a.z);
      if (a.x <= 1 || a.x >= MAP_WIDTH - 2 || a.y <= 1 || a.y >= MAP_HEIGHT - 2) {
        // Escaped with item
        itemStore.removeItem(a.stolenItemId);
        const idx = this.animals.findIndex((item) => item.id === a.id);
        if (idx >= 0) {
          this.animals.splice(idx, 1);
          this.pendingRemovedIds.push(a.id);
        }
      }
      return;
    }

    // Look for unattended exposed items near outer map edges on same Z
    const targetItem = itemStore
      .getAllItems()
      .find(
        (it) =>
          it.z === a.z &&
          !it.forbidden &&
          it.reservedByJobId === undefined &&
          it.kind !== ItemKind.CORPSE &&
          (it.x <= 18 || it.x >= MAP_WIDTH - 19 || it.y <= 18 || it.y >= MAP_HEIGHT - 19) &&
          Math.hypot(it.x - a.x, it.y - a.y) <= 18
      );

    if (targetItem) {
      if (a.x === targetItem.x && a.y === targetItem.y) {
        a.stolenItemId = targetItem.id;
        a.fleeing = true;
      } else {
        this.stepMove(a, grid, targetItem.x, targetItem.y);
      }
      return;
    }

    // Wander
    if (a.x === a.targetX && a.y === a.targetY) {
      a.pauseTicks = rng.nextInt(4, 12);
      const nx = Math.max(1, Math.min(MAP_WIDTH - 2, a.x + rng.nextInt(-5, 5)));
      const ny = Math.max(1, Math.min(MAP_HEIGHT - 2, a.y + rng.nextInt(-5, 5)));
      if (isTileWalkable(grid, nx, ny, a.z)) {
        a.targetX = nx;
        a.targetY = ny;
      }
      return;
    }
    this.stepMove(a, grid, a.targetX, a.targetY);
  }

  private stepPredator(
    a: WildlifeEntity,
    grid: WorldGrid,
    tick: number,
    rng: Mulberry32,
    settlers: SerializedEntity[],
    itemStore: ItemStore,
    combatManager: CombatManager,
    alerts: UiAlert[],
    onSettlerDeath: (unitId: number, x: number, y: number, z: number) => void
  ): void {
    // Stalk nearest living settler within 14 tiles
    let targetSettler: SerializedEntity | null = null;
    let bestDist = 15;
    for (const s of settlers) {
      if (s.hpPct <= 0 || s.z !== a.z) continue;
      const d = Math.hypot(s.x - a.x, s.y - a.y);
      if (d < bestDist) {
        bestDist = d;
        targetSettler = s;
      }
    }

    if (targetSettler) {
      if (bestDist <= 1.5) {
        if (a.attackCooldown <= 0) {
          a.attackCooldown = 6;
          const res = combatManager.resolveAttack(
            {
              id: a.id,
              name: a.label,
              x: a.x,
              y: a.y,
              z: a.z,
              hpPct: a.hpPct,
              weaponName: 'Claws & Fangs',
              baseDamage: a.baseDamage,
              damageType: a.damageType,
            },
            {
              id: targetSettler.id,
              name: targetSettler.name,
              x: targetSettler.x,
              y: targetSettler.y,
              z: targetSettler.z,
              hpPct: targetSettler.hpPct,
              dodgeSkill: targetSettler.skills?.[SkillId.STALKING] ?? 0,
              shieldSkill: targetSettler.skills?.[SkillId.AXE_COMBAT] ?? 0,
              parrySkill: targetSettler.skills?.[SkillId.AXE_COMBAT] ?? 0,
              isSettler: true,
              carriedItemId: targetSettler.carriedItemId,
            },
            tick,
            rng,
            itemStore,
            onSettlerDeath
          );
          targetSettler.hpPct = Math.max(0, targetSettler.hpPct - res.damageDealt);
          if (res.droppedItemId !== undefined) {
            targetSettler.carriedItemId = undefined;
          }
          if (res.damageDealt > 0) {
            alerts.unshift({
              id: `pred-${tick}-${a.id}`,
              tick,
              severity: 'warn',
              text: `${a.label} attacked ${targetSettler.name}!`,
              x: targetSettler.x,
              y: targetSettler.y,
              z: targetSettler.z,
            });
          }
        }
      } else {
        this.stepMove(a, grid, targetSettler.x, targetSettler.y);
      }
      return;
    }

    // Otherwise wander
    if (a.x === a.targetX && a.y === a.targetY) {
      a.pauseTicks = rng.nextInt(4, 12);
      const nx = Math.max(1, Math.min(MAP_WIDTH - 2, a.x + rng.nextInt(-6, 6)));
      const ny = Math.max(1, Math.min(MAP_HEIGHT - 2, a.y + rng.nextInt(-6, 6)));
      if (isTileWalkable(grid, nx, ny, a.z)) {
        a.targetX = nx;
        a.targetY = ny;
      }
      return;
    }
    this.stepMove(a, grid, a.targetX, a.targetY);
  }

  private stepHunters(
    grid: WorldGrid,
    tick: number,
    rng: Mulberry32,
    settlers: SerializedEntity[],
    itemStore: ItemStore,
    combatManager: CombatManager,
    laborManager: LaborManager,
    needsMoodManager: NeedsMoodManager,
    alerts: UiAlert[]
  ): void {
    const hunters = settlers.filter(
      (s) =>
        s.hpPct > 0 &&
        !combatManager.isUnconscious(s.id) &&
        !combatManager.isStunned(s.id) &&
        !combatManager.hasArmOrHandFracture(s.id) &&
        laborManager.isLaborEnabled(s.id, LaborId.HUNTING) &&
        s.activeJobId === undefined
    );
    if (hunters.length === 0) return;

    const hasCrossbow = itemStore
      .getAllItems()
      .some(
        (it) =>
          !it.forbidden &&
          it.kind === ItemKind.WEAPON &&
          it.label.toLowerCase().includes('crossbow')
      );

    for (const hunter of hunters) {
      const rec = laborManager.getRecord(hunter.id);
      if (rec?.equippedTool !== 'crossbow' && !hasCrossbow) continue;

      // Find nearest prey or predator on hunter's Z (or surface)
      let bestTarget: WildlifeEntity | null = null;
      let bestDist = Infinity;
      for (const a of this.animals) {
        if (a.z !== hunter.z) continue;
        const d = Math.hypot(a.x - hunter.x, a.y - hunter.y);
        if (d < bestDist) {
          bestDist = d;
          bestTarget = a;
        }
      }
      if (!bestTarget) continue;

      const stalkRank = hunter.skills?.[SkillId.STALKING] ?? 0;
      const range = Math.min(16, 12 + Math.floor(stalkRank * 0.5));

      if (bestDist <= range) {
        // Consume bolt if available
        const bolt = itemStore
          .getAllItems()
          .find((it) => !it.forbidden && it.kind === ItemKind.AMMO);
        if (bolt) {
          if (bolt.stackCount > 1) bolt.stackCount -= 1;
          else itemStore.removeItem(bolt.id);
        }

        const xbowRank = hunter.skills?.[SkillId.CROSSBOW_COMBAT] ?? 0;
        const res = combatManager.resolveAttack(
          {
            id: hunter.id,
            name: hunter.name,
            x: hunter.x,
            y: hunter.y,
            z: hunter.z,
            hpPct: hunter.hpPct,
            weaponName: 'Wooden Crossbow',
            baseDamage: 22,
            damageType: 'pierce',
            combatSkill: xbowRank,
            isSettler: true,
          },
          {
            id: bestTarget.id,
            name: bestTarget.label,
            x: bestTarget.x,
            y: bestTarget.y,
            z: bestTarget.z,
            hpPct: bestTarget.hpPct,
            dodgeSkill: bestTarget.speed > 1.2 ? 3 : 1,
          },
          tick,
          rng,
          itemStore
        );

        hunter.task = `Hunting ${bestTarget.label}`;
        if (!hunter.skills) hunter.skills = {};
        const mental = needsMoodManager.getState(hunter.id);
        awardSkillXp(
          hunter.skills,
          mental.skillXp,
          SkillId.CROSSBOW_COMBAT as SkillIdValue,
          12,
          laborManager,
          hunter.id
        );
        awardSkillXp(
          hunter.skills,
          mental.skillXp,
          SkillId.STALKING as SkillIdValue,
          8,
          laborManager,
          hunter.id
        );

        if (res.damageDealt > 0) {
          const killed = this.applyDamageToAnimal(
            bestTarget,
            res.damageDealt,
            itemStore,
            combatManager
          );
          if (killed) {
            alerts.unshift({
              id: `hunt-${tick}-${bestTarget.id}`,
              tick,
              severity: 'info',
              text: `${hunter.name} hunted ${bestTarget.label} (Carcass ready)`,
              x: bestTarget.x,
              y: bestTarget.y,
              z: bestTarget.z,
            });
          }
        }
      } else {
        hunter.task = `Stalking ${bestTarget.label}`;
        this.stepSettlerMove(hunter, grid, bestTarget.x, bestTarget.y);
      }
    }
  }

  private stepSettlerMove(
    s: SerializedEntity,
    grid: WorldGrid,
    tx: number,
    ty: number
  ): void {
    const dx = Math.sign(tx - s.x);
    const dy = Math.sign(ty - s.y);
    if (dx !== 0) s.facing = dx > 0 ? 1 : 3;
    else if (dy !== 0) s.facing = dy > 0 ? 2 : 0;

    if (isTileWalkable(grid, s.x + dx, s.y + dy, s.z)) {
      s.x += dx;
      s.y += dy;
    } else if (dx !== 0 && isTileWalkable(grid, s.x + dx, s.y, s.z)) {
      s.x += dx;
    } else if (dy !== 0 && isTileWalkable(grid, s.x, s.y + dy, s.z)) {
      s.y += dy;
    }
    s.xFp = s.x * 256;
    s.yFp = s.y * 256;
  }

  private stepMove(
    a: WildlifeEntity,
    grid: WorldGrid,
    tx: number,
    ty: number
  ): void {
    const dx = Math.sign(tx - a.x);
    const dy = Math.sign(ty - a.y);
    if (dx !== 0) a.facing = dx > 0 ? 1 : 3;
    else if (dy !== 0) a.facing = dy > 0 ? 2 : 0;

    if (isTileWalkable(grid, a.x + dx, a.y + dy, a.z)) {
      a.x += dx;
      a.y += dy;
    } else if (dx !== 0 && isTileWalkable(grid, a.x + dx, a.y, a.z)) {
      a.x += dx;
    } else if (dy !== 0 && isTileWalkable(grid, a.x, a.y + dy, a.z)) {
      a.y += dy;
    } else {
      a.targetX = a.x;
      a.targetY = a.y;
      a.pauseTicks = 4;
    }
    a.xFp = a.x * 256;
    a.yFp = a.y * 256;
  }

  serialize(): {
    nextId: number;
    localBiomes: BiomeIdValue[];
    cavernAnchors: CavernAnchor[];
    animals: WildlifeEntity[];
  } {
    return {
      nextId: this.nextId,
      localBiomes: [...this.localBiomes],
      cavernAnchors: this.cavernAnchors.map((a) => ({ ...a })),
      animals: this.animals.map((a) => ({ ...a })),
    };
  }

  restore(data?: {
    nextId?: number;
    localBiomes?: BiomeIdValue[];
    cavernAnchors?: CavernAnchor[];
    animals?: WildlifeEntity[];
  }): void {
    this.clear();
    if (!data) return;
    this.nextId = data.nextId ?? 10000;
    if (data.localBiomes && data.localBiomes.length > 0) {
      this.localBiomes = [...data.localBiomes];
    }
    if (Array.isArray(data.cavernAnchors)) {
      this.cavernAnchors = data.cavernAnchors.map((a) => ({ ...a }));
    }
    this.animals = (data.animals ?? []).map((a) => ({ ...a }));
  }
}

export { EntityKind };
