import {
  BODY_ZONES,
  type BodyZoneId,
  ItemKind,
  ItemQuality,
  LaborId,
  SkillId,
  type SkillIdValue,
  type WoundKind,
  getMaterialProperties,
} from '../../shared/constants';
import type { Mulberry32 } from '../../shared/rng';
import type {
  CombatLogEntry,
  UiAlert,
  WoundSummary,
} from '../../shared/types';
import type { ItemRecord, ItemStore } from '../items/itemStore';
import type { LaborManager } from '../labors/laborManager';
import type { NeedsMoodManager } from '../needs/needsMoodManager';
import type { RoomManager } from '../rooms/roomManager';
import type { SerializedEntity } from '../serialization';
import {
  awardSkillXp,
  getItemCombatMultiplier,
} from '../workshops/skillQuality';

export function getWeaponMaterialMultiplier(materialId?: number): number {
  if (materialId === undefined) return 1.0;
  return getMaterialProperties(materialId).weaponMult;
}

export function getArmorMaterialMultiplier(materialId?: number): number {
  if (materialId === undefined) return 1.0;
  return getMaterialProperties(materialId).armorMult;
}

export interface WoundRecord {
  id: number;
  zone: BodyZoneId;
  kind: WoundKind;
  severity: number; // 1..100
  treated: boolean; // Diagnosed
  sutured: boolean;
  splinted: boolean;
  bandaged: boolean;
  bleedRate: number; // blood lost per 10 ticks
  healTicksRemaining: number;
}

export interface CombatUnitState {
  unitId: number;
  bloodVolume: number; // 0..100
  unconscious: boolean;
  stunTicks: number;
  hasCrutch: boolean;
  rescuedToInfirmary: boolean;
  wounds: WoundRecord[];
}

export interface AttackActor {
  id: number;
  name: string;
  x: number;
  y: number;
  z: number;
  hpPct: number;
  weaponName: string;
  baseDamage: number;
  damageType: 'slash' | 'pierce' | 'crush';
  weaponQuality?: number;
  weaponMetalMult?: number;
  weaponMaterialId?: number;
  combatSkill?: number;
  isSettler?: boolean;
}

export interface DefenseActor {
  id: number;
  name: string;
  x: number;
  y: number;
  z: number;
  hpPct: number;
  dodgeSkill?: number;
  shieldSkill?: number;
  parrySkill?: number;
  hasShield?: boolean;
  hasWeapon?: boolean;
  armorResist?: number;
  armorQuality?: number;
  armorMaterialId?: number;
  isSettler?: boolean;
  carriedItemId?: number;
}

const MAX_COMBAT_LOG = 40;

export class CombatManager {
  private states = new Map<number, CombatUnitState>();
  private combatLog: CombatLogEntry[] = [];
  private nextWoundId = 1;
  private nextLogId = 1;

  clear(): void {
    this.states.clear();
    this.combatLog = [];
    this.nextWoundId = 1;
    this.nextLogId = 1;
  }

  getUnitState(unitId: number): CombatUnitState {
    let st = this.states.get(unitId);
    if (!st) {
      st = {
        unitId,
        bloodVolume: 100,
        unconscious: false,
        stunTicks: 0,
        hasCrutch: false,
        rescuedToInfirmary: false,
        wounds: [],
      };
      this.states.set(unitId, st);
    }
    return st;
  }

  removeUnitState(unitId: number): void {
    this.states.delete(unitId);
  }

  getCombatLog(): CombatLogEntry[] {
    return this.combatLog.map((entry) => ({ ...entry }));
  }

  getWoundSummaries(unitId: number): WoundSummary[] {
    const st = this.states.get(unitId);
    if (!st) return [];
    return st.wounds.map((w) => ({
      id: w.id,
      zone: w.zone,
      kind: w.kind,
      severity: w.severity,
      treated: w.treated,
      sutured: w.sutured,
      splinted: w.splinted,
      bandaged: w.bandaged,
    }));
  }

  getBloodPct(unitId: number): number {
    return Math.max(0, Math.min(100, Math.round(this.getUnitState(unitId).bloodVolume)));
  }

  isUnconscious(unitId: number): boolean {
    return this.getUnitState(unitId).unconscious;
  }

