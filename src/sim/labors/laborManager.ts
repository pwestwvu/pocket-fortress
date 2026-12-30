import {
  type ExclusiveToolKind,
  LABOR_META,
  LaborId,
  type LaborIdValue,
  type SkillIdValue,
} from '../../shared/constants';
import type {
  LaborLock,
  LaborPresetId,
  SettlerLaborState,
} from '../../shared/types';

export interface SettlerLaborRecord {
  unitId: number;
  name: string;
  role: string;
  equippedTool: ExclusiveToolKind | null;
  locks: Record<LaborIdValue, LaborLock>;
  effective: Record<LaborIdValue, boolean>;
  skills: Partial<Record<SkillIdValue, number>>;
  attrBonus: number;
  isSoldier?: boolean;
  isResident?: boolean;
}

const EXCLUSIVE_TOOL_LABORS: readonly LaborIdValue[] = [
  LaborId.MINING,
  LaborId.WOODCUTTING,
  LaborId.HUNTING,
];

function createEmptyLocks(fill: LaborLock = 'auto'): Record<LaborIdValue, LaborLock> {
  const rec = {} as Record<LaborIdValue, LaborLock>;
  for (const meta of LABOR_META) {
    rec[meta.id] = fill;
  }
  return rec;
}

function createEmptyEffective(fill = false): Record<LaborIdValue, boolean> {
  const rec = {} as Record<LaborIdValue, boolean>;
  for (const meta of LABOR_META) {
    rec[meta.id] = fill;
  }
  return rec;
}

export function resolveLaborId(laborId: string | LaborIdValue): LaborIdValue | null {
  if (typeof laborId === 'number') {
    return laborId >= 0 && laborId < LABOR_META.length ? (laborId as LaborIdValue) : null;
  }
  const asNum = Number(laborId);
  if (!Number.isNaN(asNum) && String(asNum) === laborId.trim()) {
    return asNum >= 0 && asNum < LABOR_META.length ? (asNum as LaborIdValue) : null;
  }
  const lower = laborId.trim().toLowerCase();
  const found = LABOR_META.find(
    (m) => m.key === lower || m.label.toLowerCase() === lower || m.shortLabel.toLowerCase() === lower
  );
  return found ? found.id : null;
}

export class LaborManager {
  private autoLaborEnabled = true;
  private records = new Map<number, SettlerLaborRecord>();

  clear(): void {
    this.records.clear();
  }

  isAutoLaborEnabled(): boolean {
    return this.autoLaborEnabled;
  }

  setAutoLaborEnabled(enabled: boolean): void {
    this.autoLaborEnabled = enabled;
  }

  registerSettler(
    unitId: number,
    name: string,
    role: string,
    skills: Partial<Record<SkillIdValue, number>> = {},
    attrBonus = 0
  ): void {
    const existing = this.records.get(unitId);
    if (existing) {
      existing.name = name;
      existing.role = role;
      existing.skills = { ...skills };
      existing.attrBonus = attrBonus;
      return;
    }

    const locks = createEmptyLocks('auto');
    const effective = createEmptyEffective(false);
    this.records.set(unitId, {
      unitId,
      name,
      role,
      equippedTool: null,
      locks,
      effective,
      skills: { ...skills },
      attrBonus,
    });
  }

  registerResident(
    unitId: number,
    name: string,
    role: string,
    skills: Partial<Record<SkillIdValue, number>> = {},
    attrBonus = 0
  ): void {
    const existing = this.records.get(unitId);
    if (existing) {
      existing.name = name;
      existing.role = role;
      existing.skills = { ...skills };
      existing.attrBonus = attrBonus;
      existing.isResident = true;
      return;
    }

    const locks = createEmptyLocks('auto');
    const effective = createEmptyEffective(false);
    this.records.set(unitId, {
      unitId,
      name,
      role,
      equippedTool: null,
      locks,
      effective,
      skills: { ...skills },
      attrBonus,
      isResident: true,
    });
  }

  getRecord(unitId: number): SettlerLaborRecord | undefined {
    return this.records.get(unitId);
  }

  getSkillLevel(unitId: number, skillId: SkillIdValue | null): number {
    if (skillId === null) return 0;
    const rec = this.records.get(unitId);
    if (!rec) return 0;
    return rec.skills[skillId] ?? 0;
  }

  setSkillLevel(unitId: number, skillId: SkillIdValue, level: number): void {
    const rec = this.records.get(unitId);
    if (!rec) return;
    rec.skills[skillId] = level;
  }

