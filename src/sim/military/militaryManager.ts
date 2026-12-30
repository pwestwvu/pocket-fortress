import {
  ItemKind,
  MAP_HEIGHT,
  MAP_WIDTH,
  MAX_SQUADS,
  MAX_SQUAD_SIZE,
  type MetalTierPreference,
  RAIDER_SPECIES,
  SkillId,
  type SkillIdValue,
  SpriteId,
  type SquadSchedule,
  TRAP_KINDS,
  TRAP_META,
  TileFlag,
  TileShape,
  type TrapKind,
  type UniformPresetId,
} from '../../shared/constants';
import type { Mulberry32 } from '../../shared/rng';
import type {
  AutoPauseModalInfo,
  SquadSummary,
  UiAlert,
} from '../../shared/types';
import type { CombatManager } from '../combat/combatManager';
import type { ItemRecord, ItemStore } from '../items/itemStore';
import type { LaborManager } from '../labors/laborManager';
import type { NeedsMoodManager } from '../needs/needsMoodManager';
import type { RegionGraph } from '../path/regionGraph';
import type { RoomManager } from '../rooms/roomManager';
import type { SerializedEntity } from '../serialization';
import type { WildlifeManager } from '../wildlife/wildlifeManager';
import { awardSkillXp } from '../workshops/skillQuality';
import type { WorldGrid } from '../world/WorldGrid';
import { type MarkDirtyFn, isWalkable as isTileWalkable } from '../world/geometry';

export interface SquadRecord {
  id: number;
  name: string;
  memberIds: number[];
  uniform: UniformPresetId;
  metalPref: MetalTierPreference;
  schedule: SquadSchedule;
  orderTarget?: { x: number; y: number; z: number };
}

export interface RaiderEntity {
  id: number;
  speciesId: string;
  label: string;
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
  baseDamage: number;
  damageType: 'slash' | 'pierce' | 'crush';
  isRanged: boolean;
  canSmashDoors: boolean;
  attackCooldown: number;
  siegeGroup: boolean;
  arrivalTick: number;
}

export interface TrapInstance {
  id: number;
  kind: TrapKind;
  x: number;
  y: number;
  z: number;
  armed: boolean;
  capturedSpeciesLabel?: string;
}

export function isTrapKind(kind: string): kind is TrapKind {
  return (TRAP_KINDS as readonly string[]).includes(kind);
}

const METAL_MULT: Record<MetalTierPreference, number> = {
  any: 1.0,
  copper: 1.0,
  bronze: 1.15,
  iron: 1.3,
  steel: 1.5,
};

export class MilitaryManager {
  private nextSquadId = 1;
  private nextRaiderId = 20000;
  private nextTrapId = 1;
  private squads: SquadRecord[] = [];
  private safeZoneAlert = false;
  private raiders: RaiderEntity[] = [];
  private traps: TrapInstance[] = [];
  private pendingRemovedIds: number[] = [];
  private lastRaidTick = -1000;
  private siegeTierReached: 0 | 1 | 2 | 3 = 0;

  clear(): void {
    this.nextSquadId = 1;
    this.nextRaiderId = 20000;
    this.nextTrapId = 1;
    this.squads = [];
    this.safeZoneAlert = false;
    this.raiders = [];
    this.traps = [];
    this.pendingRemovedIds = [];
    this.lastRaidTick = -1000;
    this.siegeTierReached = 0;
  }

  getSquads(): SquadSummary[] {
    return this.squads.map((s) => ({
      id: s.id,
      name: s.name,
      memberIds: [...s.memberIds],
      uniform: s.uniform,
      metalPref: s.metalPref,
      schedule: s.schedule,
      orderTarget: s.orderTarget ? { ...s.orderTarget } : undefined,
    }));
  }

  isSafeZoneAlert(): boolean {
    return this.safeZoneAlert;
  }

  getRaiders(): RaiderEntity[] {
    return this.raiders;
  }

  getRaiderCount(): number {
    return this.raiders.length;
  }

  getRaiderAt(x: number, y: number, z: number): RaiderEntity | undefined {
    return this.raiders.find((r) => r.z === z && r.x === x && r.y === y);
  }

  hasActiveSiege(): boolean {
    return this.raiders.some((r) => r.siegeGroup);
  }

  getTraps(): TrapInstance[] {
    return this.traps;
  }

  getTrapAt(x: number, y: number, z: number): TrapInstance | undefined {
    return this.traps.find((t) => t.x === x && t.y === y && t.z === z);
  }

  getSquadNameForUnit(unitId: number): string | undefined {
    return this.squads.find((s) => s.memberIds.includes(unitId))?.name;
  }

  isSoldier(unitId: number): boolean {
    return this.squads.some((s) => s.memberIds.includes(unitId));
  }

  isSoldierOnDuty(unitId: number): boolean {
    const sq = this.squads.find((s) => s.memberIds.includes(unitId));
    return sq !== undefined && sq.schedule !== 'off_duty';
  }

