import {
  ItemQuality,
  type ItemQualityValue,
  QUALITY_COMBAT_MULT,
  QUALITY_VALUE_MULT,
  SKILL_NAMES,
  SKILL_RANK_NAMES,
  type SkillIdValue,
  xpForNextSkillRank,
} from '../../shared/constants';
import type { Mulberry32 } from '../../shared/rng';
import type { LaborManager } from '../labors/laborManager';

export function getSkillRankName(rank: number): string {
  const clamped = Math.max(0, Math.min(SKILL_RANK_NAMES.length - 1, Math.floor(rank)));
  return SKILL_RANK_NAMES[clamped];
}

export function getSkillName(skillId: SkillIdValue): string {
  return SKILL_NAMES[skillId] ?? `Skill #${skillId}`;
}

export function awardSkillXp(
  skills: Record<number, number>,
  skillXp: Record<number, number>,
  skillId: SkillIdValue,
  xpGain: number,
  laborManager?: LaborManager,
  unitId?: number
): { rank: number; rankedUp: boolean } {
  let rank = skills[skillId] ?? 0;
  let xp = (skillXp[skillId] ?? 0) + Math.max(0, Math.floor(xpGain));
  let rankedUp = false;

  while (rank < 20) {
    const nextRank = rank + 1;
    const needed = xpForNextSkillRank(nextRank);
    if (xp < needed) break;
    xp -= needed;
    rank = nextRank;
    rankedUp = true;
  }

  skills[skillId] = rank;
  skillXp[skillId] = xp;

  if (rankedUp && laborManager && unitId !== undefined) {
    laborManager.setSkillLevel(unitId, skillId, rank);
  }

  return { rank, rankedUp };
}

/**
 * GDD §7.2: roll = skill * 3 + rng(0..15) + moodModifier
 * 0..21: Plain, 22..29: Neat, 30..34: Fine, 35..44: Superior,
 * 45..54: Exquisite, 55+: 33% Mastercraft else Exquisite
 */
export function rollItemQuality(
  skillRank: number,
  rng: Mulberry32,
  moodModifier = 0
): ItemQualityValue {
  const roll = Math.max(0, skillRank) * 3 + rng.nextInt(0, 15) + moodModifier;
  if (roll <= 21) return ItemQuality.PLAIN;
  if (roll <= 29) return ItemQuality.NEAT;
  if (roll <= 34) return ItemQuality.FINE;
  if (roll <= 44) return ItemQuality.SUPERIOR;
  if (roll <= 54) return ItemQuality.EXQUISITE;
  return rng.next() < 0.33 ? ItemQuality.MASTERCRAFT : ItemQuality.EXQUISITE;
}

export function getItemCombatMultiplier(quality: ItemQualityValue): number {
  return QUALITY_COMBAT_MULT[quality] ?? 1.0;
}

export function getItemValueMk(baseValue: number, quality: ItemQualityValue): number {
  return Math.max(1, Math.round(baseValue * (QUALITY_VALUE_MULT[quality] ?? 1.0)));
}

export function getTopSkillsForEntity(
  skills: Record<number, number> | undefined,
  skillXp: Record<number, number> | undefined,
  limit = 4
): Array<{ name: string; rank: number; xp: number }> {
  if (!skills) return [];
  return Object.entries(skills)
    .map(([k, rank]) => {
      const id = Number(k) as SkillIdValue;
      return {
        name: getSkillName(id),
        rank: rank ?? 0,
        xp: skillXp?.[id] ?? 0,
      };
    })
    .filter((entry) => entry.rank > 0 || entry.xp > 0)
    .sort((a, b) => b.rank - a.rank || b.xp - a.xp)
    .slice(0, limit);
}
