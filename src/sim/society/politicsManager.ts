import {
  CRIME_LABELS,
  type CrimeKind,
  type FactionIdValue,
  MAP_HEIGHT,
  MAP_WIDTH,
  type MandateKind,
  OFFICE_IDS,
  OFFICE_META,
  type OfficeId,
  type PetitionKind,
  type RoomGradeName,
  SENTENCE_META,
  type SentenceKind,
  ZONE_LABELS,
} from '../../shared/constants';
import type { Mulberry32 } from '../../shared/rng';
import type {
  AutoPauseModalInfo,
  CrimeCaseSummary,
  MandateSummary,
  OfficeHolder,
  PetitionSummary,
  UiAlert,
} from '../../shared/types';
import type { LaborManager } from '../labors/laborManager';
import type { NeedsMoodManager } from '../needs/needsMoodManager';
import type { RoomManager } from '../rooms/roomManager';
import type { SocialManager } from './socialManager';
import type { VisitorManager } from './visitorManager';

export const MAX_DIPLOMACY_MOD = 0.15;

const GRADE_RANK: Record<RoomGradeName, number> = {
  Sparse: 0,
  Plain: 1,
  Modest: 2,
  Tidy: 3,
  Fine: 4,
  Grand: 5,
  Splendid: 6,
  Magnificent: 7,
};

export interface PoliticsSettlerView {
  id: number;
  name: string;
  x: number;
  y: number;
  z: number;
  hpPct: number;
  task: string;
  isResident?: boolean;
}

export interface PoliticsStepContext {
  tick: number;
  settlers: PoliticsSettlerView[];
  createdWealthMk: number;
  socialManager: SocialManager;
  visitorManager: VisitorManager;
  roomManager: RoomManager;
  needsMoodManager: NeedsMoodManager;
  rng: Mulberry32;
  alerts: UiAlert[];
  laborManager?: LaborManager;
  onAutoPause?: (modal: AutoPauseModalInfo, reason: string) => void;
}

interface ActiveEnforcement {
  caseId: number;
  captainId: number;
  accusedId: number;
  sentence: SentenceKind;
  phase: 'arresting' | 'escorting';
  cagePos?: { x: number; y: number; z: number };
  startedTick: number;
}

export interface PoliticsSerializedState {
  offices: OfficeHolder[];
  mandates: MandateSummary[];
  petitions: PetitionSummary[];
  crimes: CrimeCaseSummary[];
  enforcements: ActiveEnforcement[];
  chronicle: string[];
  unrest: number;
  diplomacyModifier: number;
  diplomacyByFaction: Array<[FactionIdValue, number]>;
  nextMandateId: number;
  nextPetitionId: number;
  nextCrimeId: number;
  lastMandateTick: number;
  lastPetitionTick: number;
  lastDemandCheckTick: number;
  mayorElectedOnce: boolean;
}

function clampDiplomacy(val: number): number {
  return Math.max(-MAX_DIPLOMACY_MOD, Math.min(MAX_DIPLOMACY_MOD, Number(val.toFixed(4))));
}

export class PoliticsManager {
  private offices = new Map<OfficeId, OfficeHolder>();
  private mandates: MandateSummary[] = [];
  private petitions: PetitionSummary[] = [];
  private crimes: CrimeCaseSummary[] = [];
  private enforcements: ActiveEnforcement[] = [];
  private chronicle: string[] = [];
  private unrest = 0;
  private diplomacyModifier = 0;
  private diplomacyByFaction = new Map<FactionIdValue, number>();
  private nextMandateId = 1;
  private nextPetitionId = 1;
  private nextCrimeId = 1;
  private lastMandateTick = 0;
  private lastPetitionTick = 0;
  private lastDemandCheckTick = -60;
  private mayorElectedOnce = false;

  constructor() {
    this.initOffices();
  }

  private initOffices(): void {
    this.offices.clear();
    for (const id of OFFICE_IDS) {
      const meta = OFFICE_META[id];
      this.offices.set(id, {
        officeId: id,
        label: meta.label,
        unitId: null,
        unitName: null,
        appointedTick: 0,
        elected: false,
        demandsMet: true,
        unmetDemands: [],
      });
    }
  }

  clear(): void {
    this.initOffices();
    this.mandates = [];
    this.petitions = [];
    this.crimes = [];
    this.enforcements = [];
    this.chronicle = [];
    this.unrest = 0;
    this.diplomacyModifier = 0;
    this.diplomacyByFaction.clear();
    this.nextMandateId = 1;
    this.nextPetitionId = 1;
    this.nextCrimeId = 1;
    this.lastMandateTick = 0;
    this.lastPetitionTick = 0;
    this.lastDemandCheckTick = -60;
    this.mayorElectedOnce = false;
  }

