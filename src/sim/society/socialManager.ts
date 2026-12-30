import {
  type CrimeKind,
  PERSONALITY_TRAITS,
  PERSONALITY_TRAIT_IDS,
  type PersonalityTraitId,
  type RelationshipKind,
  TICKS_PER_DAY,
  type ZoneKind,
} from '../../shared/constants';
import { Mulberry32 } from '../../shared/rng';
import type {
  RelationshipSummary,
  ShadeSummary,
  SocietySnapshot,
  UiAlert,
} from '../../shared/types';
import type { NeedsMoodManager } from '../needs/needsMoodManager';

export const SHADE_SPAWN_DELAY_TICKS = 3 * TICKS_PER_DAY; // 360 ticks (3 days)

export interface SocialSettlerView {
  id: number;
  name: string;
  x: number;
  y: number;
  z: number;
  hpPct: number;
  rest: number;
  task: string;
  pauseTicks?: number;
  inSocialZone?: boolean;
  zoneKind?: ZoneKind;
}

export interface RelationshipRecord {
  key: string;
  unitAId: number;
  unitAName: string;
  unitBId: number;
  unitBName: string;
  kind: RelationshipKind;
  affinity: number;
  lastInteractionTick: number;
  lastBrawlTick?: number;
}

export interface ShadeRecord {
  unitId: number;
  name: string;
  x: number;
  y: number;
  z: number;
  diedTick: number;
  haunting: boolean;
  memorialized: boolean;
  buried: boolean;
}

export interface BrawlEvent {
  accusedUnitId: number;
  accusedName: string;
  victimUnitId: number;
  victimName: string;
  x: number;
  y: number;
  z: number;
  tick: number;
  crimeKind: CrimeKind;
}

export interface SocialStepCallbacks {
  onBrawl?: (event: BrawlEvent) => void;
  onShadeHaunting?: (shade: ShadeRecord) => void;
}

export interface SocialSerializedState {
  traits: Array<[number, PersonalityTraitId[]]>;
  relationships: RelationshipRecord[];
  shades: ShadeRecord[];
  dedicatedSlabs?: Array<[number, number]>;
}

function pairKey(a: number, b: number): string {
  return a < b ? `${a}:${b}` : `${b}:${a}`;
}

function isOffShiftTask(task: string): boolean {
  return (
    task === 'Idle' ||
    task === 'Patrolling outpost' ||
    task === 'Surveying outpost' ||
    task === 'Arrived in Migrant Wave' ||
    task.startsWith('Tending Z') ||
    task.includes('Drink') ||
    task.includes('Eat') ||
    task.includes('Social')
  );
}

export class SocialManager {
  private traitsByUnit = new Map<number, PersonalityTraitId[]>();
  private relationships = new Map<string, RelationshipRecord>();
  private shades = new Map<number, ShadeRecord>();
  private dedicatedSlabs = new Map<number, number>();
  private lastFrightTickByUnit = new Map<number, number>();

  clear(): void {
    this.traitsByUnit.clear();
    this.relationships.clear();
    this.shades.clear();
    this.dedicatedSlabs.clear();
    this.lastFrightTickByUnit.clear();
  }

  assignTraits(unitId: number, seed: number): PersonalityTraitId[] {
    const existing = this.traitsByUnit.get(unitId);
    if (existing && existing.length === 3) {
      return [...existing];
    }

    const mixedSeed = (seed ^ Math.imul(unitId + 1, 0x9e3779b1)) >>> 0;
    const rng = new Mulberry32(mixedSeed || 1);
    const pool: PersonalityTraitId[] = [...PERSONALITY_TRAIT_IDS];
    // Partial Fisher-Yates for 3 distinct traits
    const chosen: PersonalityTraitId[] = [];
    for (let i = 0; i < 3; i++) {
      const idx = rng.nextInt(i, pool.length - 1);
      const tmp = pool[i];
      pool[i] = pool[idx];
      pool[idx] = tmp;
      chosen.push(pool[i]);
    }
    this.traitsByUnit.set(unitId, chosen);
    return [...chosen];
  }

  setTraitsForTest(unitId: number, traits: PersonalityTraitId[]): void {
    this.traitsByUnit.set(unitId, traits.slice(0, 3));
  }