  isStunned(unitId: number): boolean {
    return this.getUnitState(unitId).stunTicks > 0;
  }

  hasArmOrHandFracture(unitId: number): boolean {
    const st = this.states.get(unitId);
    if (!st) return false;
    return st.wounds.some(
      (w) =>
        w.kind === 'fracture' &&
        (w.zone === 'l_arm' ||
          w.zone === 'r_arm' ||
          w.zone === 'l_hand' ||
          w.zone === 'r_hand')
    );
  }

  hasLegFracture(unitId: number): boolean {
    const st = this.states.get(unitId);
    if (!st) return false;
    return st.wounds.some(
      (w) => w.kind === 'fracture' && (w.zone === 'l_leg' || w.zone === 'r_leg')
    );
  }

  getMovementSpeedMultiplier(unitId: number): number {
    const st = this.states.get(unitId);
    if (!st) return 1.0;
    if (st.unconscious || st.stunTicks > 0) return 0;
    if (this.hasLegFracture(unitId)) {
      return st.hasCrutch ? 0.75 : 0.5;
    }
    return 1.0;
  }

  rollHitZone(rng: Mulberry32): { id: BodyZoneId; label: string } {
    const roll = rng.nextInt(1, 100);
    let acc = 0;
    for (const zone of BODY_ZONES) {
      acc += zone.weight;
      if (roll <= acc) {
        return { id: zone.id, label: zone.label };
      }
    }
    return { id: 'torso', label: 'Torso' };
  }

  private pushLog(entry: Omit<CombatLogEntry, 'id'>): void {
    this.combatLog.unshift({
      id: this.nextLogId++,
      ...entry,
    });
    if (this.combatLog.length > MAX_COMBAT_LOG) {
      this.combatLog.length = MAX_COMBAT_LOG;
    }
  }