  drainRemovedIds(): number[] {
    if (this.pendingRemovedIds.length === 0) return [];
    const out = [...this.pendingRemovedIds];
    this.pendingRemovedIds.length = 0;
    return out;
  }

  handleCommand(
    action: string,
    squadId: number | undefined,
    payload: unknown,
    laborManager: LaborManager,
    alerts: UiAlert[],
    tick: number
  ): void {
    const data = (payload && typeof payload === 'object' ? payload : {}) as Record<string, unknown>;

    switch (action) {
      case 'create_squad': {
        if (this.squads.length >= MAX_SQUADS) return;
        const name =
          typeof data.name === 'string' && data.name.trim()
            ? data.name.trim()
            : `Squad ${this.nextSquadId}`;
        const uniform = (data.uniform as UniformPresetId) ?? 'heavy_infantry';
        const metalPref = (data.metalPref as MetalTierPreference) ?? 'any';
        const squad: SquadRecord = {
          id: this.nextSquadId++,
          name,
          memberIds: [],
          uniform,
          metalPref,
          schedule: 'off_duty',
        };
        this.squads.push(squad);
        break;
      }

      case 'assign_member': {
        const unitId = typeof data.unitId === 'number' ? data.unitId : undefined;
        const sq = this.squads.find((s) => s.id === squadId);
        if (!sq || unitId === undefined) return;
        if (sq.memberIds.length >= MAX_SQUAD_SIZE) return;
        // Remove from any other squad first
        for (const other of this.squads) {
          const idx = other.memberIds.indexOf(unitId);
          if (idx >= 0) other.memberIds.splice(idx, 1);
        }
        sq.memberIds.push(unitId);
        const rec = laborManager.getRecord(unitId);
        if (rec) rec.isSoldier = true;
        break;
      }

      case 'remove_member': {
        const unitId = typeof data.unitId === 'number' ? data.unitId : undefined;
        const sq = this.squads.find((s) => s.id === squadId);
        if (!sq || unitId === undefined) return;
        const idx = sq.memberIds.indexOf(unitId);
        if (idx >= 0) {
          sq.memberIds.splice(idx, 1);
          const rec = laborManager.getRecord(unitId);
          if (rec) rec.isSoldier = false;
        }
        break;
      }

      case 'set_uniform': {
        const sq = this.squads.find((s) => s.id === squadId);
        if (!sq) return;
        if (typeof data.uniform === 'string') {
          sq.uniform = data.uniform as UniformPresetId;
        }
        if (typeof data.metalPref === 'string') {
          sq.metalPref = data.metalPref as MetalTierPreference;
        }
        break;
      }

      case 'set_schedule': {
        const sq = this.squads.find((s) => s.id === squadId);
        if (!sq) return;
        if (typeof data.schedule === 'string') {
          sq.schedule = data.schedule as SquadSchedule;
        }
        break;
      }

      case 'station': {
        const sq = this.squads.find((s) => s.id === squadId) ?? this.squads[0];
        if (!sq) return;
        sq.schedule = 'station';
        if (typeof data.x === 'number' && typeof data.y === 'number' && typeof data.z === 'number') {
          sq.orderTarget = { x: Math.floor(data.x), y: Math.floor(data.y), z: Math.floor(data.z) };
        }
        break;
      }

      case 'patrol': {
        const sq = this.squads.find((s) => s.id === squadId) ?? this.squads[0];
        if (!sq) return;
        sq.schedule = 'patrol';
        if (typeof data.x === 'number' && typeof data.y === 'number' && typeof data.z === 'number') {
          sq.orderTarget = { x: Math.floor(data.x), y: Math.floor(data.y), z: Math.floor(data.z) };
        }
        break;
      }

      case 'attack': {
        const sq = this.squads.find((s) => s.id === squadId) ?? this.squads[0];
        if (!sq) return;
        sq.schedule = 'attack';
        if (typeof data.x === 'number' && typeof data.y === 'number' && typeof data.z === 'number') {
          sq.orderTarget = { x: Math.floor(data.x), y: Math.floor(data.y), z: Math.floor(data.z) };
        }
        break;
      }

      case 'stand_down': {
        const sq = this.squads.find((s) => s.id === squadId) ?? this.squads[0];
        if (!sq) return;
        sq.schedule = 'off_duty';
        sq.orderTarget = undefined;
        break;
      }

      case 'toggle_alert': {
        this.safeZoneAlert =
          typeof data.enabled === 'boolean' ? data.enabled : !this.safeZoneAlert;
        alerts.unshift({
          id: `alert-safezone-${tick}`,
          tick,
          severity: this.safeZoneAlert ? 'warn' : 'info',
          text: this.safeZoneAlert
            ? 'Safe Zone Alert ACTIVE: Civilians recalling'
            : 'Safe Zone Alert cleared',
        });
        break;
      }
    }
  }