  getTraits(unitId: number): PersonalityTraitId[] {
    return [...(this.traitsByUnit.get(unitId) ?? [])];
  }

  hasSpouse(unitId: number): boolean {
    for (const rel of this.relationships.values()) {
      if (rel.kind === 'spouse' && (rel.unitAId === unitId || rel.unitBId === unitId)) {
        return true;
      }
    }
    return false;
  }

  getRelationship(unitAId: number, unitBId: number): RelationshipRecord | undefined {
    const rec = this.relationships.get(pairKey(unitAId, unitBId));
    return rec ? { ...rec } : undefined;
  }

  getRelationships(unitId: number): RelationshipSummary[] {
    const result: RelationshipSummary[] = [];
    for (const rel of this.relationships.values()) {
      if (rel.unitAId === unitId) {
        result.push({
          targetUnitId: rel.unitBId,
          targetName: rel.unitBName,
          kind: rel.kind,
          affinity: rel.affinity,
        });
      } else if (rel.unitBId === unitId) {
        result.push({
          targetUnitId: rel.unitAId,
          targetName: rel.unitAName,
          kind: rel.kind,
          affinity: rel.affinity,
        });
      }
    }
    result.sort((a, b) => Math.abs(b.affinity) - Math.abs(a.affinity));
    return result;
  }

  getNotableBonds(limit = 12): SocietySnapshot['notableBonds'] {
    const notable = Array.from(this.relationships.values())
      .filter((r) => r.kind !== 'acquaintance')
      .sort((a, b) => Math.abs(b.affinity) - Math.abs(a.affinity))
      .slice(0, limit);
    return notable.map((r) => ({
      unitAId: r.unitAId,
      unitAName: r.unitAName,
      unitBId: r.unitBId,
      unitBName: r.unitBName,
      kind: r.kind,
      affinity: r.affinity,
    }));
  }

  adjustAffinity(
    unitAId: number,
    unitAName: string,
    unitBId: number,
    unitBName: string,
    delta: number,
    tick: number
  ): RelationshipRecord {
    const aFirst = unitAId < unitBId;
    const idA = aFirst ? unitAId : unitBId;
    const nameA = aFirst ? unitAName : unitBName;
    const idB = aFirst ? unitBId : unitAId;
    const nameB = aFirst ? unitBName : unitAName;
    const key = pairKey(idA, idB);

    let rec = this.relationships.get(key);
    if (!rec) {
      rec = {
        key,
        unitAId: idA,
        unitAName: nameA,
        unitBId: idB,
        unitBName: nameB,
        kind: 'acquaintance',
        affinity: 0,
        lastInteractionTick: tick,
      };
      this.relationships.set(key, rec);
    }

    rec.affinity = Math.max(-100, Math.min(100, rec.affinity + delta));
    rec.lastInteractionTick = tick;
    rec.kind = this.classifyRelationship(rec, idA, idB);
    return { ...rec };
  }

  private classifyRelationship(
    rec: RelationshipRecord,
    idA: number,
    idB: number
  ): RelationshipKind {
    if (rec.kind === 'spouse' && rec.affinity >= 40) {
      return 'spouse';
    }
    if (rec.affinity <= -60) return 'grudge';
    if (rec.affinity <= -25) return 'rival';
    if (rec.affinity >= 85 && !this.hasSpouse(idA) && !this.hasSpouse(idB)) {
      return 'spouse';
    }
    if (rec.affinity >= 60) return 'close_friend';
    if (rec.affinity >= 25) return 'friend';
    return 'acquaintance';
  }

  private getTraitSocialFactor(unitId: number): {
    socialAffinity: number;
    brawlWeight: number;
    isJovial: boolean;
    isVolatileTrait: boolean;
  } {
    const traits = this.traitsByUnit.get(unitId) ?? [];
    let socialAffinity = 1.0;
    let brawlWeight = 1.0;
    let isJovial = false;
    let isVolatileTrait = false;
    for (const t of traits) {
      const meta = PERSONALITY_TRAITS[t];
      if (!meta) continue;
      socialAffinity *= meta.socialAffinity;
      brawlWeight *= meta.brawlWeight;
      if (t === 'jovial') isJovial = true;
      if (t === 'hot_tempered' || t === 'brooding') isVolatileTrait = true;
    }
    return { socialAffinity, brawlWeight, isJovial, isVolatileTrait };
  }

