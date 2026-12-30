import {
  type BreakdownState,
  CROP_IDS,
  CROP_META,
  type CropId,
  HUNGER_THRESHOLDS,
  ItemKind,
  ItemQuality,
  MaterialId,
  PERSONALITY_TRAITS,
  type PersonalityTraitId,
  SLEEP_THRESHOLDS,
  STRANGE_MOOD_LABELS,
  SkillId,
  type SkillIdValue,
  StockpileCategory,
  type StrangeMoodKind,
  THIRST_THRESHOLDS,
  type Temperament,
  TileShape,
  type WorkshopKind,
} from '../../shared/constants';
import type { Mulberry32 } from '../../shared/rng';
import type {
  AutoPauseModalInfo,
  RelicSummary,
  UiAlert,
} from '../../shared/types';
import type { ItemRecord, ItemStore } from '../items/itemStore';
import type { LaborManager } from '../labors/laborManager';
import type { RoomManager } from '../rooms/roomManager';
import {
  awardSkillXp,
  getItemValueMk,
} from '../workshops/skillQuality';
import type { WorkshopManager } from '../workshops/workshopManager';
import type { WorldGrid } from '../world/WorldGrid';

export interface ThoughtEntry {
  id: string;
  label: string;
  delta: number;
  remainingTicks: number;
  maxTicks: number;
}

export interface StrangeMoodDemand {
  label: string;
  kind: 'log' | 'boulder' | 'ingot' | 'gem' | 'cloth' | 'leather' | 'bone';
  fulfilled: boolean;
}

export interface StrangeMoodState {
  kind: StrangeMoodKind;
  workshopId: number;
  skillId: SkillIdValue;
  demands: StrangeMoodDemand[];
  deadlineTick: number;
  workTicks: number;
}

export type TraitThoughtCategory = 'stress' | 'social' | 'piety' | 'artistry' | 'ambition';

export interface AddThoughtOptions {
  scaleByTraits?: boolean;
  category?: TraitThoughtCategory;
}

export interface SettlerMentalState {
  unitId: number;
  stress: number;
  temperament: Temperament;
  traits?: PersonalityTraitId[];
  breakdown: BreakdownState;
  breakdownTicks: number;
  sustainedCriticalTicks: number;
  clothingWearTicks: number;
  soberPenalty: boolean;
  recentThoughts: ThoughtEntry[];
  strangeMood: StrangeMoodState | null;
  hadStrangeMood: boolean;
  skillXp: Record<number, number>;
}

const THOUGHT_DURATION = 10080; // 1 season (84 days * 120 ticks)
const TEMPERAMENT_MULT: Record<Temperament, number> = {
  resilient: 0.7,
  balanced: 1.0,
  volatile: 1.4,
};

const RELIC_PREFIXES = ['Starforged', 'Cragbound', 'Dawnheart', 'Deepcrown', 'Ironvow', 'Amberwake'];
const RELIC_NOUNS = ['Scepter', 'Crown', 'War-Pick', 'Tome-Chest', 'Goblet', 'Lantern', 'Breastplate'];

export class NeedsMoodManager {
  private states = new Map<number, SettlerMentalState>();
  private relics: RelicSummary[] = [];
  private nextRelicId = 1;
  private autoPauseModal: AutoPauseModalInfo | null = null;

  clear(): void {
    this.states.clear();
    this.relics = [];
    this.nextRelicId = 1;
    this.autoPauseModal = null;
  }

  getState(unitId: number): SettlerMentalState {
    let st = this.states.get(unitId);
    if (!st) {
      const temps: Temperament[] = ['resilient', 'balanced', 'volatile'];
      st = {
        unitId,
        stress: 0,
        temperament: temps[unitId % 3],
        traits: [],
        breakdown: 'none',
        breakdownTicks: 0,
        sustainedCriticalTicks: 0,
        clothingWearTicks: 0,
        soberPenalty: false,
        recentThoughts: [],
        strangeMood: null,
        hadStrangeMood: false,
        skillXp: {},
      };
      this.states.set(unitId, st);
    }
    return st;
  }

