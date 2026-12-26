import {
  EMBARK_POINTS_BUDGET,
  MAX_SKILLS_PER_SETTLER,
  MAX_STARTING_SKILL_RANK,
  SKILL_NAMES,
  SkillId,
  type SkillIdValue,
  SpriteId,
} from '../../shared/constants';
import type {
  EmbarkCrewPayload,
  SettlerDraft,
  SupplyItem,
} from '../../shared/types';

export const SKILL_RANK_POINT_COST = 10;

export interface CrewValidationResult {
  valid: boolean;
  pointsUsed: number;
  pointsRemaining: number;
  errors: string[];
  warnings: string[];
}

export function createDefaultSupplies(): SupplyItem[] {
  return [
    { id: 'mining_pick', label: 'Red Copper Mining Pick', category: 'tool', quantity: 2, unitCost: 35 },
    { id: 'broadaxe', label: 'Red Copper Broadaxe', category: 'tool', quantity: 2, unitCost: 35 },
    { id: 'smith_anvil', label: "Forged Iron Smith's Anvil", category: 'tool', quantity: 1, unitCost: 120 },
    { id: 'handcart', label: 'Handcart', category: 'tool', quantity: 1, unitCost: 40 },
    { id: 'step_ladder', label: 'Step-Ladder', category: 'tool', quantity: 1, unitCost: 20 },
    { id: 'brewed_drink', label: 'Brewed Drink', category: 'drink', quantity: 60, unitCost: 2 },
    { id: 'provisions', label: 'Provisions', category: 'food', quantity: 30, unitCost: 2 },
    { id: 'seed_sack', label: 'Subterranean Seed Sack', category: 'seed', quantity: 6, unitCost: 15 },
    { id: 'woven_cloth', label: 'Woven Cloth', category: 'textile', quantity: 5, unitCost: 8 },
    { id: 'thread_spool', label: 'Spool of Thread', category: 'textile', quantity: 5, unitCost: 4 },
    { id: 'woven_sack', label: 'Woven Sack', category: 'textile', quantity: 5, unitCost: 4 },
    { id: 'leather_quiver', label: 'Leather Quiver', category: 'ammo', quantity: 3, unitCost: 8 },
    { id: 'wooden_crossbow', label: 'Wooden Crossbow', category: 'ammo', quantity: 1, unitCost: 35 },
    { id: 'wooden_bolts', label: 'Wooden Bolts', category: 'ammo', quantity: 30, unitCost: 1 },
    { id: 'splint', label: 'Splint', category: 'medical', quantity: 3, unitCost: 5 },
    { id: 'crutch', label: 'Crutch', category: 'medical', quantity: 3, unitCost: 5 },
  ];
}

export function createQuickStartCrew(clanName = 'Craghold Expedition'): EmbarkCrewPayload {
  const settlers: SettlerDraft[] = [
    {
      name: 'Bramwell Flintbeard',
      skills: { [SkillId.MINING]: 5, [SkillId.APPRAISAL]: 1 },
    },
    {
      name: 'Tamsin Ironpick',
      skills: { [SkillId.MINING]: 5, [SkillId.STONECUTTING]: 1 },
    },
    {
      name: 'Orin Oakheart',
      skills: { [SkillId.CARPENTRY]: 5, [SkillId.WOODCUTTING]: 3 },
    },
    {
      name: 'Kaelen Shalehand',
      skills: { [SkillId.STONECUTTING]: 5, [SkillId.CRAFTING]: 1 },
    },
    {
      name: 'Mira Hearthsong',
      skills: { [SkillId.FARMING]: 5, [SkillId.BREWING]: 2, [SkillId.COOKING]: 1 },
    },
    {
      name: 'Doran Coppervein',
      skills: { [SkillId.BUTCHERING]: 3, [SkillId.TANNING]: 3, [SkillId.HERBALISM]: 3 },
    },
    {
      name: 'Sera Mossbrow',
      skills: { [SkillId.SMITHING]: 3, [SkillId.AXE_COMBAT]: 2, [SkillId.MEDICINE]: 1 },
    },
  ];

  return {
    clanName,
    settlers,
    supplies: createDefaultSupplies(),
  };
}