  placeTrap(
    grid: WorldGrid,
    itemStore: ItemStore,
    kind: TrapKind,
    x: number,
    y: number,
    z: number,
    markDirty?: MarkDirtyFn,
    alerts?: UiAlert[],
    tick = 0
  ): TrapInstance | null {
    if (!grid.inBounds(x, y, z)) return null;
    if (!isTileWalkable(grid, x, y, z)) return null;
    if (this.getTrapAt(x, y, z)) return null;

    const meta = TRAP_META[kind];
    const items = itemStore
      .getAllItems()
      .filter((it) => !it.forbidden && it.reservedByJobId === undefined);
    const chosen: ItemRecord[] = [];
    const usedIds = new Set<number>();

    for (const req of meta.buildCost) {
      let needed = req.count;
      for (const it of items) {
        if (needed <= 0) break;
        if (usedIds.has(it.id)) continue;
        const matches =
          req.kind === 'log'
            ? it.kind === ItemKind.LOG
            : req.kind === 'boulder'
              ? it.kind === ItemKind.BOULDER
              : it.kind === ItemKind.LOG || it.kind === ItemKind.BOULDER;
        if (matches) {
          usedIds.add(it.id);
          chosen.push(it);
          needed -= 1;
        }
      }
      if (needed > 0) {
        alerts?.unshift({
          id: `trap-fail-${tick}-${x}-${y}`,
          tick,
          severity: 'warn',
          text: `Cannot place ${meta.label}: missing required material`,
          x,
          y,
          z,
        });
        return null;
      }
    }

    for (const it of chosen) {
      if (it.stackCount > 1) it.stackCount -= 1;
      else itemStore.removeItem(it.id);
    }

    const trap: TrapInstance = {
      id: this.nextTrapId++,
      kind,
      x,
      y,
      z,
      armed: true,
    };
    this.traps.push(trap);
    grid.overlay[grid.index(x, y, z)] = meta.overlayId;
    markDirty?.(x, y, z);
    return trap;
  }

  spawnRaidWave(
    tier: 'scout' | 'ambush' | 'siege',
    grid: WorldGrid,
    surfaceZ: number,
    tick: number,
    rng: Mulberry32,
    alerts: UiAlert[],
    onAutoPause?: (modal: AutoPauseModalInfo, reason: string) => void
  ): RaiderEntity[] {
    const spawned: RaiderEntity[] = [];
    const specs: Array<{ id: string; count: number }> = [];

    if (tier === 'scout') {
      specs.push({ id: 'gnarlkin_scout', count: rng.nextInt(1, 3) });
    } else if (tier === 'ambush') {
      specs.push({ id: 'gnarlkin_marauder', count: rng.nextInt(2, 5) });
      specs.push({ id: 'gnarlkin_bolter', count: rng.nextInt(2, 3) });
    } else {
      specs.push({ id: 'gnarlkin_marauder', count: rng.nextInt(5, 10) });
      specs.push({ id: 'gnarlkin_bolter', count: rng.nextInt(3, 8) });
      specs.push({ id: 'brute_hulker', count: rng.nextInt(1, 2) });
    }

    // Pick a map edge entry point
    const edge = rng.nextInt(0, 3);
    let baseX = 2;
    let baseY = 48;
    if (edge === 0) {
      baseX = 2;
      baseY = rng.nextInt(12, MAP_HEIGHT - 13);
    } else if (edge === 1) {
      baseX = MAP_WIDTH - 3;
      baseY = rng.nextInt(12, MAP_HEIGHT - 13);
    } else if (edge === 2) {
      baseX = rng.nextInt(12, MAP_WIDTH - 13);
      baseY = 2;
    } else {
      baseX = rng.nextInt(12, MAP_WIDTH - 13);
      baseY = MAP_HEIGHT - 3;
    }

    for (const spec of specs) {
      const meta = RAIDER_SPECIES.find((r) => r.id === spec.id);
      if (!meta) continue;
      for (let i = 0; i < spec.count; i++) {
        const ox = Math.max(1, Math.min(MAP_WIDTH - 2, baseX + rng.nextInt(-3, 3)));
        const oy = Math.max(1, Math.min(MAP_HEIGHT - 2, baseY + rng.nextInt(-3, 3)));
        const rx = isTileWalkable(grid, ox, oy, surfaceZ) ? ox : baseX;
        const ry = isTileWalkable(grid, ox, oy, surfaceZ) ? oy : baseY;
        const raider: RaiderEntity = {
          id: this.nextRaiderId++,
          speciesId: meta.id,
          label: meta.label,
          sprite: SpriteId.SETTLER_MINER,
          x: rx,
          y: ry,
          z: surfaceZ,
          xFp: rx * 256,
          yFp: ry * 256,
          facing: 0,
          hp: meta.hp,
          maxHp: meta.hp,
          hpPct: 100,
          baseDamage: meta.baseDamage,
          damageType: meta.damageType,
          isRanged: meta.id === 'gnarlkin_bolter',
          canSmashDoors: meta.id === 'brute_hulker',
          attackCooldown: 0,
          siegeGroup: tier === 'siege',
          arrivalTick: tick,
        };
        this.raiders.push(raider);
        spawned.push(raider);
      }
    }

    this.lastRaidTick = tick;

    if (tier === 'siege') {
      const first = spawned[0];
      alerts.unshift({
        id: `siege-${tick}`,
        tick,
        severity: 'critical',
        text: `Ashfang Horde Siege Company arrived (${spawned.length} raiders)!`,
        x: first?.x ?? baseX,
        y: first?.y ?? baseY,
        z: surfaceZ,
      });
      onAutoPause?.(
        {
          hook: 'SIEGE_ARRIVED',
          title: 'Ashfang Horde Siege!',
          detail: `${spawned.length} raiders including Brute Hulkers have arrived at the outskirts.`,
          x: first?.x ?? baseX,
          y: first?.y ?? baseY,
          z: surfaceZ,
        },
        'Siege Arrived'
      );
    } else {
      alerts.unshift({
        id: `raid-${tick}`,
        tick,
        severity: 'warn',
        text:
          tier === 'scout'
            ? `Gnarlkin Scouts spotted (${spawned.length})`
            : `Ashfang Ambush Raid (${spawned.length} raiders)!`,
        x: baseX,
        y: baseY,
        z: surfaceZ,
      });
    }

    return spawned;
  }