  setTraits(unitId: number, traits: PersonalityTraitId[]): void {
    const st = this.getState(unitId);
    st.traits = [...traits];
  }

  getTraits(unitId: number): PersonalityTraitId[] {
    return [...(this.getState(unitId).traits ?? [])];
  }

  getTraitMultiplier(unitId: number, category: TraitThoughtCategory = 'stress'): number {
    const traits = this.getState(unitId).traits;
    if (!traits || traits.length === 0) return 1.0;
    let mult = 1.0;
    for (const id of traits) {
      const meta = PERSONALITY_TRAITS[id];
      if (!meta) continue;
      switch (category) {
        case 'stress':
          mult *= meta.stressMult;
          break;
        case 'social':
          mult *= meta.socialAffinity;
          break;
        case 'piety':
          mult *= meta.pietyWeight;
          break;
        case 'artistry':
          mult *= meta.artistryWeight;
          break;
        case 'ambition':
          mult *= meta.ambitionWeight;
          break;
      }
    }
    return mult;
  }

  getRelics(): RelicSummary[] {
    return this.relics.map((r) => ({ ...r }));
  }

  getAutoPauseModal(): AutoPauseModalInfo | null {
    return this.autoPauseModal ? { ...this.autoPauseModal } : null;
  }

  setAutoPauseModal(modal: AutoPauseModalInfo | null): void {
    this.autoPauseModal = modal;
  }

  addThought(
    unitId: number,
    id: string,
    label: string,
    delta: number,
    options?: AddThoughtOptions
  ): void {
    const st = this.getState(unitId);
    const effectiveDelta =
      options?.scaleByTraits || options?.category
        ? Math.round(delta * this.getTraitMultiplier(unitId, options.category ?? 'stress'))
        : delta;
    const existing = st.recentThoughts.find((t) => t.id === id);
    if (existing) {
      existing.remainingTicks = THOUGHT_DURATION;
      existing.delta = effectiveDelta;
    } else {
      st.recentThoughts.unshift({
        id,
        label,
        delta: effectiveDelta,
        remainingTicks: THOUGHT_DURATION,
        maxTicks: THOUGHT_DURATION,
      });
      if (st.recentThoughts.length > 24) {
        st.recentThoughts.length = 24;
      }
    }
    this.recomputeStress(st);
  }

  addShadeTerrorThought(unitId: number, shadeUnitId: number, shadeName: string): void {
    this.addThought(
      unitId,
      `shade_terror_${shadeUnitId}`,
      `Frightened by ${shadeName}'s Restless Shade`,
      1800,
      { scaleByTraits: true, category: 'stress' }
    );
  }

  recomputeStress(st: SettlerMentalState): void {
    let sum = 0;
    for (const t of st.recentThoughts) {
      const weight = t.remainingTicks < t.maxTicks / 2 ? 0.5 : 1.0;
      sum += t.delta * weight;
    }
    const scaled = Math.round(sum * TEMPERAMENT_MULT[st.temperament]);
    st.stress = Math.max(-100000, Math.min(100000, scaled));
  }

  getWorkSpeedMultiplier(unitId: number, rest: number): number {
    const st = this.getState(unitId);
    let mult = 1.0;
    if (st.soberPenalty) mult *= 0.75;
    if (rest >= SLEEP_THRESHOLDS.EXHAUSTED) mult *= 0.7;
    return mult;
  }

  getMoodLabel(unitId: number): string {
    const st = this.getState(unitId);
    if (st.strangeMood) return STRANGE_MOOD_LABELS[st.strangeMood.kind];
    if (st.breakdown !== 'none') {
      return st.breakdown.charAt(0).toUpperCase() + st.breakdown.slice(1);
    }
    if (st.stress >= 15000) return 'Stressed';
    if (st.stress <= -5000) return 'Content';
    return 'Steady';
  }