  recordDeath(
    unitId: number,
    name: string,
    x: number,
    y: number,
    z: number,
    tick: number,
    needsMoodManager?: NeedsMoodManager,
    alerts?: UiAlert[]
  ): void {
    if (!this.shades.has(unitId)) {
      this.shades.set(unitId, {
        unitId,
        name,
        x,
        y,
        z,
        diedTick: tick,
        haunting: false,
        memorialized: false,
        buried: false,
      });
    }

    if (!needsMoodManager) return;

    for (const rel of this.relationships.values()) {
      if (rel.unitAId !== unitId && rel.unitBId !== unitId) continue;
      const survivorId = rel.unitAId === unitId ? rel.unitBId : rel.unitAId;
      if (this.shades.has(survivorId)) continue; // survivor also dead

      if (rel.kind === 'spouse') {
        needsMoodManager.addThought(
          survivorId,
          `grief_spouse_${unitId}`,
          `Devastated by loss of spouse ${name}`,
          4500,
          { scaleByTraits: true, category: 'stress' }
        );
        alerts?.unshift({
          id: `grief-${tick}-${survivorId}-${unitId}`,
          tick,
          severity: 'warn',
          text: `${rel.unitAId === survivorId ? rel.unitAName : rel.unitBName} is grief-stricken over spouse ${name}.`,
          x,
          y,
          z,
        });
      } else if (rel.kind === 'close_friend') {
        needsMoodManager.addThought(
          survivorId,
          `grief_close_friend_${unitId}`,
          `Mourning close friend ${name}`,
          3000,
          { scaleByTraits: true, category: 'stress' }
        );
      } else if (rel.kind === 'friend') {
        needsMoodManager.addThought(
          survivorId,
          `grief_friend_${unitId}`,
          `Saddened by loss of friend ${name}`,
          1800,
          { scaleByTraits: true, category: 'stress' }
        );
      }
    }
  }

  dismissShadeForUnit(
    unitId: number,
    reason: 'buried' | 'memorialized' = 'memorialized'
  ): boolean {
    const shade = this.shades.get(unitId);
    if (!shade) return false;
    if (reason === 'buried') {
      shade.buried = true;
    } else {
      shade.memorialized = true;
    }
    shade.haunting = false;
    return true;
  }

  isSlabDedicated(furnitureId: number): boolean {
    return this.dedicatedSlabs.has(furnitureId);
  }

  dedicateMemorialSlab(furnitureId: number, deceasedUnitId: number): boolean {
    if (this.dedicatedSlabs.has(furnitureId)) return false;
    const shade = this.shades.get(deceasedUnitId);
    if (!shade || shade.memorialized || shade.buried) return false;
    this.dedicatedSlabs.set(furnitureId, deceasedUnitId);
    return this.dismissShadeForUnit(deceasedUnitId, 'memorialized');
  }

  getShades(): ShadeSummary[] {
    return Array.from(this.shades.values()).map((s) => ({
      unitId: s.unitId,
      name: s.name,
      diedTick: s.diedTick,
      haunting: s.haunting,
      memorialized: s.memorialized,
      buried: s.buried,
    }));
  }

  getActiveShades(): ShadeRecord[] {
    return Array.from(this.shades.values())
      .filter((s) => s.haunting)
      .map((s) => ({ ...s }));
  }