  /**
   * 8-Zone Combat Resolution Pipeline:
   * Dodge -> Shield Block / Weapon Parry -> Armor Mitigation -> Wound & Blood.
   */
  resolveAttack(
    attacker: AttackActor,
    defender: DefenseActor,
    tick: number,
    rng: Mulberry32,
    itemStore?: ItemStore,
    onSettlerDeath?: (unitId: number, x: number, y: number, z: number) => void
  ): {
    defenseResult: 'hit' | 'dodged' | 'blocked' | 'parried';
    damageDealt: number;
    woundApplied?: WoundRecord;
    defenderDied: boolean;
    droppedItemId?: number;
  } {
    if (defender.hpPct <= 0) {
      return { defenseResult: 'hit', damageDealt: 0, defenderDied: false };
    }

    const defState = this.getUnitState(defender.id);
    const zone = this.rollHitZone(rng);
    const canDefend = !defState.unconscious && defState.stunTicks <= 0;

    // 1. Dodge
    if (canDefend) {
      const legPenalty = this.hasLegFracture(defender.id) ? 0.5 : 1.0;
      const dodgeChance = Math.min(
        0.55,
        (0.05 + (defender.dodgeSkill ?? 0) * 0.03) * legPenalty
      );
      if (rng.next() < dodgeChance) {
        this.pushLog({
          tick,
          attacker: attacker.name,
          defender: defender.name,
          weapon: attacker.weaponName,
          hitZone: zone.label,
          defenseResult: 'dodged',
          summary: `${defender.name} dodged ${attacker.name}'s ${attacker.weaponName}`,
        });
        return { defenseResult: 'dodged', damageDealt: 0, defenderDied: false };
      }
    }

    // 2. Shield Block
    if (canDefend && defender.hasShield) {
      const blockChance = Math.min(0.5, 0.1 + (defender.shieldSkill ?? 0) * 0.03);
      if (rng.next() < blockChance) {
        this.pushLog({
          tick,
          attacker: attacker.name,
          defender: defender.name,
          weapon: attacker.weaponName,
          hitZone: zone.label,
          defenseResult: 'blocked',
          summary: `${defender.name} blocked ${attacker.name}'s ${attacker.weaponName} with shield`,
        });
        return { defenseResult: 'blocked', damageDealt: 0, defenderDied: false };
      }
    }

    // 3. Weapon Parry
    if (canDefend && defender.hasWeapon && attacker.damageType !== 'pierce') {
      const parryChance = Math.min(0.45, 0.06 + (defender.parrySkill ?? 0) * 0.025);
      if (rng.next() < parryChance) {
        this.pushLog({
          tick,
          attacker: attacker.name,
          defender: defender.name,
          weapon: attacker.weaponName,
          hitZone: zone.label,
          defenseResult: 'parried',
          summary: `${defender.name} parried ${attacker.name}'s ${attacker.weaponName}`,
        });
        return { defenseResult: 'parried', damageDealt: 0, defenderDied: false };
      }
    }

    // 4. Armor Mitigation
    const weaponQualMult = getItemCombatMultiplier((attacker.weaponQuality ?? ItemQuality.PLAIN) as 0);
    const matWeaponMult = getWeaponMaterialMultiplier(attacker.weaponMaterialId);
    const metalMult = attacker.weaponMetalMult ?? matWeaponMult;
    const skillMult = 1 + (attacker.combatSkill ?? 0) * 0.06;
    const rawAttack = attacker.baseDamage * weaponQualMult * metalMult * skillMult;

    const armorQualMult = getItemCombatMultiplier((defender.armorQuality ?? ItemQuality.PLAIN) as 0);
    const matArmorMult = getArmorMaterialMultiplier(defender.armorMaterialId);
    const armorMitigation = (defender.armorResist ?? 0) * armorQualMult * matArmorMult;
    const zoneMult = zone.id === 'head' ? 1.25 : zone.id === 'torso' ? 1.0 : 0.85;
    const netDamage = Math.max(2, Math.round((rawAttack - armorMitigation) * zoneMult));

    // Determine wound kind from damageType
    let woundKind: WoundKind = 'bruise';
    let bleedRate = 0;
    let stunDuration = 0;
    if (attacker.damageType === 'slash') {
      woundKind = netDamage >= 12 && rng.next() < 0.65 ? 'bleed' : 'cut';
      bleedRate = woundKind === 'bleed' ? Math.max(2, Math.round(netDamage * 0.25)) : 1;
    } else if (attacker.damageType === 'pierce') {
      if (rng.next() < 0.25) {
        woundKind = 'stun';
        stunDuration = 8;
      } else {
        woundKind = netDamage >= 10 ? 'bleed' : 'cut';
        bleedRate = woundKind === 'bleed' ? Math.max(2, Math.round(netDamage * 0.22)) : 1;
      }
    } else {
      // crush
      if (netDamage >= 18 && rng.next() < 0.55) {
        woundKind = 'fracture';
      } else if (rng.next() < 0.35) {
        woundKind = 'stun';
        stunDuration = 12;
      } else {
        woundKind = 'bruise';
      }
    }

    const severity = Math.max(5, Math.min(100, netDamage * 2));
    const wound: WoundRecord = {
      id: this.nextWoundId++,
      zone: zone.id,
      kind: woundKind,
      severity,
      treated: false,
      sutured: woundKind !== 'cut' && woundKind !== 'bleed',
      splinted: woundKind !== 'fracture',
      bandaged: false,
      bleedRate,
      healTicksRemaining: Math.max(120, Math.min(1680, severity * 16)),
    };

    defState.wounds.push(wound);
    if (defState.wounds.length > 12) {
      defState.wounds.shift();
    }
    if (stunDuration > 0) {
      defState.stunTicks = Math.max(defState.stunTicks, stunDuration);
    }

    // Immediate blood loss on cut/bleed
    if (bleedRate > 0) {
      defState.bloodVolume = Math.max(0, defState.bloodVolume - bleedRate * 2);
    }
    if (defState.bloodVolume < 40) {
      defState.unconscious = true;
    }

    // Arm/Hand fracture drops carried item
    let droppedItemId: number | undefined;
    if (
      woundKind === 'fracture' &&
      (zone.id === 'l_arm' || zone.id === 'r_arm' || zone.id === 'l_hand' || zone.id === 'r_hand') &&
      defender.carriedItemId !== undefined
    ) {
      droppedItemId = defender.carriedItemId;
      itemStore?.moveItem(droppedItemId, defender.x, defender.y, defender.z);
    }

    defender.hpPct = Math.max(0, defender.hpPct - netDamage);
    const defenderDied = defender.hpPct <= 0 || defState.bloodVolume <= 0;
    if (defenderDied) {
      defender.hpPct = 0;
      defState.bloodVolume = 0;
      if (defender.isSettler && onSettlerDeath) {
        onSettlerDeath(defender.id, defender.x, defender.y, defender.z);
      }
    }

    this.pushLog({
      tick,
      attacker: attacker.name,
      defender: defender.name,
      weapon: attacker.weaponName,
      hitZone: zone.label,
      defenseResult: 'hit',
      woundApplied: `${zone.label} ${woundKind}`,
      summary: `${attacker.name} hit ${defender.name}'s ${zone.label} (${netDamage} dmg, ${woundKind})`,
    });

    return {
      defenseResult: 'hit',
      damageDealt: netDamage,
      woundApplied: wound,
      defenderDied,
      droppedItemId,
    };
  }