  isLaborEnabled(unitId: number, laborId: LaborIdValue): boolean {
    const rec = this.records.get(unitId);
    if (!rec) return true;
    return rec.effective[laborId] ?? false;
  }

  getAssignedLaborNames(unitId: number): string[] {
    const rec = this.records.get(unitId);
    if (!rec) return [];
    const names: string[] = [];
    for (const meta of LABOR_META) {
      if (rec.effective[meta.id]) {
        names.push(meta.label);
      }
    }
    return names;
  }

  setLock(unitId: number, laborId: string | LaborIdValue, lock: LaborLock): boolean {
    const rec = this.records.get(unitId);
    const id = resolveLaborId(laborId);
    if (!rec || id === null) return false;

    rec.locks[id] = lock;
    if (lock === 'on') {
      rec.effective[id] = true;
    } else if (lock === 'off') {
      rec.effective[id] = false;
    }
    this.syncEquippedTool(rec);
    return true;
  }

  applyPreset(unitId: number, preset: LaborPresetId): boolean {
    const rec = this.records.get(unitId);
    if (!rec) return false;

    if (preset === 'all_auto') {
      for (const meta of LABOR_META) {
        rec.locks[meta.id] = 'auto';
      }
      return true;
    }

    if (preset === 'soldier_off') {
      for (const meta of LABOR_META) {
        rec.locks[meta.id] = 'off';
        rec.effective[meta.id] = false;
      }
      this.syncEquippedTool(rec);
      return true;
    }

    // Start from 'off' for specialist presets, then enable core + auto logistics
    for (const meta of LABOR_META) {
      rec.locks[meta.id] = 'off';
      rec.effective[meta.id] = false;
    }

    const enableOn = (ids: LaborIdValue[]) => {
      for (const id of ids) {
        rec.locks[id] = 'on';
        rec.effective[id] = true;
      }
    };
    const enableAuto = (ids: LaborIdValue[]) => {
      for (const id of ids) {
        rec.locks[id] = 'auto';
      }
    };

    switch (preset) {
      case 'miner':
        enableOn([LaborId.MINING]);
        enableAuto([LaborId.STONE_DETAILING, LaborId.HAUL_HEAVY]);
        break;
      case 'farmer':
        enableOn([LaborId.FARMING, LaborId.HERBALISM, LaborId.BREWING, LaborId.COOKING]);
        enableAuto([LaborId.HAUL_GOODS]);
        break;
      case 'builder':
        enableOn([LaborId.CONSTRUCTION, LaborId.MASONRY, LaborId.CARPENTRY]);
        enableAuto([LaborId.HAUL_HEAVY]);
        break;
      case 'crafter':
        enableOn([
          LaborId.CRAFTING,
          LaborId.SMITHING,
          LaborId.CARPENTRY,
          LaborId.MASONRY,
          LaborId.STONE_DETAILING,
        ]);
        enableAuto([LaborId.HAUL_GOODS]);
        break;
    }

    this.syncEquippedTool(rec);
    return true;
  }

  private syncEquippedTool(rec: SettlerLaborRecord): void {
    if (rec.effective[LaborId.MINING]) rec.equippedTool = 'pick';
    else if (rec.effective[LaborId.WOODCUTTING]) rec.equippedTool = 'broadaxe';
    else if (rec.effective[LaborId.HUNTING]) rec.equippedTool = 'crossbow';
    else rec.equippedTool = null;
  }

  private isSpecialist(rec: SettlerLaborRecord): boolean {
    for (const meta of LABOR_META) {
      if (meta.skillId === null) continue;
      if ((rec.skills[meta.skillId] ?? 0) >= 4) return true;
    }
    return false;
  }

  private hasDifferentExclusiveTool(
    rec: SettlerLaborRecord,
    targetLaborId: LaborIdValue
  ): boolean {
    const targetMeta = LABOR_META[targetLaborId];
    if (!targetMeta?.exclusiveTool) return false;
    for (const otherId of EXCLUSIVE_TOOL_LABORS) {
      if (otherId !== targetLaborId && rec.effective[otherId]) {
        return true;
      }
    }
    return false;
  }