  private pushChronicle(entry: string): void {
    this.chronicle.unshift(entry);
    if (this.chronicle.length > 30) {
      this.chronicle.length = 30;
    }
  }

  getOffices(): OfficeHolder[] {
    return OFFICE_IDS.map((id) => {
      const h = this.offices.get(id)!;
      return { ...h, unmetDemands: [...h.unmetDemands] };
    });
  }

  getOfficeHolder(officeId: OfficeId): OfficeHolder | undefined {
    const h = this.offices.get(officeId);
    return h ? { ...h, unmetDemands: [...h.unmetDemands] } : undefined;
  }

  getOfficeLabelForUnit(unitId: number): string | null {
    for (const h of this.offices.values()) {
      if (h.unitId === unitId) return h.label;
    }
    return null;
  }

  getMandates(): MandateSummary[] {
    return this.mandates.map((m) => ({ ...m }));
  }

  getPetitions(): PetitionSummary[] {
    return this.petitions.map((p) => ({ ...p }));
  }

  getCrimes(): CrimeCaseSummary[] {
    return this.crimes.map((c) => ({ ...c }));
  }

  getChronicle(): string[] {
    return [...this.chronicle];
  }

  getUnrest(): number {
    return this.unrest;
  }

  getDiplomacyModifier(factionId?: FactionIdValue): number {
    if (factionId !== undefined && this.diplomacyByFaction.has(factionId)) {
      return clampDiplomacy(this.diplomacyByFaction.get(factionId)!);
    }
    return clampDiplomacy(this.diplomacyModifier);
  }

  adjustDiplomacy(delta: number, factionId?: FactionIdValue): number {
    if (factionId !== undefined) {
      const cur = this.diplomacyByFaction.get(factionId) ?? this.diplomacyModifier;
      const next = clampDiplomacy(cur + delta);
      this.diplomacyByFaction.set(factionId, next);
      return next;
    }
    this.diplomacyModifier = clampDiplomacy(this.diplomacyModifier + delta);
    for (const [fId, val] of this.diplomacyByFaction.entries()) {
      this.diplomacyByFaction.set(fId, clampDiplomacy(val + delta));
    }
    return this.diplomacyModifier;
  }

  hasGuardroomCell(roomManager: RoomManager): boolean {
    const guardrooms = roomManager.getZones().filter((z) => z.kind === 'guardroom');
    if (guardrooms.length === 0) return false;
    const cages = roomManager
      .getFurniture()
      .filter((f) => f.kind === 'cell_cage' && f.installed);
    if (cages.length === 0) return false;
    for (const gr of guardrooms) {
      const tileSet = new Set(gr.tiles);
      for (const cage of cages) {
        if (cage.z !== gr.z) continue;
        const idx = cage.z * MAP_WIDTH * MAP_HEIGHT + cage.y * MAP_WIDTH + cage.x;
        if (tileSet.has(idx)) return true;
      }
    }
    return false;
  }

  private findGuardroomCagePos(
    roomManager: RoomManager
  ): { x: number; y: number; z: number } | undefined {
    const guardrooms = roomManager.getZones().filter((z) => z.kind === 'guardroom');
    const cages = roomManager
      .getFurniture()
      .filter((f) => f.kind === 'cell_cage' && f.installed);
    for (const gr of guardrooms) {
      const tileSet = new Set(gr.tiles);
      for (const cage of cages) {
        if (cage.z !== gr.z) continue;
        const idx = cage.z * MAP_WIDTH * MAP_HEIGHT + cage.y * MAP_WIDTH + cage.x;
        if (tileSet.has(idx)) {
          return { x: cage.x, y: cage.y, z: cage.z };
        }
      }
    }
    return undefined;
  }

  assignOffice(
    officeId: OfficeId,
    unitId: number | null,
    settlers: PoliticsSettlerView[],
    visitorManager?: VisitorManager,
    tick = 0
  ): boolean {
    const holder = this.offices.get(officeId);
    if (!holder) return false;

    if (unitId === null) {
      holder.unitId = null;
      holder.unitName = null;
      holder.elected = false;
      holder.demandsMet = true;
      holder.unmetDemands = [];
      return true;
    }

    // Allow living settlers OR approved autonomous residents; reject transient visitors
    if (visitorManager?.isVisitor(unitId) && !visitorManager.isResident(unitId)) {
      return false;
    }

    let candidateName: string | undefined;
    const settler = settlers.find((s) => s.id === unitId && s.hpPct > 0);
    if (settler) {
      candidateName = settler.name;
    } else if (visitorManager?.isResident(unitId)) {
      candidateName = visitorManager.getVisitor(unitId)?.name;
    }

    if (!candidateName) return false;

    holder.unitId = unitId;
    holder.unitName = candidateName;
    holder.appointedTick = tick;
    holder.elected = officeId === 'mayor' ? holder.elected : false;
    return true;
  }

