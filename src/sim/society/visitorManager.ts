import {
  FACTION_NAMES,
  FactionId,
  type FactionIdValue,
  MAP_HEIGHT,
  MAP_WIDTH,
  type VisitorRole,
} from '../../shared/constants';
import type { Mulberry32 } from '../../shared/rng';
import type { PetitionSummary, VisitorSummary } from '../../shared/types';
import type { LaborManager } from '../labors/laborManager';
import type { NeedsMoodManager } from '../needs/needsMoodManager';
import type { RoomManager, RoomZone } from '../rooms/roomManager';
import type { SocialManager } from './socialManager';

export type VisitorActivity =
  | 'arriving'
  | 'socializing'
  | 'performing'
  | 'praying'
  | 'studying'
  | 'patrolling';

export interface VisitorRecord {
  unitId: number;
  name: string;
  factionId: FactionIdValue;
  factionName: string;
  role: VisitorRole;
  status: 'visiting' | 'resident';
  targetZoneId?: number;
  x: number;
  y: number;
  z: number;
  arrivalTick: number;
  stayDurationTicks: number;
  petitionSubmitted: boolean;
  petitionPending: boolean;
  activity: VisitorActivity;
  lastActionTick: number;
}

export interface VisitorStepContext {
  tick: number;
  roomManager: RoomManager;
  socialManager?: SocialManager;
  rng: Mulberry32;
  nextUnitId: () => number;
  settlers?: Array<{ id: number; name: string; x: number; y: number; z: number; hpPct: number }>;
  needsMoodManager?: NeedsMoodManager;
  onPetition?: (petition: Omit<PetitionSummary, 'id' | 'status'>) => void;
  onVisitorArrived?: (visitor: VisitorRecord) => void;
  onVisitorActivity?: (visitor: VisitorRecord, activity: VisitorActivity) => void;
  spawnIntervalTicks?: number;
  maxVisitors?: number;
  petitionDelayTicks?: number;
}

export interface VisitorStepResult {
  spawned: VisitorRecord[];
  petitions: Array<Omit<PetitionSummary, 'id' | 'status'>>;
  departed: VisitorRecord[];
}

export interface VisitorSerializedState {
  visitors: VisitorRecord[];
  lastSpawnTick: number;
  nameCounter: number;
}

const ALLIED_FACTIONS: readonly FactionIdValue[] = [
  FactionId.CRAGHOLD_LEAGUE,
  FactionId.BOUGHKIN_CONCLAVE,
  FactionId.SUNREACH_FREEHOLDS,
];

const VISITOR_FIRST_NAMES = [
  'Kaelen',
  'Mirella',
  'Torin',
  'Sera',
  'Bram',
  'Lyra',
  'Orin',
  'Vesper',
  'Dain',
  'Rowan',
  'Cora',
  'Elowen',
  'Garrick',
  'Nia',
  'Fenris',
  'Talia',
] as const;

const VISITOR_EPITHETS = [
  'of the Ridge',
  'Songweaver',
  'Wayfarer',
  'Ashborne',
  'Lanternkeeper',
  'Stoneward',
  'Dawnrunner',
  'Oakhart',
] as const;

function pickZoneCenter(zone: RoomZone): { x: number; y: number; z: number } {
  if (zone.tiles.length === 0) {
    return {
      x: Math.floor((zone.rect.x0 + zone.rect.x1) / 2),
      y: Math.floor((zone.rect.y0 + zone.rect.y1) / 2),
      z: zone.z,
    };
  }
  const midIdx = zone.tiles[Math.floor(zone.tiles.length / 2)];
  const x = midIdx % MAP_WIDTH;
  const y = Math.floor((midIdx % (MAP_WIDTH * MAP_HEIGHT)) / MAP_WIDTH);
  return { x, y, z: zone.z };
}

function pickRoleForZone(zone: RoomZone, rng: Mulberry32): VisitorRole {
  if (zone.kind === 'temple') {
    return rng.nextInt(0, 2) === 0 ? 'traveler' : 'pilgrim';
  }
  if (zone.kind === 'guildhall') {
    const roll = rng.nextInt(0, 3);
    if (roll <= 1) return 'scholar';
    if (roll === 2) return 'mercenary';
    return 'traveler';
  }
  // tavern or other community zone
  const roll = rng.nextInt(0, 3);
  if (roll === 0) return 'bard';
  if (roll === 1) return 'mercenary';
  return 'traveler';
}