  stepNeedsAndThoughts(
    settler: {
      id: number;
      name: string;
      x: number;
      y: number;
      z: number;
      hpPct: number;
      thirst: number;
      hunger: number;
      rest: number;
      task: string;
      skills?: Record<number, number>;
    },
    grid: WorldGrid,
    itemStore: ItemStore,
    roomManager: RoomManager,
    tick: number,
    rng: Mulberry32,
    alerts: UiAlert[],
    onSeedRecover?: (cropId: CropId, count: number, x: number, y: number, z: number) => void
  ): { died: boolean; speedPenaltyApplied: boolean } {
    if (settler.hpPct <= 0) return { died: false, speedPenaltyApplied: false };
    const st = this.getState(settler.id);

    // 1. Increment needs (+1 per tick at 120 ticks/day)
    settler.thirst += 1;
    settler.hunger += 1;
    settler.rest += 1;
    st.clothingWearTicks += 1;

    if (st.clothingWearTicks >= 403200) {
      // 10 years
      this.addThought(settler.id, 'tattered_clothes', 'Tattered (XX) clothing', 350);
    }

    // 2. Decay thoughts every 20 ticks
    if (tick % 20 === 0 && st.recentThoughts.length > 0) {
      for (let i = st.recentThoughts.length - 1; i >= 0; i--) {
        st.recentThoughts[i].remainingTicks -= 20;
        if (st.recentThoughts[i].remainingTicks <= 0) {
          st.recentThoughts.splice(i, 1);
        }
      }
      this.recomputeStress(st);
    }

    // 3. Death checks
    if (settler.thirst >= THIRST_THRESHOLDS.DEATH || settler.hunger >= HUNGER_THRESHOLDS.DEATH) {
      settler.hpPct = 0;
      const cause = settler.thirst >= THIRST_THRESHOLDS.DEATH ? 'dehydration' : 'starvation';
      this.autoPauseModal = {
        hook: cause === 'starvation' ? 'STARVATION_CRITICAL' : 'SETTLER_DIED',
        title: `${settler.name} Perished`,
        detail: `${settler.name} died of ${cause}.`,
        x: settler.x,
        y: settler.y,
        z: settler.z,
      };
      alerts.unshift({
        id: `died-${tick}-${settler.id}`,
        tick,
        severity: 'critical',
        text: `${settler.name} died of ${cause}`,
        x: settler.x,
        y: settler.y,
        z: settler.z,
      });
      return { died: true, speedPenaltyApplied: false };
    }

    // 4. Permanent Insanity / Breakdowns
    if (st.breakdown !== 'none') {
      if (st.breakdown === 'outburst' || st.breakdown === 'gloom' || st.breakdown === 'stupor') {
        st.breakdownTicks -= 1;
        if (st.breakdownTicks <= 0) {
          st.breakdown = 'none';
        }
      }
      if (st.breakdown === 'broken') {
        return { died: false, speedPenaltyApplied: true };
      }
    }

    if (st.stress >= 60000) {
      st.sustainedCriticalTicks += 1;
      if (
        st.sustainedCriticalTicks >= 120 &&
        !['frenzied', 'broken', 'vacant', 'delirious'].includes(st.breakdown)
      ) {
        const permanent: BreakdownState[] = ['frenzied', 'broken', 'vacant', 'delirious'];
        st.breakdown = permanent[rng.nextInt(0, permanent.length - 1)];
        alerts.unshift({
          id: `insane-${tick}-${settler.id}`,
          tick,
          severity: 'critical',
          text: `${settler.name} has gone ${st.breakdown}!`,
          x: settler.x,
          y: settler.y,
          z: settler.z,
        });
      }
    } else {
      st.sustainedCriticalTicks = 0;
      if (st.stress >= 25000 && st.breakdown === 'none') {
        const temp: BreakdownState[] = ['outburst', 'gloom', 'stupor'];
        st.breakdown = temp[rng.nextInt(0, temp.length - 1)];
        st.breakdownTicks = 240;
        alerts.unshift({
          id: `break-${tick}-${settler.id}`,
          tick,
          severity: 'warn',
          text: `${settler.name} suffers a temporary ${st.breakdown}`,
          x: settler.x,
          y: settler.y,
          z: settler.z,
        });
      }
    }

    // 5. Fulfill Thirst
    if (settler.thirst >= THIRST_THRESHOLDS.INTERRUPT) {
      const drink = itemStore
        .getAllItems()
        .find((it) => it.kind === ItemKind.DRINK && !it.forbidden && it.reservedByJobId === undefined);
      if (drink) {
        if (drink.stackCount > 1) drink.stackCount -= 1;
        else itemStore.removeItem(drink.id);
        settler.thirst = Math.max(0, settler.thirst - 5000);
        st.soberPenalty = false;
        this.addThought(settler.id, 'drank_brew', 'Drank brewed drink', -150);
      } else {
        st.soberPenalty = true;
        this.addThought(settler.id, 'sober_water', 'No brewed drink (Sober)', 400);
        // Fallback to RIVER_FORD if present on settler's z or surface
        const ford = this.findNearestRiverFord(grid, settler.x, settler.y, settler.z);
        if (ford) {
          settler.thirst = Math.max(0, settler.thirst - 3500);
        }
      }
    } else if (settler.thirst > THIRST_THRESHOLDS.THIRSTY) {
      const hasDrink = itemStore
        .getAllItems()
        .some((it) => it.kind === ItemKind.DRINK && !it.forbidden);
      if (!hasDrink) {
        st.soberPenalty = true;
      }
    }

    // 6. Fulfill Hunger
    if (settler.hunger >= HUNGER_THRESHOLDS.INTERRUPT) {
      const food = itemStore
        .getAllItems()
        .find((it) => it.kind === ItemKind.FOOD && !it.forbidden && it.reservedByJobId === undefined);
      if (food) {
        const lower = food.label.toLowerCase();
        const crop = CROP_IDS.find((cid) => lower.includes(CROP_META[cid].label.toLowerCase()));
        if (crop && onSeedRecover) {
          onSeedRecover(crop, 1, settler.x, settler.y, settler.z);
        }
        if (food.stackCount > 1) food.stackCount -= 1;
        else itemStore.removeItem(food.id);
        settler.hunger = Math.max(0, settler.hunger - 5000);

        const hasTable = roomManager
          .getFurniture()
          .some((f) => f.installed && f.kind === 'table' && f.z === settler.z);
        if (hasTable) {
          this.addThought(settler.id, 'ate_at_table', 'Ate at a Dining Table', -200);
        }
      }
    }

    // 7. Fulfill Sleep
    if (settler.rest >= SLEEP_THRESHOLDS.EXHAUSTED) {
      const bunk = roomManager
        .getFurniture()
        .find((f) => f.installed && f.kind === 'bunk');
      const drain = bunk ? 35 : 12;
      settler.rest = Math.max(0, settler.rest - drain * 50);
      if (bunk) {
        this.addThought(settler.id, 'slept_in_bunk', 'Slept in a Timber Bunk', -150);
      }
      if (settler.rest >= SLEEP_THRESHOLDS.COLLAPSE) {
        this.addThought(settler.id, 'exhausted_collapse', 'Collapsed from exhaustion', 2500);
      }
    }

    return { died: false, speedPenaltyApplied: st.soberPenalty };
  }