  checkNobleDemands(
    roomManager: RoomManager,
    needsMoodManager: NeedsMoodManager,
    tick: number
  ): void {
    const zones = roomManager.getZones();
    for (const officeId of OFFICE_IDS) {
      const holder = this.offices.get(officeId);
      const meta = OFFICE_META[officeId];
      if (!holder || holder.unitId === null) {
        if (holder) {
          holder.demandsMet = true;
          holder.unmetDemands = [];
        }
        continue;
      }

      if (meta.requiredRooms.length === 0) {
        holder.demandsMet = true;
        holder.unmetDemands = [];
        continue;
      }

      const unmet: string[] = [];
      for (const req of meta.requiredRooms) {
        const minRank = GRADE_RANK[req.minGrade];
        const satisfied = zones.some(
          (z) =>
            z.kind === req.zoneKind &&
            z.ownerUnitId === holder.unitId &&
            GRADE_RANK[z.grade] >= minRank
        );
        if (!satisfied) {
          unmet.push(`${ZONE_LABELS[req.zoneKind] ?? req.zoneKind} (${req.minGrade}+)`);
        }
      }

      holder.unmetDemands = unmet;
      holder.demandsMet = unmet.length === 0;

      if (!holder.demandsMet) {
        needsMoodManager.addThought(
          holder.unitId,
          `unmet_office_demand_${officeId}`,
          `Lacks required ${unmet[0]} for ${meta.label}`,
          650,
          { scaleByTraits: true, category: 'ambition' }
        );
      } else {
        // Clear negative demand stress if room is now provided
        const st = needsMoodManager.getState(holder.unitId);
        const idx = st.recentThoughts.findIndex((t) => t.id === `unmet_office_demand_${officeId}`);
        if (idx >= 0) {
          st.recentThoughts.splice(idx, 1);
          needsMoodManager.recomputeStress(st);
        }
      }
    }
    this.lastDemandCheckTick = tick;
  }

  issueMandate(params: {
    kind: MandateKind;
    issuerOffice: OfficeId;
    issuerName: string;
    label: string;
    targetKind: string;
    requiredCount: number;
    deadlineTick: number;
  }): MandateSummary {
    const mandate: MandateSummary = {
      id: this.nextMandateId++,
      kind: params.kind,
      issuerOffice: params.issuerOffice,
      issuerName: params.issuerName,
      label: params.label,
      targetKind: params.targetKind,
      requiredCount: Math.max(1, params.requiredCount),
      progressCount: 0,
      deadlineTick: params.deadlineTick,
      status: 'active',
    };
    this.mandates.unshift(mandate);
    if (this.mandates.length > 20) {
      this.mandates.length = 20;
    }
    this.pushChronicle(`${params.issuerName} issued mandate: ${params.label}`);
    return { ...mandate };
  }

  recordCraftProgress(
    targetKind: string,
    count: number,
    settlers: PoliticsSettlerView[],
    needsMoodManager: NeedsMoodManager,
    tick: number,
    alerts: UiAlert[]
  ): void {
    if (count <= 0) return;
    for (const m of this.mandates) {
      if (m.status !== 'active' || m.kind !== 'craft_item') continue;
      if (m.targetKind !== targetKind) continue;

      m.progressCount = Math.min(m.requiredCount, m.progressCount + count);
      if (m.progressCount >= m.requiredCount) {
        this.fulfillMandate(m, settlers, needsMoodManager, tick, alerts);
      }
    }
  }

  private fulfillMandate(
    m: MandateSummary,
    settlers: PoliticsSettlerView[],
    needsMoodManager: NeedsMoodManager,
    tick: number,
    alerts: UiAlert[]
  ): void {
    m.status = 'fulfilled';
    this.unrest = Math.max(0, this.unrest - 5);
    this.adjustDiplomacy(0.04);
    for (const s of settlers) {
      if (s.hpPct <= 0) continue;
      needsMoodManager.addThought(
        s.id,
        `mandate_fulfilled_${m.id}`,
        `Proud of fulfilling ${m.label}`,
        -250,
        { scaleByTraits: true, category: 'social' }
      );
    }
    this.pushChronicle(`Mandate fulfilled: ${m.label}`);
    alerts.unshift({
      id: `mandate-ok-${tick}-${m.id}`,
      tick,
      severity: 'info',
      text: `Mandate fulfilled: ${m.label}. Morale & faction favor improved.`,
    });
  }