export function calculateCrewPointsCost(crew: EmbarkCrewPayload): number {
  let skillPts = 0;
  for (const settler of crew.settlers) {
    for (const val of Object.values(settler.skills)) {
      if (typeof val === 'number' && val > 0) {
        skillPts += val * SKILL_RANK_POINT_COST;
      }
    }
  }
  let supplyPts = 0;
  for (const item of crew.supplies) {
    if (item.quantity > 0) {
      supplyPts += item.quantity * item.unitCost;
    }
  }
  return skillPts + supplyPts;
}

export const computeEmbarkPointsUsed = calculateCrewPointsCost;

export function validateEmbarkCrew(crew: EmbarkCrewPayload): CrewValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!crew.settlers || crew.settlers.length === 0) {
    errors.push('At least 1 settler is required to embark.');
  }

  for (let i = 0; i < crew.settlers.length; i++) {
    const s = crew.settlers[i];
    let totalPicks = 0;
    for (const [k, rank] of Object.entries(s.skills)) {
      if (typeof rank !== 'number' || rank === 0) continue;
      if (rank < 0 || rank > MAX_STARTING_SKILL_RANK) {
        errors.push(
          `${s.name || `Settler ${i + 1}`} skill ${k} rank ${rank} exceeds 0..${MAX_STARTING_SKILL_RANK}.`
        );
      }
      totalPicks += rank;
    }
    if (totalPicks > MAX_SKILLS_PER_SETTLER) {
      errors.push(
        `${s.name || `Settler ${i + 1}`} has ${totalPicks} skill picks (max ${MAX_SKILLS_PER_SETTLER}).`
      );
    }
  }

  const pointsUsed = calculateCrewPointsCost(crew);
  const pointsRemaining = EMBARK_POINTS_BUDGET - pointsUsed;
  if (pointsUsed > EMBARK_POINTS_BUDGET) {
    errors.push(
      `Embark points exceeded: ${pointsUsed}/${EMBARK_POINTS_BUDGET}.`
    );
  }

  const pickCount =
    crew.supplies.find((i) => i.id === 'mining_pick')?.quantity ?? 0;
  if (pickCount <= 0) {
    warnings.push('Embarking with 0 Mining Picks.');
  }

  const drinkCount =
    crew.supplies.find((i) => i.id === 'brewed_drink')?.quantity ?? 0;
  if (drinkCount <= 0) {
    warnings.push('Embarking with 0 Brewed Drinks.');
  }

  return {
    valid: errors.length === 0,
    pointsUsed,
    pointsRemaining,
    errors,
    warnings,
  };
}

export function resolveSettlerPrimaryRoleAndSprite(settler: SettlerDraft): {
  role: string;
  sprite: number;
} {
  let topSkill: SkillIdValue = SkillId.MINING;
  let topRank = -1;
  for (const [k, v] of Object.entries(settler.skills)) {
    if (typeof v === 'number' && v > topRank) {
      topRank = v;
      topSkill = Number(k) as SkillIdValue;
    }
  }

  const role = topRank > 0 ? SKILL_NAMES[topSkill] ?? 'Delver' : 'Delver';
  let sprite: number = SpriteId.SETTLER_MINER;
  if (
    topSkill === SkillId.CARPENTRY ||
    topSkill === SkillId.WOODCUTTING ||
    topSkill === SkillId.FARMING ||
    topSkill === SkillId.HERBALISM
  ) {
    sprite = SpriteId.SETTLER_WOODWRIGHT;
  } else if (
    topSkill === SkillId.STONECUTTING ||
    topSkill === SkillId.MASONRY ||
    topSkill === SkillId.CRAFTING ||
    topSkill === SkillId.BREWING ||
    topSkill === SkillId.COOKING
  ) {
    sprite = SpriteId.SETTLER_STONECUTTER;
  }

  return { role, sprite };
}