  applyDirectDamage(
    defender: DefenseActor,
    attackerName: string,
    weaponName: string,
    damage: number,
    damageType: 'slash' | 'pierce' | 'crush',
    tick: number,
    rng: Mulberry32,
    onSettlerDeath?: (unitId: number, x: number, y: number, z: number) => void
  ): { defenderDied: boolean; woundApplied?: WoundRecord } {
    const defState = this.getUnitState(defender.id);
    const zone = this.rollHitZone(rng);
    const woundKind: WoundKind =
      damageType === 'crush'
        ? damage >= 25
          ? 'fracture'
          : 'bruise'
        : 'bleed';
    const bleedRate = woundKind === 'bleed' ? Math.max(2, Math.round(damage * 0.2)) : 0;
    const wound: WoundRecord = {
      id: this.nextWoundId++,
      zone: zone.id,
      kind: woundKind,
      severity: Math.min(100, damage * 2),
      treated: false,
      sutured: woundKind !== 'bleed',
      splinted: woundKind !== 'fracture',
      bandaged: false,
      bleedRate,
      healTicksRemaining: Math.max(120, Math.min(1680, damage * 24)),
    };
    defState.wounds.push(wound);
    if (bleedRate > 0) {
      defState.bloodVolume = Math.max(0, defState.bloodVolume - bleedRate * 2);
      if (defState.bloodVolume < 40) defState.unconscious = true;
    }
    defender.hpPct = Math.max(0, defender.hpPct - damage);
    const defenderDied = defender.hpPct <= 0 || defState.bloodVolume <= 0;
    if (defenderDied) {
      defender.hpPct = 0;
      if (defender.isSettler && onSettlerDeath) {
        onSettlerDeath(defender.id, defender.x, defender.y, defender.z);
      }
    }
    this.pushLog({
      tick,
      attacker: attackerName,
      defender: defender.name,
      weapon: weaponName,
      hitZone: zone.label,
      defenseResult: 'hit',
      woundApplied: `${zone.label} ${woundKind}`,
      summary: `${attackerName} struck ${defender.name}'s ${zone.label} (${damage} dmg, ${woundKind})`,
    });
    return { defenderDied, woundApplied: wound };
  }