  recordExport(
    targetKind: string,
    tick: number,
    alerts: UiAlert[],
    offender?: { unitId: number; unitName: string },
    onAutoPause?: (modal: AutoPauseModalInfo, reason: string) => void
  ): void {
    for (const m of this.mandates) {
      if (m.status !== 'active' || m.kind !== 'export_ban') continue;
      if (m.targetKind !== targetKind) continue;

      this.breakMandate(m, tick, alerts, offender, onAutoPause);
    }
  }

  private breakMandate(
    m: MandateSummary,
    tick: number,
    alerts: UiAlert[],
    offender?: { unitId: number; unitName: string },
    onAutoPause?: (modal: AutoPauseModalInfo, reason: string) => void
  ): void {
    m.status = 'broken';
    this.unrest = Math.min(100, this.unrest + 8);
    this.adjustDiplomacy(-0.04);
    this.pushChronicle(`Mandate broken: ${m.label}`);
    alerts.unshift({
      id: `mandate-fail-${tick}-${m.id}`,
      tick,
      severity: 'warn',
      text: `Mandate violated: ${m.label}! Unrest rose and neighbors took note.`,
    });

    const broker = this.offices.get('broker');
    const mayor = this.offices.get('mayor');
    const leader = this.offices.get('expedition_leader');
    const accountable =
      offender ??
      (broker?.unitId !== null && broker?.unitId !== undefined
        ? { unitId: broker.unitId, unitName: broker.unitName ?? 'Trade Broker' }
        : mayor?.unitId !== null && mayor?.unitId !== undefined
          ? { unitId: mayor.unitId, unitName: mayor.unitName ?? 'Elected Mayor' }
          : leader?.unitId !== null && leader?.unitId !== undefined
            ? { unitId: leader.unitId, unitName: leader.unitName ?? 'Expedition Leader' }
            : undefined);
    if (accountable) {
      this.reportCrime({
        kind: 'mandate_breach',
        accusedUnitId: accountable.unitId,
        accusedName: accountable.unitName,
        tick,
        alerts,
        onAutoPause,
      });
    } else {
      this.pushChronicle(`Unattributed mandate breach (${m.label}) increased settlement unrest.`);
    }
  }

  addPetition(
    petition: Omit<PetitionSummary, 'id' | 'status'>,
    alerts: UiAlert[],
    onAutoPause?: (modal: AutoPauseModalInfo, reason: string) => void
  ): PetitionSummary {
    const rec: PetitionSummary = {
      ...petition,
      id: this.nextPetitionId++,
      status: 'pending',
    };
    this.petitions.unshift(rec);
    if (this.petitions.length > 24) {
      this.petitions.length = 24;
    }
    this.pushChronicle(`Petition arrived: ${rec.title}`);
    alerts.unshift({
      id: `petition-${rec.arrivalTick}-${rec.id}`,
      tick: rec.arrivalTick,
      severity: 'info',
      text: `New Petition: ${rec.title} (${rec.proposerName})`,
    });
    onAutoPause?.(
      {
        hook: 'PETITION_ARRIVED',
        title: rec.title,
        detail: rec.detail,
      },
      'Petition Arrived'
    );
    return { ...rec };
  }

  resolvePetition(
    petitionId: number,
    decision: 'approve' | 'defer' | 'reject',
    ctx?: {
      visitorManager?: VisitorManager;
      laborManager?: LaborManager;
      alerts?: UiAlert[];
      tick?: number;
    }
  ): boolean {
    const p = this.petitions.find((item) => item.id === petitionId);
    if (!p || (p.status !== 'pending' && p.status !== 'deferred')) return false;

    if (decision === 'defer') {
      p.status = 'deferred';
      return true;
    }

    if (decision === 'approve') {
      p.status = 'approved';
      this.unrest = Math.max(0, this.unrest - 3);
      this.adjustDiplomacy(0.02, p.factionId);
      if (p.kind === 'visitor_residency' && p.proposerUnitId !== undefined) {
        ctx?.visitorManager?.approveResident(p.proposerUnitId, ctx.laborManager);
      }
      this.pushChronicle(`Approved petition: ${p.title}`);
      return true;
    }

    // reject
    p.status = 'rejected';
    this.unrest = Math.min(100, this.unrest + 4);
    this.adjustDiplomacy(-0.02, p.factionId);
    if (p.kind === 'visitor_residency' && p.proposerUnitId !== undefined) {
      ctx?.visitorManager?.rejectVisitorPetition(p.proposerUnitId);
    }
    this.pushChronicle(`Rejected petition: ${p.title}`);
    return true;
  }