  killRaider(
    raider: RaiderEntity,
    itemStore: ItemStore,
    combatManager: CombatManager
  ): void {
    const idx = this.raiders.findIndex((r) => r.id === raider.id);
    if (idx < 0) return;
    this.raiders.splice(idx, 1);
    this.pendingRemovedIds.push(raider.id);
    combatManager.removeUnitState(raider.id);
    itemStore.spawnItem({
      kind: ItemKind.CORPSE,
      materialId: 1,
      label: `${raider.label} Corpse`,
      x: raider.x,
      y: raider.y,
      z: raider.z,
      stackCount: 1,
    });
  }

  computeRaidPressure(
    livingPop: number,
    createdWealthMk: number,
    diplomacyModifier = 0
  ): { effectivePop: number; effectiveWealthMk: number; raidCooldownTicks: number } {
    const mod = Math.max(-0.15, Math.min(0.15, diplomacyModifier));
    const pressureScale = 1 - mod;
    return {
      effectivePop: Math.round(livingPop * pressureScale),
      effectiveWealthMk: Math.round(createdWealthMk * pressureScale),
      raidCooldownTicks: Math.round(1200 * (1 + mod)),
    };
  }

  stepTick(
    grid: WorldGrid,
    surfaceZ: number,
    tick: number,
    rng: Mulberry32,
    settlers: SerializedEntity[],
    createdWealthMk: number,
    itemStore: ItemStore,
    roomManager: RoomManager,
    combatManager: CombatManager,
    wildlifeManager: WildlifeManager,
    laborManager: LaborManager,
    needsMoodManager: NeedsMoodManager,
    regionGraph: RegionGraph,
    alerts: UiAlert[],
    markDirty: MarkDirtyFn,
    onSettlerDeath: (unitId: number, x: number, y: number, z: number) => void,
    onAutoPause: (modal: AutoPauseModalInfo, reason: string) => void,
    diplomacyModifier = 0
  ): void {
    const livingPop = settlers.filter((s) => s.hpPct > 0).length;
    const { effectivePop, effectiveWealthMk, raidCooldownTicks } = this.computeRaidPressure(
      livingPop,
      createdWealthMk,
      diplomacyModifier
    );

    // 1. Escalation check every 600 ticks
    if (
      tick > 0 &&
      tick % 600 === 0 &&
      tick - this.lastRaidTick >= raidCooldownTicks &&
      this.raiders.length === 0
    ) {
      if ((effectivePop >= 30 || effectiveWealthMk >= 30000) && this.siegeTierReached < 3) {
        this.siegeTierReached = 3;
        this.spawnRaidWave('siege', grid, surfaceZ, tick, rng, alerts, onAutoPause);
      } else if ((effectivePop >= 20 || effectiveWealthMk >= 15000) && this.siegeTierReached < 2) {
        this.siegeTierReached = 2;
        this.spawnRaidWave('ambush', grid, surfaceZ, tick, rng, alerts);
      } else if ((effectivePop >= 12 || effectiveWealthMk >= 5000) && this.siegeTierReached < 1) {
        this.siegeTierReached = 1;
        this.spawnRaidWave('scout', grid, surfaceZ, tick, rng, alerts);
      }
    }

    // 2. Step squads (Train / Station / Patrol / Attack)
    const barracksZones = roomManager.getZones().filter((z) => z.kind === 'barracks');
    for (const squad of this.squads) {
      if (squad.schedule === 'off_duty') continue;

      for (const memberId of squad.memberIds) {
        const soldier = settlers.find((s) => s.id === memberId);
        if (
          !soldier ||
          soldier.hpPct <= 0 ||
          combatManager.isUnconscious(soldier.id) ||
          combatManager.isStunned(soldier.id)
        ) {
          continue;
        }

        // Check for nearby hostiles (raiders or aggressive predators)
        const target = this.findNearestHostile(soldier, wildlifeManager, squad.schedule === 'attack' ? 96 : 10);
        if (target && squad.schedule !== 'train') {
          this.engageTarget(
            soldier,
            target,
            squad,
            grid,
            tick,
            rng,
            itemStore,
            combatManager,
            wildlifeManager,
            laborManager,
            needsMoodManager,
            alerts
          );
          continue;
        }

        if (squad.schedule === 'train') {
          const br = barracksZones[0];
          if (br) {
            const bx = Math.floor((br.rect.x0 + br.rect.x1) / 2);
            const by = Math.floor((br.rect.y0 + br.rect.y1) / 2);
            if (soldier.x !== bx || soldier.y !== by || soldier.z !== br.z) {
              soldier.z = br.z;
              this.stepUnitMove(soldier, grid, bx, by);
              soldier.task = `Heading to Barracks (${squad.name})`;
            } else {
              soldier.task = `Sparring in Barracks (${squad.name})`;
              if (!soldier.skills) soldier.skills = {};
              const mental = needsMoodManager.getState(soldier.id);
              const combatSkill =
                squad.uniform === 'marksman' ? SkillId.CROSSBOW_COMBAT : SkillId.AXE_COMBAT;
              // 3x XP sparring in Barracks
              awardSkillXp(
                soldier.skills,
                mental.skillXp,
                combatSkill as SkillIdValue,
                15,
                laborManager,
                soldier.id
              );
              awardSkillXp(
                soldier.skills,
                mental.skillXp,
                SkillId.STALKING as SkillIdValue,
                9,
                laborManager,
                soldier.id
              );
            }
          } else {
            soldier.task = `Drilling (${squad.name})`;
            if (!soldier.skills) soldier.skills = {};
            const mental = needsMoodManager.getState(soldier.id);
            awardSkillXp(
              soldier.skills,
              mental.skillXp,
              SkillId.AXE_COMBAT as SkillIdValue,
              5,
              laborManager,
              soldier.id
            );
          }
        } else if (squad.schedule === 'station' && squad.orderTarget) {
          if (soldier.x !== squad.orderTarget.x || soldier.y !== squad.orderTarget.y) {
            soldier.z = squad.orderTarget.z;
            this.stepUnitMove(soldier, grid, squad.orderTarget.x, squad.orderTarget.y);
            soldier.task = `Moving to Station (${squad.name})`;
          } else {
            soldier.task = `Stationed (${squad.name})`;
          }
        } else if (squad.schedule === 'patrol') {
          const cx = squad.orderTarget?.x ?? 48;
          const cy = squad.orderTarget?.y ?? 48;
          const cz = squad.orderTarget?.z ?? surfaceZ;
          soldier.z = cz;
          if (tick % 12 === 0 || (soldier.x === soldier.targetX && soldier.y === soldier.targetY)) {
            soldier.targetX = Math.max(1, Math.min(MAP_WIDTH - 2, cx + rng.nextInt(-6, 6)));
            soldier.targetY = Math.max(1, Math.min(MAP_HEIGHT - 2, cy + rng.nextInt(-6, 6)));
          }
          this.stepUnitMove(soldier, grid, soldier.targetX, soldier.targetY);
          soldier.task = `Patrolling (${squad.name})`;
        } else if (squad.schedule === 'attack' && squad.orderTarget) {
          soldier.z = squad.orderTarget.z;
          this.stepUnitMove(soldier, grid, squad.orderTarget.x, squad.orderTarget.y);
          soldier.task = `Advancing (${squad.name})`;
        }
      }
    }

    // 3. Safe Zone civilian recall
    if (this.safeZoneAlert) {
      const safeZones = roomManager.getZones().filter((z) => z.kind === 'safe_zone');
      if (safeZones.length > 0) {
        const sz = safeZones[0];
        const sx = Math.floor((sz.rect.x0 + sz.rect.x1) / 2);
        const sy = Math.floor((sz.rect.y0 + sz.rect.y1) / 2);
        for (const s of settlers) {
          if (s.hpPct <= 0 || this.isSoldierOnDuty(s.id) || combatManager.isUnconscious(s.id)) {
            continue;
          }
          if (s.x !== sx || s.y !== sy || s.z !== sz.z) {
            s.z = sz.z;
            this.stepUnitMove(s, grid, sx, sy);
            s.task = 'Recalling to Safe Zone';
          } else {
            s.task = 'Sheltering in Safe Zone';
          }
        }
      }
    }

    // 4. Step Ashfang Raiders & Brute Hulker doorway smash
    for (let i = this.raiders.length - 1; i >= 0; i--) {
      const r = this.raiders[i];
      if (!r) continue;
      if (r.attackCooldown > 0) r.attackCooldown -= 1;

      // Check siege timeout (~35-50 days = 4200 ticks)
      if (r.siegeGroup && tick - r.arrivalTick > 4800) {
        this.raiders.splice(i, 1);
        this.pendingRemovedIds.push(r.id);
        continue;
      }

      // Check trap trigger on raider's tile
      const trapHit = this.checkTrapTrigger(
        r,
        grid,
        tick,
        rng,
        itemStore,
        combatManager,
        alerts,
        markDirty
      );
      if (trapHit) continue;

      // Find nearest living settler
      let target: SerializedEntity | null = null;
      let bestDist = Infinity;
      for (const s of settlers) {
        if (s.hpPct <= 0) continue;
        const d = Math.hypot(s.x - r.x, s.y - r.y) + Math.abs(s.z - r.z) * 10;
        if (d < bestDist) {
          bestDist = d;
          target = s;
        }
      }

      if (!target) continue;

      const attackRange = r.isRanged ? 8 : 1.5;
      if (r.z === target.z && bestDist <= attackRange) {
        if (r.attackCooldown <= 0) {
          r.attackCooldown = r.isRanged ? 7 : 5;
          const res = combatManager.resolveAttack(
            {
              id: r.id,
              name: r.label,
              x: r.x,
              y: r.y,
              z: r.z,
              hpPct: r.hpPct,
              weaponName: r.isRanged ? 'Gnarlkin Crossbow' : 'Ashfang Cleaver',
              baseDamage: r.baseDamage,
              damageType: r.damageType,
            },
            {
              id: target.id,
              name: target.name,
              x: target.x,
              y: target.y,
              z: target.z,
              hpPct: target.hpPct,
              dodgeSkill: target.skills?.[SkillId.STALKING] ?? 0,
              shieldSkill: target.skills?.[SkillId.AXE_COMBAT] ?? 0,
              parrySkill: target.skills?.[SkillId.AXE_COMBAT] ?? 0,
              hasWeapon: this.isSoldier(target.id),
              isSettler: true,
              carriedItemId: target.carriedItemId,
            },
            tick,
            rng,
            itemStore,
            onSettlerDeath
          );
          target.hpPct = Math.max(0, target.hpPct - res.damageDealt);
          if (res.droppedItemId !== undefined) {
            target.carriedItemId = undefined;
          }
        }
      } else {
        // Move toward target; Brute Hulker smashes wooden doors in its path
        const dx = Math.sign(target.x - r.x);
        const dy = Math.sign(target.y - r.y);
        const nx = Math.max(0, Math.min(MAP_WIDTH - 1, r.x + dx));
        const ny = Math.max(0, Math.min(MAP_HEIGHT - 1, r.y + dy));
        const nIdx = grid.index(nx, ny, r.z);
        if (r.canSmashDoors && grid.overlay[nIdx] === SpriteId.DOOR_WOOD) {
          grid.overlay[nIdx] = 0;
          grid.shape[nIdx] = TileShape.FLOOR;
          grid.flags[nIdx] &= ~TileFlag.CONSTRUCTED;
          regionGraph.onTileOpened(grid, nx, ny, r.z);
          markDirty(nx, ny, r.z);
          alerts.unshift({
            id: `smash-${tick}-${nx}-${ny}`,
            tick,
            severity: 'critical',
            text: `${r.label} smashed a wooden doorway at (${nx}, ${ny})!`,
            x: nx,
            y: ny,
            z: r.z,
          });
        }
        this.stepRaiderMove(r, grid, target.x, target.y);
      }
    }

    // Also check trap triggers for aggressive wildlife
    for (let i = wildlifeManager.getAnimals().length - 1; i >= 0; i--) {
      const a = wildlifeManager.getAnimals()[i];
      if (!a || !a.aggressive) continue;
      const trap = this.getTrapAt(a.x, a.y, a.z);
      if (!trap || !trap.armed) continue;
      const meta = TRAP_META[trap.kind];
      if (meta.captures) {
        trap.armed = false;
        trap.capturedSpeciesLabel = a.label;
        wildlifeManager.killAnimal(a, itemStore, combatManager);
      } else {
        if (trap.kind === 'trap_stonefall') trap.armed = false;
        wildlifeManager.applyDamageToAnimal(a, meta.damage, itemStore, combatManager);
      }
    }
  }