  /**
   * Demand-driven Auto-Labor heuristic (F21):
   * - Respects explicit 'on' / 'off' locks
   * - Enforces {MINING, WOODCUTTING, HUNTING} tool exclusivity for 'auto' cells
   * - Ranks eligible settlers by (skillLevel * 3 + attrBonus - assignedCount * 1.5)
   * - Protects skill >= 4 specialists from routine hauling unless foodCorpseBacklog > 25
   */
  recompute(
    demandByLabor: Partial<Record<LaborIdValue, number>>,
    foodCorpseBacklog = 0
  ): void {
    const list = Array.from(this.records.values());
    if (list.length === 0) return;

    // 1. Apply explicit locks and clear 'auto' cells when autoLaborEnabled
    const assignedCounts = new Map<number, number>();
    for (const rec of list) {
      let count = 0;
      for (const meta of LABOR_META) {
        const lock = rec.locks[meta.id];
        if (lock === 'on') {
          rec.effective[meta.id] = true;
          count++;
        } else if (lock === 'off') {
          rec.effective[meta.id] = false;
        } else if (this.autoLaborEnabled) {
          rec.effective[meta.id] = false;
        } else if (rec.effective[meta.id]) {
          count++;
        }
      }
      assignedCounts.set(rec.unitId, count);
    }

    if (!this.autoLaborEnabled) {
      for (const rec of list) this.syncEquippedTool(rec);
      return;
    }

    // 2. Sort labors by demand descending so highest-demand labors pick best workers first
    const orderedLabors = [...LABOR_META].sort((a, b) => {
      const da = demandByLabor[a.id] ?? 0;
      const db = demandByLabor[b.id] ?? 0;
      return db - da || a.id - b.id;
    });

    for (const meta of orderedLabors) {
      const demand = demandByLabor[meta.id] ?? 0;
      if (demand <= 0) continue;

      // Count already locked-on workers
      let activeForLabor = list.filter((r) => r.effective[meta.id]).length;
      const desired = Math.min(list.length, Math.max(1, Math.ceil(demand / 2)));
      if (activeForLabor >= desired) continue;

      const isHauling =
        meta.id === LaborId.HAUL_HEAVY ||
        meta.id === LaborId.HAUL_GOODS ||
        meta.id === LaborId.BURIAL_REFUSE;

      // Rank eligible 'auto' candidates
      const candidates = list
        .filter((rec) => {
          if (rec.locks[meta.id] !== 'auto') return false;
          if (rec.isSoldier || rec.isResident) return false;
          if (this.hasDifferentExclusiveTool(rec, meta.id)) return false;
          if (isHauling && foodCorpseBacklog <= 25 && this.isSpecialist(rec)) {
            return false;
          }
          return true;
        })
        .map((rec) => {
          const skill = meta.skillId !== null ? (rec.skills[meta.skillId] ?? 0) : 0;
          const assigned = assignedCounts.get(rec.unitId) ?? 0;
          const score = skill * 3 + rec.attrBonus - assigned * 1.5;
          return { rec, score };
        })
        .sort((a, b) => b.score - a.score || a.rec.unitId - b.rec.unitId);

      for (const { rec } of candidates) {
        if (activeForLabor >= desired) break;
        rec.effective[meta.id] = true;
        assignedCounts.set(rec.unitId, (assignedCounts.get(rec.unitId) ?? 0) + 1);
        activeForLabor++;
      }
    }

    for (const rec of list) {
      this.syncEquippedTool(rec);
    }
  }

  toSnapshotStates(): SettlerLaborState[] {
    return Array.from(this.records.values()).map((rec) => ({
      unitId: rec.unitId,
      name: rec.name,
      role: rec.role,
      equippedTool: rec.equippedTool,
      locks: { ...rec.locks },
      effective: { ...rec.effective },
      skills: { ...rec.skills },
    }));
  }

  serialize(): {
    autoLaborEnabled: boolean;
    records: SettlerLaborRecord[];
  } {
    return {
      autoLaborEnabled: this.autoLaborEnabled,
      records: Array.from(this.records.values()).map((r) => ({
        ...r,
        locks: { ...r.locks },
        effective: { ...r.effective },
        skills: { ...r.skills },
      })),
    };
  }

  restore(data?: {
    autoLaborEnabled?: boolean;
    records?: SettlerLaborRecord[];
  }): void {
    this.clear();
    if (!data) return;
    if (typeof data.autoLaborEnabled === 'boolean') {
      this.autoLaborEnabled = data.autoLaborEnabled;
    }
    if (Array.isArray(data.records)) {
      for (const rec of data.records) {
        this.records.set(rec.unitId, {
          ...rec,
          locks: { ...rec.locks },
          effective: { ...rec.effective },
          skills: { ...rec.skills },
        });
      }
    }
  }
}