  stepSocialTick(
    settlers: SocialSettlerView[],
    needsMoodManager: NeedsMoodManager,
    tick: number,
    rng: Mulberry32,
    alerts: UiAlert[],
    callbacks?: SocialStepCallbacks
  ): void {
    const living = settlers.filter((s) => s.hpPct > 0);

    // 1. Restless Shades: spawn after > 3 days unburied/unmemorialized; frighten nearby settlers
    for (const shade of this.shades.values()) {
      if (shade.buried || shade.memorialized) {
        shade.haunting = false;
        continue;
      }
      if (!shade.haunting && tick - shade.diedTick > SHADE_SPAWN_DELAY_TICKS) {
        shade.haunting = true;
        alerts.unshift({
          id: `shade-${tick}-${shade.unitId}`,
          tick,
          severity: 'critical',
          text: `${shade.name}'s Restless Shade haunts the fortress! Bury in a Tomb or engrave a Memorial Slab.`,
          x: shade.x,
          y: shade.y,
          z: shade.z,
        });
        callbacks?.onShadeHaunting?.({ ...shade });
      }

      if (shade.haunting) {
        // Drift slowly toward nearest living settler on same z, or around death site
        let nearest: SocialSettlerView | undefined;
        let bestDist = 999;
        for (const s of living) {
          if (s.z !== shade.z) continue;
          const dist = Math.max(Math.abs(s.x - shade.x), Math.abs(s.y - shade.y));
          if (dist < bestDist) {
            bestDist = dist;
            nearest = s;
          }
        }
        if (nearest && tick % 4 === 0 && bestDist > 1 && bestDist <= 12) {
          shade.x += Math.sign(nearest.x - shade.x);
          shade.y += Math.sign(nearest.y - shade.y);
        }

        // Frighten nearby settlers: raise stress & briefly startle on a 30-tick cooldown
        for (const s of living) {
          if (s.z !== shade.z) continue;
          const dist = Math.max(Math.abs(s.x - shade.x), Math.abs(s.y - shade.y));
          if (dist <= 6) {
            if (tick % 10 === 0 || !needsMoodManager.getState(s.id).recentThoughts.some((t) => t.id === `shade_terror_${shade.unitId}`)) {
              needsMoodManager.addShadeTerrorThought(s.id, shade.unitId, shade.name);
            }
            const lastFright = this.lastFrightTickByUnit.get(s.id) ?? -999;
            if (tick - lastFright >= 30) {
              this.lastFrightTickByUnit.set(s.id, tick);
              s.pauseTicks = Math.max(s.pauseTicks ?? 0, 2);
              if (s.task.toLowerCase().includes('sleep') || s.task === 'Idle') {
                s.task = 'Frightened by Shade';
              }
            }
          }
        }
      }
    }

    // 2. Socializing & Brawls (every 5 ticks to keep simulation well under <8ms budget)
    if (tick % 5 !== 0 || living.length < 2) return;

    const maxPairs = Math.min(living.length, 32);
    for (let i = 0; i < maxPairs; i++) {
      const a = living[i];
      const aOffShift = a.inSocialZone || isOffShiftTask(a.task);
      if (!aOffShift) continue;

      for (let j = i + 1; j < maxPairs; j++) {
        const b = living[j];
        if (a.z !== b.z) continue;
        const dist = Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
        if (dist > 4) continue;

        const bOffShift = b.inSocialZone || isOffShiftTask(b.task);
        if (!bOffShift) continue;

        const key = pairKey(a.id, b.id);
        const existing = this.relationships.get(key);
        if (existing && tick - existing.lastInteractionTick < 15) continue;

        const fa = this.getTraitSocialFactor(a.id);
        const fb = this.getTraitSocialFactor(b.id);
        const inTavern = a.zoneKind === 'tavern' || b.zoneKind === 'tavern';

        // Check for rival/grudge brawl when stressed
        if (existing && (existing.kind === 'rival' || existing.kind === 'grudge')) {
          const stressA = needsMoodManager.getState(a.id).stress;
          const stressB = needsMoodManager.getState(b.id).stress;
          const cooldownOk =
            existing.lastBrawlTick === undefined || tick - existing.lastBrawlTick >= 120;
          if (cooldownOk && (stressA >= 15000 || stressB >= 15000)) {
            const baseChance = inTavern ? 0.16 : 0.08;
            const weightedChance = Math.min(
              0.65,
              baseChance * ((fa.brawlWeight + fb.brawlWeight) / 2)
            );
            if (rng.next() < weightedChance) {
              existing.lastBrawlTick = tick;
              existing.lastInteractionTick = tick;
              const accused = stressA >= stressB ? a : b;
              const victim = accused.id === a.id ? b : a;

              needsMoodManager.addThought(
                accused.id,
                `brawl_${tick}_${victim.id}`,
                `Brawled with ${victim.name}`,
                1500,
                { scaleByTraits: true, category: 'stress' }
              );
              needsMoodManager.addThought(
                victim.id,
                `brawl_${tick}_${accused.id}`,
                `Struck by ${accused.name} in a brawl`,
                1800,
                { scaleByTraits: true, category: 'stress' }
              );
              alerts.unshift({
                id: `brawl-${tick}-${accused.id}-${victim.id}`,
                tick,
                severity: 'warn',
                text: `${accused.name} started a brawl with ${victim.name}!`,
                x: accused.x,
                y: accused.y,
                z: accused.z,
              });
              callbacks?.onBrawl?.({
                accusedUnitId: accused.id,
                accusedName: accused.name,
                victimUnitId: victim.id,
                victimName: victim.name,
                x: accused.x,
                y: accused.y,
                z: accused.z,
                tick,
                crimeKind: 'tavern_brawl',
              });
              continue;
            }
          }
        }

        // Normal social interaction: build friendship or rivalry
        const avgSocial = (fa.socialAffinity + fb.socialAffinity) / 2;
        const clashChance =
          (fa.isVolatileTrait || fb.isVolatileTrait) && !(fa.isJovial || fb.isJovial)
            ? 0.35
            : 0.12;
        const isClash = rng.next() < clashChance;
        const baseDelta = isClash ? -rng.nextInt(4, 9) : Math.round(rng.nextInt(4, 9) * avgSocial);
        const delta = inTavern && !isClash ? baseDelta + 2 : baseDelta;

        const updated = this.adjustAffinity(a.id, a.name, b.id, b.name, delta, tick);
        if (!isClash) {
          needsMoodManager.addThought(
            a.id,
            inTavern ? 'tavern_cheer' : 'pleasant_chat',
            inTavern ? `Shared a mug with ${b.name}` : `Spoke warmly with ${b.name}`,
            inTavern ? -180 : -110,
            { scaleByTraits: true, category: 'social' }
          );
          needsMoodManager.addThought(
            b.id,
            inTavern ? 'tavern_cheer' : 'pleasant_chat',
            inTavern ? `Shared a mug with ${a.name}` : `Spoke warmly with ${a.name}`,
            inTavern ? -180 : -110,
            { scaleByTraits: true, category: 'social' }
          );
          if (updated.kind === 'spouse' && rng.next() < 0.25) {
            // Ensure marriage milestone is only noted once via thought id
            needsMoodManager.addThought(
              a.id,
              `married_${b.id}`,
              `Happily wed to ${b.name}`,
              -800,
              { scaleByTraits: true, category: 'social' }
            );
            needsMoodManager.addThought(
              b.id,
              `married_${a.id}`,
              `Happily wed to ${a.name}`,
              -800,
              { scaleByTraits: true, category: 'social' }
            );
          }
        }
      }
    }
  }