  reportCrime(params: {
    kind: CrimeKind;
    accusedUnitId: number;
    accusedName: string;
    victimName?: string;
    tick: number;
    alerts: UiAlert[];
    onAutoPause?: (modal: AutoPauseModalInfo, reason: string) => void;
  }): CrimeCaseSummary {
    const label = CRIME_LABELS[params.kind] ?? params.kind;
    const rec: CrimeCaseSummary = {
      id: this.nextCrimeId++,
      kind: params.kind,
      label,
      accusedUnitId: params.accusedUnitId,
      accusedName: params.accusedName,
      victimName: params.victimName,
      reportedTick: params.tick,
      status: 'pending_sentence',
    };
    this.crimes.unshift(rec);
    if (this.crimes.length > 24) {
      this.crimes.length = 24;
    }
    this.unrest = Math.min(100, this.unrest + 5);
    this.pushChronicle(`Crime reported: ${label} by ${params.accusedName}`);
    params.alerts.unshift({
      id: `crime-${params.tick}-${rec.id}`,
      tick: params.tick,
      severity: 'warn',
      text: `Justice needed: ${params.accusedName} accused of ${label}.`,
    });
    params.onAutoPause?.(
      {
        hook: 'CRIME_REPORTED',
        title: `${label} Reported`,
        detail: `${params.accusedName} is awaiting your sentence.`,
      },
      'Crime Reported'
    );
    return { ...rec };
  }

  issueSentence(
    caseId: number,
    sentence: SentenceKind,
    ctx: {
      tick: number;
      settlers: PoliticsSettlerView[];
      roomManager: RoomManager;
      needsMoodManager: NeedsMoodManager;
      alerts: UiAlert[];
    }
  ): boolean {
    const c = this.crimes.find((item) => item.id === caseId);
    if (!c || c.status !== 'pending_sentence') return false;

    const accused = ctx.settlers.find((s) => s.id === c.accusedUnitId && s.hpPct > 0);
    if (!accused) {
      c.status = 'cancelled';
      this.pushChronicle(`Case #${c.id} cancelled: ${c.accusedName} is no longer living.`);
      return true;
    }

    let effectiveSentence: SentenceKind = sentence;
    const cagePos = this.findGuardroomCagePos(ctx.roomManager);
    if (sentence === 'stockade' && !cagePos) {
      // Graceful fallback without soft-locking when no guardroom cell_cage exists
      effectiveSentence = 'fine';
      ctx.alerts.unshift({
        id: `justice-fallback-${ctx.tick}-${c.id}`,
        tick: ctx.tick,
        severity: 'warn',
        text: `No Guardroom with installed Stockade Cage found; ${c.accusedName}'s sentence converted to a Fine.`,
      });
      this.pushChronicle(
        `Case #${c.id} (${c.accusedName}): Stockade fell back to Fine (no Guardroom cell).`
      );
    }

    c.sentence = effectiveSentence;

    const captainHolder = this.offices.get('captain_of_guard');
    const captain =
      captainHolder?.unitId !== null && captainHolder?.unitId !== undefined
        ? ctx.settlers.find((s) => s.id === captainHolder.unitId && s.hpPct > 0)
        : undefined;

    if (captain) {
      c.status = 'enforcing';
      c.enforcerUnitId = captain.id;
      this.enforcements.push({
        caseId: c.id,
        captainId: captain.id,
        accusedId: accused.id,
        sentence: effectiveSentence,
        phase: 'arresting',
        cagePos: effectiveSentence === 'stockade' ? cagePos : undefined,
        startedTick: ctx.tick,
      });
      this.pushChronicle(
        `${captain.name} dispatched to enforce ${SENTENCE_META[effectiveSentence].label} on ${c.accusedName}.`
      );
      return true;
    }

    // No Captain assigned: apply sentence immediately so justice never soft-locks
    this.applySentenceOutcome(c, effectiveSentence, accused, ctx.needsMoodManager, ctx.tick, ctx.alerts);
    return true;
  }

  private applySentenceOutcome(
    c: CrimeCaseSummary,
    sentence: SentenceKind,
    accused: PoliticsSettlerView,
    needsMoodManager: NeedsMoodManager,
    tick: number,
    alerts: UiAlert[]
  ): void {
    const meta = SENTENCE_META[sentence];
    this.unrest = Math.max(0, Math.min(100, this.unrest + meta.unrestDelta));
    needsMoodManager.addThought(
      accused.id,
      `sentence_${c.id}`,
      `Sentenced to ${meta.label} (${c.label})`,
      meta.convictStressDelta * 100,
      { scaleByTraits: true, category: 'stress' }
    );
    c.status = 'resolved';
    this.pushChronicle(`Case #${c.id} resolved: ${accused.name} received ${meta.label}.`);
    alerts.unshift({
      id: `justice-ok-${tick}-${c.id}`,
      tick,
      severity: 'info',
      text: `${accused.name} served ${meta.label} for ${c.label}.`,
    });
  }