function pickActivityForZone(role: VisitorRole, zone?: RoomZone): VisitorActivity {
  if (zone?.kind === 'temple') return 'praying';
  if (zone?.kind === 'guildhall') {
    return role === 'mercenary' ? 'patrolling' : 'studying';
  }
  if (zone?.kind === 'tavern') {
    if (role === 'bard') return 'performing';
    if (role === 'mercenary') return 'patrolling';
    return 'socializing';
  }
  if (role === 'pilgrim') return 'praying';
  if (role === 'scholar') return 'studying';
  if (role === 'bard') return 'performing';
  if (role === 'mercenary') return 'patrolling';
  return 'socializing';
}

export class VisitorManager {
  private visitors = new Map<number, VisitorRecord>();
  private lastSpawnTick = -999;
  private nameCounter = 0;

  clear(): void {
    this.visitors.clear();
    this.lastSpawnTick = -999;
    this.nameCounter = 0;
  }

  getVisitors(): VisitorSummary[] {
    return Array.from(this.visitors.values()).map((v) => ({
      unitId: v.unitId,
      name: v.name,
      factionId: v.factionId,
      factionName: v.factionName,
      role: v.role,
      status: v.status,
      targetZoneId: v.targetZoneId,
      arrivalTick: v.arrivalTick,
      petitionPending: v.petitionPending,
    }));
  }

  getResidents(): VisitorSummary[] {
    return this.getVisitors().filter((v) => v.status === 'resident');
  }

  getVisitor(unitId: number): VisitorRecord | undefined {
    const v = this.visitors.get(unitId);
    return v ? { ...v } : undefined;
  }

  isVisitor(unitId: number): boolean {
    return this.visitors.has(unitId);
  }

  isResident(unitId: number): boolean {
    return this.visitors.get(unitId)?.status === 'resident';
  }

  approveResident(unitId: number, laborManager?: LaborManager): VisitorRecord | null {
    const v = this.visitors.get(unitId);
    if (!v) return null;
    v.status = 'resident';
    v.petitionPending = false;

    if (laborManager) {
      const roleLabel = v.role.charAt(0).toUpperCase() + v.role.slice(1);
      laborManager.registerResident(v.unitId, v.name, `Resident ${roleLabel}`);
    }
    return { ...v };
  }

  rejectVisitorPetition(unitId: number): boolean {
    const v = this.visitors.get(unitId);
    if (!v) return false;
    v.petitionPending = false;
    return true;
  }

  syncResidentState(unitId: number, patch: { x: number; y: number; z: number }): void {
    const v = this.visitors.get(unitId);
    if (!v || v.status !== 'resident') return;
    v.x = patch.x;
    v.y = patch.y;
    v.z = patch.z;
  }