  private checkTrapTrigger(
    r: RaiderEntity,
    _grid: WorldGrid,
    tick: number,
    rng: Mulberry32,
    itemStore: ItemStore,
    combatManager: CombatManager,
    alerts: UiAlert[],
    markDirty: MarkDirtyFn
  ): boolean {
    const trap = this.getTrapAt(r.x, r.y, r.z);
    if (!trap || !trap.armed) return false;
    const meta = TRAP_META[trap.kind];

    if (meta.captures) {
      trap.armed = false;
      trap.capturedSpeciesLabel = r.label;
      const idx = this.raiders.findIndex((item) => item.id === r.id);
      if (idx >= 0) {
        this.raiders.splice(idx, 1);
        this.pendingRemovedIds.push(r.id);
      }
      alerts.unshift({
        id: `trap-cap-${tick}-${r.id}`,
        tick,
        severity: 'info',
        text: `${meta.label} captured ${r.label}!`,
        x: trap.x,
        y: trap.y,
        z: trap.z,
      });
      markDirty(trap.x, trap.y, trap.z);
      return true;
    }

    if (trap.kind === 'trap_stonefall') {
      trap.armed = false;
    }
    const res = combatManager.applyDirectDamage(
      {
        id: r.id,
        name: r.label,
        x: r.x,
        y: r.y,
        z: r.z,
        hpPct: r.hpPct,
      },
      meta.label,
      meta.label,
      meta.damage,
      trap.kind === 'trap_stonefall' ? 'crush' : 'pierce',
      tick,
      rng
    );
    r.hp = Math.max(0, r.hp - meta.damage);
    r.hpPct = Math.max(0, Math.round((r.hp / Math.max(1, r.maxHp)) * 100));
    alerts.unshift({
      id: `trap-hit-${tick}-${r.id}`,
      tick,
      severity: 'info',
      text: `${meta.label} struck ${r.label} for ${meta.damage} damage!`,
      x: trap.x,
      y: trap.y,
      z: trap.z,
    });
    if (res.defenderDied || r.hp <= 0) {
      this.killRaider(r, itemStore, combatManager);
      return true;
    }
    return false;
  }