  private stepEnforcements(ctx: PoliticsStepContext): void {
    const { settlers, needsMoodManager, tick, alerts } = ctx;
    for (let i = this.enforcements.length - 1; i >= 0; i--) {
      const enf = this.enforcements[i];
      const c = this.crimes.find((item) => item.id === enf.caseId);
      if (!c || c.status !== 'enforcing') {
        this.enforcements.splice(i, 1);
        continue;
      }

      const captain = settlers.find((s) => s.id === enf.captainId && s.hpPct > 0);
      const accused = settlers.find((s) => s.id === enf.accusedId && s.hpPct > 0);

      if (!captain || !accused) {
        c.status = 'cancelled';
        this.enforcements.splice(i, 1);
        const reason = !accused ? `${c.accusedName} perished` : 'Captain of the Guard perished';
        this.pushChronicle(`Case #${c.id} cancelled mid-arrest (${reason}).`);
        alerts.unshift({
          id: `justice-cancel-${tick}-${c.id}`,
          tick,
          severity: 'warn',
          text: `Justice case for ${c.accusedName} cancelled (${reason}).`,
        });
        if (
          captain &&
          (captain.task.startsWith('Arresting ') || captain.task.startsWith('Escorting '))
        ) {
          captain.task = 'Idle';
        }
        if (accused && accused.task === 'Escorted to Stockade') {
          accused.task = 'Idle';
        }
        continue;
      }

      if (enf.phase === 'arresting') {
        captain.task = `Arresting ${accused.name}`;
        captain.z = accused.z;
        const dist = Math.max(Math.abs(captain.x - accused.x), Math.abs(captain.y - accused.y));
        if (dist > 1) {
          captain.x += Math.sign(accused.x - captain.x);
          captain.y += Math.sign(accused.y - captain.y);
          continue;
        }
        if (enf.sentence === 'stockade' && enf.cagePos) {
          enf.phase = 'escorting';
          continue;
        }
        this.applySentenceOutcome(c, enf.sentence, accused, needsMoodManager, tick, alerts);
        captain.task = 'Idle';
        this.enforcements.splice(i, 1);
      } else if (enf.phase === 'escorting' && enf.cagePos) {
        const cage = enf.cagePos;
        captain.task = `Escorting ${accused.name} to Stockade`;
        accused.task = 'Escorted to Stockade';
        captain.z = cage.z;
        accused.z = cage.z;
        const dist = Math.max(Math.abs(captain.x - cage.x), Math.abs(captain.y - cage.y));
        if (dist > 1) {
          const dx = Math.sign(cage.x - captain.x);
          const dy = Math.sign(cage.y - captain.y);
          captain.x += dx;
          captain.y += dy;
          accused.x = captain.x;
          accused.y = captain.y;
          continue;
        }
        accused.x = cage.x;
        accused.y = cage.y;
        this.applySentenceOutcome(c, enf.sentence, accused, needsMoodManager, tick, alerts);
        captain.task = 'Idle';
        accused.task = 'Idle';
        this.enforcements.splice(i, 1);
      }
    }
  }

  private pickMayorCandidate(
    settlers: PoliticsSettlerView[],
    visitorManager: VisitorManager,
    socialManager: SocialManager
  ): { id: number; name: string } | undefined {
    const candidates: Array<{ id: number; name: string }> = [];
    for (const s of settlers) {
      if (s.hpPct > 0) candidates.push({ id: s.id, name: s.name });
    }
    for (const res of visitorManager.getResidents()) {
      if (!candidates.some((c) => c.id === res.unitId)) {
        candidates.push({ id: res.unitId, name: res.name });
      }
    }
    if (candidates.length === 0) return undefined;

    let best = candidates[0];
    let bestScore = -Infinity;
    for (const c of candidates) {
      const rels = socialManager.getRelationships(c.id);
      let score = 0;
      for (const r of rels) {
        score += r.affinity;
        if (r.kind === 'friend') score += 10;
        else if (r.kind === 'close_friend' || r.kind === 'spouse') score += 25;
      }
      if (score > bestScore || (score === bestScore && c.id < best.id)) {
        bestScore = score;
        best = c;
      }
    }
    return best;
  }