  serialize(): SocialSerializedState {
    return {
      traits: Array.from(this.traitsByUnit.entries()).map(([id, traits]) => [id, [...traits]]),
      relationships: Array.from(this.relationships.values()).map((r) => ({ ...r })),
      shades: Array.from(this.shades.values()).map((s) => ({ ...s })),
      dedicatedSlabs: Array.from(this.dedicatedSlabs.entries()),
    };
  }

  restore(data?: Partial<SocialSerializedState>): void {
    this.clear();
    if (!data) return;
    if (Array.isArray(data.traits)) {
      for (const [id, traits] of data.traits) {
        if (typeof id === 'number' && Array.isArray(traits)) {
          this.traitsByUnit.set(id, [...traits]);
        }
      }
    }
    if (Array.isArray(data.relationships)) {
      for (const r of data.relationships) {
        this.relationships.set(r.key, { ...r });
      }
    }
    if (Array.isArray(data.shades)) {
      for (const s of data.shades) {
        this.shades.set(s.unitId, { ...s });
      }
    }
    if (Array.isArray(data.dedicatedSlabs)) {
      for (const [furnitureId, unitId] of data.dedicatedSlabs) {
        if (typeof furnitureId === 'number' && typeof unitId === 'number') {
          this.dedicatedSlabs.set(furnitureId, unitId);
        }
      }
    }
  }
}