  private findNearestHostile(
    soldier: SerializedEntity,
    wildlifeManager: WildlifeManager,
    maxDist: number
  ): { kind: 'raider' | 'wildlife'; id: number; x: number; y: number; z: number } | null {
    let best: { kind: 'raider' | 'wildlife'; id: number; x: number; y: number; z: number } | null =
      null;
    let bestDist = maxDist;

    for (const r of this.raiders) {
      if (r.z !== soldier.z) continue;
      const d = Math.hypot(r.x - soldier.x, r.y - soldier.y);
      if (d < bestDist) {
        bestDist = d;
        best = { kind: 'raider', id: r.id, x: r.x, y: r.y, z: r.z };
      }
    }

    for (const a of wildlifeManager.getAnimals()) {
      if (!a.aggressive || a.z !== soldier.z) continue;
      const d = Math.hypot(a.x - soldier.x, a.y - soldier.y);
      if (d < bestDist) {
        bestDist = d;
        best = { kind: 'wildlife', id: a.id, x: a.x, y: a.y, z: a.z };
      }
    }
    return best;
  }

  private engageTarget(
    soldier: SerializedEntity,
    target: { kind: 'raider' | 'wildlife'; id: number; x: number; y: number; z: number },
    squad: SquadRecord,
    grid: WorldGrid,
    tick: number,
    rng: Mulberry32,
    itemStore: ItemStore,
    combatManager: CombatManager,
    wildlifeManager: WildlifeManager,
    laborManager: LaborManager,
    needsMoodManager: NeedsMoodManager,
    alerts: UiAlert[]
  ): void {
    const dist = Math.hypot(target.x - soldier.x, target.y - soldier.y);
    const isMarksman = squad.uniform === 'marksman';
    const range = isMarksman ? 10 : 1.5;

    if (dist <= range) {
      const skillId = isMarksman ? SkillId.CROSSBOW_COMBAT : SkillId.AXE_COMBAT;
      const skillRank = soldier.skills?.[skillId] ?? 0;
      const metalMult = METAL_MULT[squad.metalPref];

      if (target.kind === 'raider') {
        const raider = this.raiders.find((r) => r.id === target.id);
        if (!raider) return;
        const res = combatManager.resolveAttack(
          {
            id: soldier.id,
            name: soldier.name,
            x: soldier.x,
            y: soldier.y,
            z: soldier.z,
            hpPct: soldier.hpPct,
            weaponName: isMarksman ? 'Crossbow' : 'Broadaxe',
            baseDamage: isMarksman ? 22 : 24,
            damageType: isMarksman ? 'pierce' : 'slash',
            weaponMetalMult: metalMult,
            combatSkill: skillRank,
            isSettler: true,
          },
          {
            id: raider.id,
            name: raider.label,
            x: raider.x,
            y: raider.y,
            z: raider.z,
            hpPct: raider.hpPct,
            dodgeSkill: 1,
            armorResist: raider.speciesId === 'brute_hulker' ? 4 : 2,
          },
          tick,
          rng,
          itemStore
        );
        soldier.task = `Fighting ${raider.label}`;
        if (!soldier.skills) soldier.skills = {};
        const mental = needsMoodManager.getState(soldier.id);
        awardSkillXp(
          soldier.skills,
          mental.skillXp,
          skillId as SkillIdValue,
          15,
          laborManager,
          soldier.id
        );
        if (res.damageDealt > 0) {
          raider.hp = Math.max(0, raider.hp - res.damageDealt);
          raider.hpPct = Math.max(0, Math.round((raider.hp / Math.max(1, raider.maxHp)) * 100));
          if (raider.hp <= 0) {
            this.killRaider(raider, itemStore, combatManager);
            alerts.unshift({
              id: `slain-${tick}-${raider.id}`,
              tick,
              severity: 'info',
              text: `${soldier.name} defeated ${raider.label}!`,
              x: raider.x,
              y: raider.y,
              z: raider.z,
            });
          }
        }
      } else {
        const animal = wildlifeManager.getAnimalById(target.id);
        if (!animal) return;
        const res = combatManager.resolveAttack(
          {
            id: soldier.id,
            name: soldier.name,
            x: soldier.x,
            y: soldier.y,
            z: soldier.z,
            hpPct: soldier.hpPct,
            weaponName: isMarksman ? 'Crossbow' : 'Broadaxe',
            baseDamage: 22,
            damageType: isMarksman ? 'pierce' : 'slash',
            weaponMetalMult: metalMult,
            combatSkill: skillRank,
            isSettler: true,
          },
          {
            id: animal.id,
            name: animal.label,
            x: animal.x,
            y: animal.y,
            z: animal.z,
            hpPct: animal.hpPct,
            dodgeSkill: 1,
          },
          tick,
          rng,
          itemStore
        );
        soldier.task = `Fighting ${animal.label}`;
        if (res.damageDealt > 0) {
          wildlifeManager.applyDamageToAnimal(animal, res.damageDealt, itemStore, combatManager);
        }
      }
    } else {
      soldier.task = `Charging target (${squad.name})`;
      this.stepUnitMove(soldier, grid, target.x, target.y);
    }
  }