  stepPolitics(ctx: PoliticsStepContext): void {
    const {
      tick,
      settlers,
      createdWealthMk,
      socialManager,
      visitorManager,
      roomManager,
      needsMoodManager,
      rng,
      alerts,
      onAutoPause,
    } = ctx;

    const living = settlers.filter((s) => s.hpPct > 0);
    const livingIds = new Set(living.map((s) => s.id));
    for (const res of visitorManager.getResidents()) {
      livingIds.add(res.unitId);
    }

    // 1. Vacate any office whose holder died or departed
    for (const holder of this.offices.values()) {
      if (holder.unitId !== null && !livingIds.has(holder.unitId)) {
        const lostName = holder.unitName ?? `Unit ${holder.unitId}`;
        holder.unitId = null;
        holder.unitName = null;
        holder.elected = false;
        holder.demandsMet = true;
        holder.unmetDemands = [];
        this.pushChronicle(`${holder.label} (${lostName}) seat is now vacant.`);
      }
    }

    // 2. Appoint initial Expedition Leader if no leader & no Mayor yet
    const leader = this.offices.get('expedition_leader')!;
    const mayor = this.offices.get('mayor')!;
    if (leader.unitId === null && mayor.unitId === null && living.length > 0) {
      leader.unitId = living[0].id;
      leader.unitName = living[0].name;
      leader.appointedTick = tick;
      this.pushChronicle(`${living[0].name} leads the expedition.`);
    }

    // 3. Mayor election when Pop >= 20
    const totalPop = living.length + visitorManager.getResidents().filter((r) => !living.some((s) => s.id === r.unitId)).length;
    if (totalPop >= OFFICE_META.mayor.minPopulation && mayor.unitId === null) {
      const winner = this.pickMayorCandidate(living, visitorManager, socialManager);
      if (winner) {
        mayor.unitId = winner.id;
        mayor.unitName = winner.name;
        mayor.appointedTick = tick;
        mayor.elected = true;
        needsMoodManager.addThought(
          winner.id,
          'elected_mayor',
          'Elected Mayor of the fortress',
          -400,
          { scaleByTraits: true, category: 'ambition' }
        );
        this.pushChronicle(`${winner.name} was elected Mayor!`);
        alerts.unshift({
          id: `mayor-${tick}`,
          tick,
          severity: 'info',
          text: `${winner.name} has been elected Mayor!`,
        });
        if (!this.mayorElectedOnce) {
          this.mayorElectedOnce = true;
          onAutoPause?.(
            {
              hook: 'MAYOR_ELECTED',
              title: 'Mayor Elected!',
              detail: `${winner.name} won the settlement election and now expects civic quarters.`,
            },
            'Mayor Elected'
          );
        }
      }
    }

    // 4. Elevate Noble Envoy at Pop >= 25 and Wealth >= 5000 Mk
    const envoy = this.offices.get('noble_envoy')!;
    if (
      envoy.unitId === null &&
      totalPop >= OFFICE_META.noble_envoy.minPopulation &&
      createdWealthMk >= OFFICE_META.noble_envoy.minWealthMk &&
      living.length > 0
    ) {
      const candidate = living.find((s) => s.id !== mayor.unitId) ?? living[0];
      envoy.unitId = candidate.id;
      envoy.unitName = candidate.name;
      envoy.appointedTick = tick;
      this.pushChronicle(`${candidate.name} was elevated as Noble Envoy.`);
      alerts.unshift({
        id: `envoy-${tick}`,
        tick,
        severity: 'info',
        text: `${candidate.name} elevated to Noble Envoy! Expects Fine quarters.`,
      });
    }

    // 5. Periodic Noble/Office Room Demand checks (every 60 ticks)
    if (tick - this.lastDemandCheckTick >= 60) {
      this.checkNobleDemands(roomManager, needsMoodManager, tick);
    }

    // 6. Step active mandates for deadline expiration
    for (const m of this.mandates) {
      if (m.status !== 'active') continue;
      if (tick >= m.deadlineTick) {
        if (m.kind === 'export_ban') {
          this.fulfillMandate(m, living, needsMoodManager, tick, alerts);
        } else {
          this.breakMandate(m, tick, alerts, undefined, onAutoPause);
        }
      }
    }

    // 7. Periodic Mandate issuance when Mayor or Noble Envoy is seated
    const activeMandates = this.mandates.filter((m) => m.status === 'active').length;
    const issuer = envoy.unitId !== null ? envoy : mayor.unitId !== null ? mayor : null;
    if (issuer && activeMandates === 0 && tick > 0 && tick - this.lastMandateTick >= 600) {
      this.lastMandateTick = tick;
      const isCraft = rng.next() < 0.65;
      if (isCraft) {
        this.issueMandate({
          kind: 'craft_item',
          issuerOffice: issuer.officeId,
          issuerName: issuer.unitName ?? issuer.label,
          label: 'Craft 2 Round Shields',
          targetKind: 'woodwright_shield',
          requiredCount: 2,
          deadlineTick: tick + 720,
        });
      } else {
        this.issueMandate({
          kind: 'export_ban',
          issuerOffice: issuer.officeId,
          issuerName: issuer.unitName ?? issuer.label,
          label: 'Ban Weapon Exports',
          targetKind: 'weapon',
          requiredCount: 1,
          deadlineTick: tick + 600,
        });
      }
    }

    // 8. Periodic Guild/Settler Petition (every 720 ticks at Pop >= 10)
    const pendingPetitions = this.petitions.filter((p) => p.status === 'pending').length;
    if (totalPop >= 10 && pendingPetitions < 2 && tick > 0 && tick - this.lastPetitionTick >= 720) {
      const zones = roomManager.getZones();
      const missingKind: PetitionKind | null = !zones.some((z) => z.kind === 'temple')
        ? 'build_temple'
        : !zones.some((z) => z.kind === 'guildhall')
          ? 'raise_guildhall'
          : !zones.some((z) => z.kind === 'tavern')
            ? 'open_tavern'
            : null;
      if (missingKind) {
        this.lastPetitionTick = tick;
        const proposer = living[rng.nextInt(0, living.length - 1)] ?? { id: 1, name: 'Citizens' };
        const titles: Record<Exclude<PetitionKind, 'visitor_residency'>, string> = {
          build_temple: 'Petition to Establish a Temple',
          raise_guildhall: 'Petition to Charter a Guildhall',
          open_tavern: 'Petition to Open a Tavern',
        };
        this.addPetition(
          {
            kind: missingKind,
            proposerName: proposer.name,
            proposerUnitId: proposer.id,
            title: titles[missingKind],
            detail: `${proposer.name} asks the council to designate a ${missingKind.replace('_', ' ')}.`,
            arrivalTick: tick,
          },
          alerts,
          onAutoPause
        );
      }
    }

    // 9. Step Justice enforcements
    this.stepEnforcements(ctx);
  }