  /**
   * Step bleeding, stun recovery, natural wound healing, and infirmary care.
   */
  stepTick(
    entities: SerializedEntity[],
    tick: number,
    roomManager: RoomManager,
    itemStore: ItemStore,
    laborManager: LaborManager,
    needsMoodManager: NeedsMoodManager,
    alerts: UiAlert[],
    onSettlerDeath: (unitId: number, x: number, y: number, z: number) => void
  ): void {
    // 1. Update bleeding, stun, and wound recovery for settlers
    for (const s of entities) {
      if (s.hpPct <= 0) continue;
      const st = this.states.get(s.id);
      if (!st) continue;

      if (st.stunTicks > 0) {
        st.stunTicks -= 1;
      }

      // Bleed every 10 ticks
      if (tick % 10 === 0) {
        let totalBleed = 0;
        for (const w of st.wounds) {
          if (!w.sutured && !w.bandaged && w.bleedRate > 0) {
            totalBleed += w.bleedRate;
          }
        }
        if (totalBleed > 0) {
          st.bloodVolume = Math.max(0, st.bloodVolume - totalBleed);
        } else if (st.bloodVolume < 100 && st.wounds.every((w) => w.sutured || w.bandaged || w.bleedRate === 0)) {
          // Gradual blood recovery when bleeding stopped
          st.bloodVolume = Math.min(100, st.bloodVolume + 1);
        }
      }

      if (st.bloodVolume < 40) {
        st.unconscious = true;
        s.task = 'Unconscious (Blood Loss)';
      } else if (st.unconscious && st.bloodVolume >= 45) {
        st.unconscious = false;
      }

      if (st.bloodVolume <= 0) {
        s.hpPct = 0;
        s.task = 'Deceased';
        onSettlerDeath(s.id, s.x, s.y, s.z);
        continue;
      }

      // Equip crutch if leg fractured & crutch available
      if (this.hasLegFracture(s.id) && !st.hasCrutch) {
        const crutch = itemStore
          .getAllItems()
          .find(
            (it) =>
              !it.forbidden &&
              it.kind === ItemKind.MEDICAL &&
              it.label.toLowerCase().includes('crutch')
          );
        if (crutch) {
          if (crutch.stackCount > 1) crutch.stackCount -= 1;
          else itemStore.removeItem(crutch.id);
          st.hasCrutch = true;
        }
      }

      // Heal wounds over time (faster when tended/bandaged/in infirmary)
      const inInfirmary = roomManager.getZoneAt(s.x, s.y, s.z)?.kind === 'infirmary';
      for (let i = st.wounds.length - 1; i >= 0; i--) {
        const w = st.wounds[i];
        let healStep = 1;
        if (w.treated) healStep += 1;
        if (w.bandaged || w.splinted) healStep += 1;
        if (inInfirmary) healStep += 2;
        w.healTicksRemaining -= healStep;
        if (w.healTicksRemaining <= 0) {
          st.wounds.splice(i, 1);
        }
      }

      if (st.wounds.length === 0 && s.hpPct < 100 && tick % 15 === 0) {
        s.hpPct = Math.min(100, s.hpPct + 2);
      }
      if (st.wounds.length === 0) {
        st.rescuedToInfirmary = false;
      }
    }

    // 2. Infirmary rescue & medical treatment by Medicine settlers
    if (tick % 5 !== 0) return;

    const infirmaries = roomManager.getZones().filter((z) => z.kind === 'infirmary');
    const medics = entities.filter(
      (s) =>
        s.hpPct > 0 &&
        !this.isUnconscious(s.id) &&
        !this.isStunned(s.id) &&
        laborManager.isLaborEnabled(s.id, LaborId.MEDICINE)
    );
    if (medics.length === 0) return;

    const patients = entities.filter((s) => {
      if (s.hpPct <= 0) return false;
      const st = this.states.get(s.id);
      return st !== undefined && (st.wounds.length > 0 || st.unconscious);
    });
    if (patients.length === 0) return;

    for (const medic of medics) {
      const patient = patients.find((p) => p.id !== medic.id) ?? patients[0];
      if (!patient) continue;
      const pState = this.getUnitState(patient.id);

      // Rescue to infirmary if infirmary exists and patient is not there
      if (infirmaries.length > 0 && !pState.rescuedToInfirmary) {
        const inf = infirmaries[0];
        const infX = Math.floor((inf.rect.x0 + inf.rect.x1) / 2);
        const infY = Math.floor((inf.rect.y0 + inf.rect.y1) / 2);
        if (patient.x !== infX || patient.y !== infY || patient.z !== inf.z) {
          patient.x = infX;
          patient.y = infY;
          patient.z = inf.z;
          patient.xFp = infX * 256;
          patient.yFp = infY * 256;
        }
        pState.rescuedToInfirmary = true;
        medic.task = `Rescued ${patient.name} to Infirmary`;
      }

      // Perform medical pipeline: Diagnose -> Suture -> Splint -> Bandage -> Tend
      const untreated = pState.wounds.find((w) => !w.treated);
      if (untreated) {
        untreated.treated = true;
        medic.task = `Diagnosing ${patient.name}`;
        this.awardMedicineXp(medic, needsMoodManager, laborManager, 15);
        continue;
      }

      const needsSuture = pState.wounds.find((w) => !w.sutured);
      if (needsSuture) {
        const thread = this.consumeMedicalSupply(itemStore, 'thread');
        if (thread || pState.wounds.length > 0) {
          needsSuture.sutured = true;
          needsSuture.bleedRate = 0;
          medic.task = `Suturing ${patient.name}`;
          this.awardMedicineXp(medic, needsMoodManager, laborManager, 20);
          continue;
        }
      }

      const needsSplint = pState.wounds.find((w) => !w.splinted);
      if (needsSplint) {
        const splint = this.consumeMedicalSupply(itemStore, 'splint');
        if (splint) {
          needsSplint.splinted = true;
          medic.task = `Splinting ${patient.name}`;
          this.awardMedicineXp(medic, needsMoodManager, laborManager, 25);
          continue;
        }
      }

      const needsBandage = pState.wounds.find((w) => !w.bandaged);
      if (needsBandage) {
        const cloth = this.consumeMedicalSupply(itemStore, 'cloth');
        if (cloth) {
          needsBandage.bandaged = true;
          needsBandage.bleedRate = 0;
          medic.task = `Bandaging ${patient.name}`;
          this.awardMedicineXp(medic, needsMoodManager, laborManager, 15);
          continue;
        }
      }

      // Tend patient
      if (pState.wounds.length > 0 || pState.bloodVolume < 100) {
        pState.bloodVolume = Math.min(100, pState.bloodVolume + 5);
        patient.hpPct = Math.min(100, patient.hpPct + 3);
        medic.task = `Tending ${patient.name}`;
        this.awardMedicineXp(medic, needsMoodManager, laborManager, 10);
      }

      if (pState.wounds.length === 0 && pState.bloodVolume >= 95 && patient.hpPct >= 95) {
        alerts.unshift({
          id: `healed-${tick}-${patient.id}`,
          tick,
          severity: 'info',
          text: `${patient.name} recovered in Infirmary`,
          x: patient.x,
          y: patient.y,
          z: patient.z,
        });
      }
    }
  }