  private stepUnitMove(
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

  private stepRaiderMove(
    r: RaiderEntity,
    grid: WorldGrid,
    tx: number,
    ty: number
  ): void {
    const dx = Math.sign(tx - r.x);
    const dy = Math.sign(ty - r.y);
    if (dx !== 0) r.facing = dx > 0 ? 1 : 3;
    else if (dy !== 0) r.facing = dy > 0 ? 2 : 0;

    if (isTileWalkable(grid, r.x + dx, r.y + dy, r.z)) {
      r.x += dx;
      r.y += dy;
    } else if (dx !== 0 && isTileWalkable(grid, r.x + dx, r.y, r.z)) {
      r.x += dx;
    } else if (dy !== 0 && isTileWalkable(grid, r.x, r.y + dy, r.z)) {
      r.y += dy;
    }
    r.xFp = r.x * 256;
    r.yFp = r.y * 256;
  }

  serialize(): {
    nextSquadId: number;
    nextRaiderId: number;
    nextTrapId: number;
    squads: SquadRecord[];
    safeZoneAlert: boolean;
    raiders: RaiderEntity[];
    traps: TrapInstance[];
    lastRaidTick: number;
    siegeTierReached: 0 | 1 | 2 | 3;
  } {
    return {
      nextSquadId: this.nextSquadId,
      nextRaiderId: this.nextRaiderId,
      nextTrapId: this.nextTrapId,
      squads: this.squads.map((s) => ({
        ...s,
        memberIds: [...s.memberIds],
        orderTarget: s.orderTarget ? { ...s.orderTarget } : undefined,
      })),
      safeZoneAlert: this.safeZoneAlert,
      raiders: this.raiders.map((r) => ({ ...r })),
      traps: this.traps.map((t) => ({ ...t })),
      lastRaidTick: this.lastRaidTick,
      siegeTierReached: this.siegeTierReached,
    };
  }

  restore(data?: {
    nextSquadId?: number;
    nextRaiderId?: number;
    nextTrapId?: number;
    squads?: SquadRecord[];
    safeZoneAlert?: boolean;
    raiders?: RaiderEntity[];
    traps?: TrapInstance[];
    lastRaidTick?: number;
    siegeTierReached?: 0 | 1 | 2 | 3;
  }): void {
    this.clear();
    if (!data) return;
    this.nextSquadId = data.nextSquadId ?? 1;
    this.nextRaiderId = data.nextRaiderId ?? 20000;
    this.nextTrapId = data.nextTrapId ?? 1;
    this.squads = (data.squads ?? []).map((s) => ({
      ...s,
      memberIds: [...s.memberIds],
      orderTarget: s.orderTarget ? { ...s.orderTarget } : undefined,
    }));
    this.safeZoneAlert = Boolean(data.safeZoneAlert);
    this.raiders = (data.raiders ?? []).map((r) => ({ ...r }));
    this.traps = (data.traps ?? []).map((t) => ({ ...t }));
    this.lastRaidTick = data.lastRaidTick ?? -1000;
    this.siegeTierReached = data.siegeTierReached ?? 0;
  }
}