  private findNearestRiverFord(
    grid: WorldGrid,
    sx: number,
    sy: number,
    sz: number
  ): { x: number; y: number; z: number } | null {
    for (let r = 0; r <= 30; r++) {
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          if (r > 0 && Math.abs(dx) !== r && Math.abs(dy) !== r) continue;
          const x = sx + dx;
          const y = sy + dy;
          if (!grid.inBounds(x, y, sz)) continue;
          if (grid.shape[grid.index(x, y, sz)] === TileShape.RIVER_FORD) {
            return { x, y, z: sz };
          }
        }
      }
    }
    return null;
  }

  evaluateStrangeMoods(
    settlers: Array<{
      id: number;
      name: string;
      x: number;
      y: number;
      z: number;
      hpPct: number;
      skills?: Record<number, number>;
    }>,
    workshopManager: WorkshopManager,
    tick: number,
    rng: Mulberry32,
    alerts: UiAlert[],
    onAutoPause: () => void
  ): StrangeMoodState | null {
    const alive = settlers.filter((s) => s.hpPct > 0);
    if (alive.length < 15) return null;
    if (this.relics.length >= Math.floor(alive.length / 8)) return null;

    const anyActive = alive.some((s) => this.getState(s.id).strangeMood !== null);
    if (anyActive) return null;

    const workshops = workshopManager.getWorkshops();
    if (workshops.length === 0) return null;

    const eligible = alive.filter((s) => {
      const st = this.getState(s.id);
      return !st.hadStrangeMood && st.breakdown === 'none';
    });
    if (eligible.length === 0) return null;

    const chosen = eligible[rng.nextInt(0, eligible.length - 1)];
    const st = this.getState(chosen.id);

    // Pick highest crafting skill
    const craftSkills: Array<{ skillId: SkillIdValue; wsKind: WorkshopKind }> = [
      { skillId: SkillId.CARPENTRY, wsKind: 'woodwright' },
      { skillId: SkillId.MASONRY, wsKind: 'stonecutter' },
      { skillId: SkillId.CRAFTING, wsKind: 'artisan' },
      { skillId: SkillId.SMITHING, wsKind: 'smithy' },
    ];
    let best = craftSkills[0];
    let bestRank = -1;
    for (const c of craftSkills) {
      const rank = chosen.skills?.[c.skillId] ?? 0;
      if (rank > bestRank) {
        bestRank = rank;
        best = c;
      }
    }

    const matchingWs =
      workshops.find((w) => w.kind === best.wsKind && w.claimedByUnitId === undefined) ??
      workshops.find((w) => w.claimedByUnitId === undefined);
    if (!matchingWs) return null;

    // Determine mood kind from stress
    let kind: StrangeMoodKind;
    const roll = rng.next();
    if (st.stress >= 25000) {
      kind = roll < 0.7 ? 'dark_compulsion' : 'grim_fixation';
    } else if (st.stress < 10000) {
      if (roll < 0.45) kind = 'inspired_frenzy';
      else if (roll < 0.9) kind = 'guarded_obsession';
      else kind = 'trance_driven';
    } else {
      kind = roll < 0.5 ? 'inspired_frenzy' : 'guarded_obsession';
    }

    const demandPool: Array<{ label: string; kind: StrangeMoodDemand['kind'] }> = [
      { label: 'Timber Log', kind: 'log' },
      { label: 'Boulder', kind: 'boulder' },
      { label: 'Metal Ingot', kind: 'ingot' },
      { label: 'Rough Gem', kind: 'gem' },
      { label: 'Woven Cloth', kind: 'cloth' },
      { label: 'Tanned Hide', kind: 'leather' },
    ];
    const demandCount = rng.nextInt(2, 4);
    const demands: StrangeMoodDemand[] = [];
    for (let i = 0; i < demandCount; i++) {
      const d = demandPool[(i + rng.nextInt(0, demandPool.length - 1)) % demandPool.length];
      demands.push({ label: d.label, kind: d.kind, fulfilled: false });
    }

    const mood: StrangeMoodState = {
      kind,
      workshopId: matchingWs.id,
      skillId: best.skillId,
      demands,
      deadlineTick: tick + 5400, // 45 days
      workTicks: 0,
    };
    st.strangeMood = mood;
    st.hadStrangeMood = true;
    matchingWs.claimedByUnitId = chosen.id;

    this.autoPauseModal = {
      hook: 'STRANGE_MOOD_START',
      title: `${chosen.name}: ${STRANGE_MOOD_LABELS[kind]}`,
      detail: `${chosen.name} has claimed ${matchingWs.label} and demands ${demands.map((d) => d.label).join(', ')}.`,
      x: matchingWs.x,
      y: matchingWs.y,
      z: matchingWs.z,
    };
    alerts.unshift({
      id: `mood-${tick}-${chosen.id}`,
      tick,
      severity: 'critical',
      text: `${chosen.name} is overcome by a ${STRANGE_MOOD_LABELS[kind]}!`,
      x: matchingWs.x,
      y: matchingWs.y,
      z: matchingWs.z,
    });
    onAutoPause();

    return mood;
  }

  private findDemandItem(
    demand: StrangeMoodDemand,
    itemStore: ItemStore
  ): ItemRecord | undefined {
    return itemStore.getAllItems().find((it) => {
      if (it.forbidden || it.reservedByJobId !== undefined) return false;
      switch (demand.kind) {
        case 'log':
          return it.kind === ItemKind.LOG;
        case 'boulder':
          return it.kind === ItemKind.BOULDER;
        case 'ingot':
          return it.kind === ItemKind.BOULDER && it.label.toLowerCase().includes('ingot');
        case 'gem':
          return it.kind === ItemKind.GEM;
        case 'cloth':
          return it.kind === ItemKind.CLOTH;
        case 'leather':
          return it.kind === ItemKind.LEATHER;
        case 'bone':
          return it.label.toLowerCase().includes('bone');
      }
    });
  }

  stepStrangeMood(
    settler: {
      id: number;
      name: string;
      x: number;
      y: number;
      z: number;
      task: string;
      skills?: Record<number, number>;
    },
    workshopManager: WorkshopManager,
    itemStore: ItemStore,
    laborManager: LaborManager,
    tick: number,
    rng: Mulberry32,
    alerts: UiAlert[]
  ): boolean {
    const st = this.getState(settler.id);
    const mood = st.strangeMood;
    if (!mood) return false;

    const ws = workshopManager.getWorkshop(mood.workshopId);
    if (!ws || tick > mood.deadlineTick) {
      // Failed mood -> permanent insanity
      if (ws) ws.claimedByUnitId = undefined;
      st.strangeMood = null;
      const permanent: BreakdownState[] = ['frenzied', 'broken', 'vacant', 'delirious'];
      st.breakdown = permanent[rng.nextInt(0, permanent.length - 1)];
      alerts.unshift({
        id: `mood-fail-${tick}-${settler.id}`,
        tick,
        severity: 'critical',
        text: `${settler.name} failed their strange mood and went ${st.breakdown}!`,
        x: settler.x,
        y: settler.y,
        z: settler.z,
      });
      return true;
    }

    // Try to fulfill any unfulfilled demands
    for (const d of mood.demands) {
      if (d.fulfilled) continue;
      const item = this.findDemandItem(d, itemStore);
      if (item) {
        if (item.stackCount > 1) item.stackCount -= 1;
        else itemStore.removeItem(item.id);
        d.fulfilled = true;
      }
    }

    const allFulfilled = mood.demands.every((d) => d.fulfilled);
    if (!allFulfilled) {
      settler.task = `Seeking ${mood.demands.find((d) => !d.fulfilled)?.label ?? 'materials'}`;
      return true;
    }

    settler.task = `Crafting Legendary Relic (${STRANGE_MOOD_LABELS[mood.kind]})`;
    mood.workTicks += 1;
    if (mood.workTicks < 20) {
      return true;
    }

    // Complete Legendary Relic!
    const prefix = RELIC_PREFIXES[(this.nextRelicId + settler.id) % RELIC_PREFIXES.length];
    const noun = RELIC_NOUNS[(this.nextRelicId + rng.nextInt(0, RELIC_NOUNS.length - 1)) % RELIC_NOUNS.length];
    const relicName = `${prefix} ${noun}`;
    const valueMk = getItemValueMk(100, ItemQuality.RELIC);
    const dropTile = workshopManager.getPassableTileForWorkshop(ws);

    itemStore.spawnItem({
      kind: ItemKind.TOOL,
      category: StockpileCategory.FINISHED_GOODS,
      materialId: MaterialId.SUNFLAKE_ORE,
      label: relicName,
      x: dropTile.x,
      y: dropTile.y,
      z: dropTile.z,
      stackCount: 1,
      quality: ItemQuality.RELIC,
    });

    const relic: RelicSummary = {
      id: this.nextRelicId++,
      name: relicName,
      creatorName: settler.name,
      itemKind: noun,
      valueMk,
      createdTick: tick,
    };
    this.relics.push(relic);
    workshopManager.addCreatedWealthMk(valueMk);

    if (mood.kind !== 'trance_driven') {
      if (!settler.skills) settler.skills = {};
      awardSkillXp(settler.skills, st.skillXp, mood.skillId, 20000, laborManager, settler.id);
    }

    ws.claimedByUnitId = undefined;
    st.strangeMood = null;
    this.addThought(settler.id, 'crafted_relic', `Crafted ${relicName}!`, -5000);

    alerts.unshift({
      id: `relic-${tick}-${relic.id}`,
      tick,
      severity: 'info',
      text: `${settler.name} created Legendary Relic "${relicName}" (${valueMk} mk)!`,
      x: dropTile.x,
      y: dropTile.y,
      z: dropTile.z,
    });

    return true;
  }

  serialize(): {
    states: SettlerMentalState[];
    relics: RelicSummary[];
    nextRelicId: number;
    autoPauseModal: AutoPauseModalInfo | null;
  } {
    return {
      states: Array.from(this.states.values()).map((s) => ({
        ...s,
        traits: s.traits ? [...s.traits] : [],
        recentThoughts: s.recentThoughts.map((t) => ({ ...t })),
        strangeMood: s.strangeMood
          ? {
              ...s.strangeMood,
              demands: s.strangeMood.demands.map((d) => ({ ...d })),
            }
          : null,
        skillXp: { ...s.skillXp },
      })),
      relics: this.relics.map((r) => ({ ...r })),
      nextRelicId: this.nextRelicId,
      autoPauseModal: this.autoPauseModal ? { ...this.autoPauseModal } : null,
    };
  }

  restore(data?: {
    states?: SettlerMentalState[];
    relics?: RelicSummary[];
    nextRelicId?: number;
    autoPauseModal?: AutoPauseModalInfo | null;
  }): void {
    this.clear();
    if (!data) return;
    if (typeof data.nextRelicId === 'number') this.nextRelicId = data.nextRelicId;
    if (Array.isArray(data.relics)) {
      this.relics = data.relics.map((r) => ({ ...r }));
    }
    if (data.autoPauseModal) {
      this.autoPauseModal = { ...data.autoPauseModal };
    }
    if (Array.isArray(data.states)) {
      for (const s of data.states) {
        this.states.set(s.unitId, {
          ...s,
          traits: Array.isArray(s.traits) ? [...s.traits] : [],
          recentThoughts: s.recentThoughts.map((t) => ({ ...t })),
          strangeMood: s.strangeMood
            ? {
                ...s.strangeMood,
                demands: s.strangeMood.demands.map((d) => ({ ...d })),
              }
            : null,
          skillXp: { ...s.skillXp },
        });
      }
    }
  }
}