  private consumeMedicalSupply(
    itemStore: ItemStore,
    kind: 'thread' | 'splint' | 'cloth'
  ): ItemRecord | null {
    const item = itemStore.getAllItems().find((it) => {
      if (it.forbidden) return false;
      const lower = it.label.toLowerCase();
      if (kind === 'thread') return it.kind === ItemKind.THREAD || lower.includes('thread');
      if (kind === 'splint') return it.kind === ItemKind.MEDICAL && lower.includes('splint');
      return it.kind === ItemKind.CLOTH || lower.includes('cloth');
    });
    if (!item) return null;
    if (item.stackCount > 1) item.stackCount -= 1;
    else itemStore.removeItem(item.id);
    return item;
  }

  private awardMedicineXp(
    medic: SerializedEntity,
    needsMoodManager: NeedsMoodManager,
    laborManager: LaborManager,
    xp: number
  ): void {
    if (!medic.skills) medic.skills = {};
    const mental = needsMoodManager.getState(medic.id);
    awardSkillXp(
      medic.skills,
      mental.skillXp,
      SkillId.MEDICINE as SkillIdValue,
      xp,
      laborManager,
      medic.id
    );
  }

  serialize(): {
    nextWoundId: number;
    nextLogId: number;
    states: CombatUnitState[];
    combatLog: CombatLogEntry[];
  } {
    return {
      nextWoundId: this.nextWoundId,
      nextLogId: this.nextLogId,
      states: Array.from(this.states.values()).map((st) => ({
        ...st,
        wounds: st.wounds.map((w) => ({ ...w })),
      })),
      combatLog: this.combatLog.map((c) => ({ ...c })),
    };
  }

  restore(data?: {
    nextWoundId?: number;
    nextLogId?: number;
    states?: CombatUnitState[];
    combatLog?: CombatLogEntry[];
  }): void {
    this.clear();
    if (!data) return;
    this.nextWoundId = data.nextWoundId ?? 1;
    this.nextLogId = data.nextLogId ?? 1;
    for (const st of data.states ?? []) {
      this.states.set(st.unitId, {
        ...st,
        wounds: (st.wounds ?? []).map((w) => ({ ...w })),
      });
    }
    this.combatLog = (data.combatLog ?? []).slice(0, MAX_COMBAT_LOG).map((c) => ({ ...c }));
  }
}