  serialize(): PoliticsSerializedState {
    return {
      offices: this.getOffices(),
      mandates: this.getMandates(),
      petitions: this.getPetitions(),
      crimes: this.getCrimes(),
      enforcements: this.enforcements.map((e) => ({
        ...e,
        cagePos: e.cagePos ? { ...e.cagePos } : undefined,
      })),
      chronicle: [...this.chronicle],
      unrest: this.unrest,
      diplomacyModifier: this.diplomacyModifier,
      diplomacyByFaction: Array.from(this.diplomacyByFaction.entries()),
      nextMandateId: this.nextMandateId,
      nextPetitionId: this.nextPetitionId,
      nextCrimeId: this.nextCrimeId,
      lastMandateTick: this.lastMandateTick,
      lastPetitionTick: this.lastPetitionTick,
      lastDemandCheckTick: this.lastDemandCheckTick,
      mayorElectedOnce: this.mayorElectedOnce,
    };
  }

  restore(data?: Partial<PoliticsSerializedState>): void {
    this.clear();
    if (!data) return;
    if (Array.isArray(data.offices)) {
      for (const h of data.offices) {
        if (this.offices.has(h.officeId)) {
          this.offices.set(h.officeId, { ...h, unmetDemands: [...(h.unmetDemands ?? [])] });
        }
      }
    }
    if (Array.isArray(data.mandates)) {
      this.mandates = data.mandates.map((m) => ({ ...m }));
    }
    if (Array.isArray(data.petitions)) {
      this.petitions = data.petitions.map((p) => ({ ...p }));
    }
    if (Array.isArray(data.crimes)) {
      this.crimes = data.crimes.map((c) => ({ ...c }));
    }
    if (Array.isArray(data.enforcements)) {
      this.enforcements = data.enforcements.map((e) => ({
        ...e,
        cagePos: e.cagePos ? { ...e.cagePos } : undefined,
      }));
    }
    if (Array.isArray(data.chronicle)) {
      this.chronicle = [...data.chronicle];
    }
    if (typeof data.unrest === 'number') this.unrest = data.unrest;
    if (typeof data.diplomacyModifier === 'number') {
      this.diplomacyModifier = clampDiplomacy(data.diplomacyModifier);
    }
    if (Array.isArray(data.diplomacyByFaction)) {
      for (const [fId, val] of data.diplomacyByFaction) {
        this.diplomacyByFaction.set(fId, clampDiplomacy(val));
      }
    }
    if (typeof data.nextMandateId === 'number') this.nextMandateId = data.nextMandateId;
    if (typeof data.nextPetitionId === 'number') this.nextPetitionId = data.nextPetitionId;
    if (typeof data.nextCrimeId === 'number') this.nextCrimeId = data.nextCrimeId;
    if (typeof data.lastMandateTick === 'number') this.lastMandateTick = data.lastMandateTick;
    if (typeof data.lastPetitionTick === 'number') this.lastPetitionTick = data.lastPetitionTick;
    if (typeof data.lastDemandCheckTick === 'number') {
      this.lastDemandCheckTick = data.lastDemandCheckTick;
    }
    if (typeof data.mayorElectedOnce === 'boolean') this.mayorElectedOnce = data.mayorElectedOnce;
  }
}