  stepVisitors(ctx: VisitorStepContext): VisitorStepResult {
    const {
      tick,
      roomManager,
      socialManager,
      rng,
      nextUnitId,
      onPetition,
      onVisitorArrived,
      onVisitorActivity,
      spawnIntervalTicks = 90,
      maxVisitors = 6,
      petitionDelayTicks = 150,
    } = ctx;

    const result: VisitorStepResult = {
      spawned: [],
      petitions: [],
      departed: [],
    };

    const allZones = roomManager.getZones();
    const openCommunityZones = allZones.filter(
      (z) =>
        z.openToVisitors &&
        (z.kind === 'tavern' || z.kind === 'temple' || z.kind === 'guildhall') &&
        z.tiles.length > 0
    );

    const activeVisitingCount = Array.from(this.visitors.values()).filter(
      (v) => v.status === 'visiting'
    ).length;

    // 1. Spawn allied-faction visitors when open community zones exist
    if (
      openCommunityZones.length > 0 &&
      activeVisitingCount < maxVisitors &&
      tick - this.lastSpawnTick >= spawnIntervalTicks
    ) {
      const targetZone = openCommunityZones[rng.nextInt(0, openCommunityZones.length - 1)];
      const factionId = ALLIED_FACTIONS[rng.nextInt(0, ALLIED_FACTIONS.length - 1)];
      const role = pickRoleForZone(targetZone, rng);
      const unitId = nextUnitId();
      const first = VISITOR_FIRST_NAMES[this.nameCounter % VISITOR_FIRST_NAMES.length];
      const epithet = VISITOR_EPITHETS[Math.floor(this.nameCounter / VISITOR_FIRST_NAMES.length) % VISITOR_EPITHETS.length];
      this.nameCounter += 1;
      const name = `${first} ${epithet}`;
      const pos = pickZoneCenter(targetZone);

      const rec: VisitorRecord = {
        unitId,
        name,
        factionId,
        factionName: FACTION_NAMES[factionId] ?? 'Allied League',
        role,
        status: 'visiting',
        targetZoneId: targetZone.id,
        x: pos.x,
        y: pos.y,
        z: pos.z,
        arrivalTick: tick,
        stayDurationTicks: rng.nextInt(320, 520),
        petitionSubmitted: false,
        petitionPending: false,
        activity: pickActivityForZone(role, targetZone),
        lastActionTick: tick,
      };

      this.visitors.set(unitId, rec);
      this.lastSpawnTick = tick;
      socialManager?.assignTraits(unitId, tick + unitId);
      onVisitorArrived?.({ ...rec });
      result.spawned.push({ ...rec });
    }

    // 2. Step autonomous activities, stay petitions, and departures
    for (const v of Array.from(this.visitors.values())) {
      let zone = v.targetZoneId !== undefined ? roomManager.getZone(v.targetZoneId) : undefined;
      if (!zone || (v.status === 'visiting' && !zone.openToVisitors)) {
        const pool = v.status === 'resident'
          ? allZones.filter((z) => z.kind === 'tavern' || z.kind === 'temple' || z.kind === 'guildhall')
          : openCommunityZones;
        zone = pool.length > 0 ? pool[rng.nextInt(0, pool.length - 1)] : undefined;
        v.targetZoneId = zone?.id;
        if (zone) {
          const pos = pickZoneCenter(zone);
          v.x = pos.x;
          v.y = pos.y;
          v.z = pos.z;
        }
      }

      const nextActivity = pickActivityForZone(v.role, zone);
      if (nextActivity !== v.activity || tick - v.lastActionTick >= 60) {
        v.activity = nextActivity;
        v.lastActionTick = tick;
        onVisitorActivity?.({ ...v }, nextActivity);
      }

      // Submit stay petition after spending time in an open zone
      if (
        v.status === 'visiting' &&
        !v.petitionSubmitted &&
        tick - v.arrivalTick >= petitionDelayTicks
      ) {
        v.petitionSubmitted = true;
        v.petitionPending = true;
        const petition: Omit<PetitionSummary, 'id' | 'status'> = {
          kind: 'visitor_residency',
          proposerName: v.name,
          proposerUnitId: v.unitId,
          factionId: v.factionId,
          title: `${v.name} Requests Residency`,
          detail: `${v.name} (${v.role} of ${v.factionName}) wishes to stay as an autonomous resident.`,
          arrivalTick: tick,
        };
        onPetition?.(petition);
        result.petitions.push(petition);
      }

      // Depart if visiting stay expired and no pending petition
      if (
        v.status === 'visiting' &&
        !v.petitionPending &&
        tick - v.arrivalTick >= v.stayDurationTicks
      ) {
        this.visitors.delete(v.unitId);
        result.departed.push({ ...v });
      }
    }

    return result;
  }

  serialize(): VisitorSerializedState {
    return {
      visitors: Array.from(this.visitors.values()).map((v) => ({ ...v })),
      lastSpawnTick: this.lastSpawnTick,
      nameCounter: this.nameCounter,
    };
  }

  restore(data?: Partial<VisitorSerializedState>): void {
    this.clear();
    if (!data) return;
    if (typeof data.lastSpawnTick === 'number') this.lastSpawnTick = data.lastSpawnTick;
    if (typeof data.nameCounter === 'number') this.nameCounter = data.nameCounter;
    if (Array.isArray(data.visitors)) {
      for (const v of data.visitors) {
        this.visitors.set(v.unitId, { ...v });
      }
    }
  }
}
