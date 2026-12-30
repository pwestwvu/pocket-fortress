import { describe, expect, it } from 'vitest';
import {
  CRIME_KINDS,
  CRIME_LABELS,
  FURNITURE_KINDS,
  FURNITURE_META,
  MANDATE_KINDS,
  MANDATE_LABELS,
  OFFICE_IDS,
  OFFICE_META,
  PERSONALITY_TRAITS,
  PERSONALITY_TRAIT_IDS,
  PETITION_KINDS,
  PETITION_LABELS,
  SENTENCE_KINDS,
  SENTENCE_META,
  ZONE_KINDS,
  ZONE_LABELS,
} from '../../src/shared/constants';
import type {
  AutoPauseHookId,
} from '../../src/shared/constants';
import type { SimCommand } from '../../src/shared/protocol';
import type {
  CrimeCaseSummary,
  InspectedEntityInfo,
  MandateSummary,
  OfficeHolder,
  PetitionSummary,
  RelationshipSummary,
  RoomZoneSummary,
  SocietySnapshot,
  UiSnapshot,
  VisitorSummary,
} from '../../src/shared/types';

describe('v2.0 Task 1: Shared Society Contracts, Zones, Furniture & Commands', () => {
  it('defines community, office, and guardroom ZoneKinds and labels', () => {
    for (const kind of ['tavern', 'temple', 'guildhall', 'office', 'guardroom'] as const) {
      expect(ZONE_KINDS).toContain(kind);
      expect(ZONE_LABELS[kind]).toBeTruthy();
    }
    // Preserve farm_plot overlay index compatibility with v1.5
    expect(ZONE_KINDS.indexOf('farm_plot')).toBe(9);
  });

  it('defines altar, memorial_slab, and cell_cage FurnitureKinds and metadata', () => {
    for (const kind of ['altar', 'memorial_slab', 'cell_cage'] as const) {
      expect(FURNITURE_KINDS).toContain(kind);
      const meta = FURNITURE_META[kind];
      expect(meta).toBeDefined();
      expect(meta.id).toBe(kind);
      expect(meta.label.length).toBeGreaterThan(0);
      expect(meta.baseValue).toBeGreaterThan(0);
    }
    const indices = FURNITURE_KINDS.map((k) => FURNITURE_META[k].index);
    expect(new Set(indices).size).toBe(FURNITURE_KINDS.length);
  });

  it('defines clean-room original PERSONALITY_TRAITS and OFFICE_META', () => {
    expect(PERSONALITY_TRAIT_IDS.length).toBeGreaterThanOrEqual(10);
    for (const id of PERSONALITY_TRAIT_IDS) {
      const trait = PERSONALITY_TRAITS[id];
      expect(trait).toBeDefined();
      expect(trait.id).toBe(id);
      expect(trait.label.length).toBeGreaterThan(0);
      expect(trait.description.length).toBeGreaterThan(0);
      expect(trait.stressMult).toBeGreaterThan(0);
    }

    for (const officeId of [
      'expedition_leader',
      'mayor',
      'broker',
      'bookkeeper',
      'captain_of_guard',
      'noble_envoy',
    ] as const) {
      expect(OFFICE_IDS).toContain(officeId);
      const meta = OFFICE_META[officeId];
      expect(meta).toBeDefined();
      expect(meta.id).toBe(officeId);
      expect(meta.label.length).toBeGreaterThan(0);
    }
    expect(OFFICE_META.mayor.minPopulation).toBe(20);
    expect(OFFICE_META.mayor.elected).toBe(true);
  });

  it('defines crime, sentence, petition, and mandate clean-room contracts', () => {
    expect(CRIME_KINDS.length).toBeGreaterThanOrEqual(3);
    for (const c of CRIME_KINDS) {
      expect(CRIME_LABELS[c]).toBeTruthy();
    }

    expect(SENTENCE_KINDS).toEqual(['reprimand', 'fine', 'stockade']);
    for (const s of SENTENCE_KINDS) {
      expect(SENTENCE_META[s].label).toBeTruthy();
    }
    expect(SENTENCE_META.stockade.requiresGuardroom).toBe(true);

    expect(PETITION_KINDS.length).toBeGreaterThanOrEqual(4);
    for (const p of PETITION_KINDS) {
      expect(PETITION_LABELS[p]).toBeTruthy();
    }

    expect(MANDATE_KINDS.length).toBeGreaterThanOrEqual(2);
    for (const m of MANDATE_KINDS) {
      expect(MANDATE_LABELS[m]).toBeTruthy();
    }
  });

  it('exposes SocietySnapshot, UiSnapshot.society, and v2.0 SimCommand contracts', () => {
    const rel: RelationshipSummary = {
      targetUnitId: 2,
      targetName: 'Bryn',
      kind: 'friend',
      affinity: 65,
    };
    const visitor: VisitorSummary = {
      unitId: 99,
      name: 'Kaelen',
      factionId: 0,
      factionName: 'Craghold League',
      role: 'bard',
      status: 'visiting',
      arrivalTick: 120,
    };
    const office: OfficeHolder = {
      officeId: 'expedition_leader',
      label: 'Expedition Leader',
      unitId: 1,
      unitName: 'Alden',
      appointedTick: 0,
      elected: false,
      demandsMet: true,
      unmetDemands: [],
    };
    const mandate: MandateSummary = {
      id: 1,
      kind: 'craft_item',
      issuerOffice: 'mayor',
      issuerName: 'Alden',
      label: 'Craft 2 Round Shields',
      targetKind: 'woodwright_shield',
      requiredCount: 2,
      progressCount: 0,
      deadlineTick: 10080,
      status: 'active',
    };
    const petition: PetitionSummary = {
      id: 1,
      kind: 'visitor_residency',
      proposerName: 'Kaelen',
      proposerUnitId: 99,
      title: 'Request to Settle',
      detail: 'Kaelen wishes to stay as an autonomous resident.',
      arrivalTick: 240,
      status: 'pending',
    };
    const crime: CrimeCaseSummary = {
      id: 1,
      kind: 'tavern_brawl',
      label: 'Tavern Brawl',
      accusedUnitId: 3,
      accusedName: 'Doran',
      reportedTick: 300,
      status: 'pending_sentence',
    };

    const society: SocietySnapshot = {
      offices: [office],
      mandates: [mandate],
      petitions: [petition],
      crimes: [crime],
      visitors: [visitor],
      shades: [],
      notableBonds: [],
      chronicle: ['Expedition founded.'],
      unrest: 0,
      diplomacyModifier: 0,
      mayorElectionEligible: false,
      hasGuardroomCell: false,
    };

    const cmds: SimCommand[] = [
      { type: 'RESOLVE_PETITION', petitionId: 1, decision: 'approve' },
      { type: 'ISSUE_SENTENCE', caseId: 1, sentence: 'reprimand' },
      { type: 'ASSIGN_OFFICE', officeId: 'broker', unitId: 2 },
      { type: 'SET_ZONE_VISITOR_OPEN', zoneId: 1, open: true },
      { type: 'ENGRAVE_MEMORIAL', deceasedUnitId: 5 },
    ];

    const hooks: AutoPauseHookId[] = [
      'MAYOR_ELECTED',
      'PETITION_ARRIVED',
      'CRIME_REPORTED',
      'SHADE_HAUNTING',
    ];

    const zoneSummary: Partial<RoomZoneSummary> = {
      kind: 'tavern',
      openToVisitors: true,
      missingFurniture: ['Dining Table'],
    };

    const inspected: Partial<InspectedEntityInfo> = {
      traits: ['stoic', 'pious', 'steadfast'],
      relationships: [rel],
      officeLabel: 'Expedition Leader',
      residencyStatus: 'settler',
    };

    expect(rel.affinity).toBe(65);
    expect(society.offices).toHaveLength(1);
    expect(cmds).toHaveLength(5);
    expect(hooks).toHaveLength(4);
    expect(zoneSummary.openToVisitors).toBe(true);
    expect(inspected.traits).toHaveLength(3);

    const partialSnap: Partial<UiSnapshot> = { society };
    expect(partialSnap.society?.unrest).toBe(0);
  });
});

import {
  TICKS_PER_DAY,
  WORKSHOP_RECIPES,
} from '../../src/shared/constants';
import { Mulberry32 } from '../../src/shared/rng';
import type { UiAlert } from '../../src/shared/types';
import { NeedsMoodManager } from '../../src/sim/needs/needsMoodManager';
import { SocialManager } from '../../src/sim/society/socialManager';

describe('v2.0 Task 2: Personalities, Social Graph, Grief/Brawls & Restless Shades', () => {
  it('deterministically assigns 3 distinct traits stacked with Temperament without altering base stress', () => {
    const sm1 = new SocialManager();
    const sm2 = new SocialManager();

    const traitsA = sm1.assignTraits(1, 4242);
    const traitsB = sm2.assignTraits(1, 4242);
    expect(traitsA).toEqual(traitsB);
    expect(traitsA).toHaveLength(3);
    expect(new Set(traitsA).size).toBe(3);
    for (const t of traitsA) {
      expect(PERSONALITY_TRAITS[t]).toBeDefined();
    }

    // Different units get varied traits
    const traitsUnit2 = sm1.assignTraits(2, 4242);
    expect(traitsUnit2).toHaveLength(3);
    expect(new Set(traitsUnit2).size).toBe(3);

    // NeedsMoodManager preserves base Temperament stress scaling (1.0x for unit 1, 1.4x for unit 2, 0.7x for unit 3)
    const needs = new NeedsMoodManager();
    needs.setTraits(1, traitsA);
    needs.addThought(1, 't_base', 'Base mishap', 10000);
    expect(needs.getState(1).stress).toBe(10000);

    // Trait-weighted thoughts stack trait stressMult on top of Temperament
    const needsWeighted = new NeedsMoodManager();
    needsWeighted.setTraits(1, ['hot_tempered', 'brooding', 'ambitious']);
    needsWeighted.addThought(1, 't_social', 'Tense argument', 1000, { scaleByTraits: true });
    // hot_tempered (1.18) * brooding (1.2) * ambitious (1.08) > 1.0, balanced temperament (1.0)
    expect(needsWeighted.getState(1).stress).toBeGreaterThan(1000);
  });

  it('builds friendships, marriages, and rivalries; death triggers grief; stressed rivals trigger tavern brawls', () => {
    const sm = new SocialManager();
    const needs = new NeedsMoodManager();
    const rng = new Mulberry32(9001);
    const alerts: UiAlert[] = [];

    sm.setTraitsForTest(1, ['gregarious', 'jovial', 'steadfast']);
    sm.setTraitsForTest(2, ['gregarious', 'jovial', 'pious']);
    sm.setTraitsForTest(3, ['hot_tempered', 'brooding', 'ambitious']);
    sm.setTraitsForTest(4, ['hot_tempered', 'brooding', 'vigilant']);

    // Build friendship -> marriage between 1 & 2 via socializing ticks in a tavern
    const couple = [
      { id: 1, name: 'Alden', x: 10, y: 10, z: 40, hpPct: 100, rest: 0, task: 'Idle', inSocialZone: true },
      { id: 2, name: 'Bryn', x: 11, y: 10, z: 40, hpPct: 100, rest: 0, task: 'Idle', inSocialZone: true },
    ];
    for (let tick = 1; tick <= 600; tick++) {
      sm.stepSocialTick(couple, needs, tick, rng, alerts);
    }
    const bond12 = sm.getRelationship(1, 2);
    expect(bond12).toBeDefined();
    expect(['friend', 'close_friend', 'spouse']).toContain(bond12?.kind);

    // Explicitly push to spouse if not already, then test death grief
    sm.adjustAffinity(1, 'Alden', 2, 'Bryn', 100, 601);
    expect(sm.getRelationship(1, 2)?.kind).toBe('spouse');

    sm.recordDeath(2, 'Bryn', 11, 10, 40, 602, needs, alerts);
    const survivorState = needs.getState(1);
    expect(survivorState.recentThoughts.some((t) => t.id.startsWith('grief_'))).toBe(true);
    expect(survivorState.stress).toBeGreaterThan(2000);

    // Stressed rivals in tavern risk a tavern brawl
    sm.adjustAffinity(3, 'Doran', 4, 'Kael', -70, 610);
    expect(sm.getRelationship(3, 4)?.kind).toBe('grudge');
    needs.addThought(3, 't_stress', 'Overworked', 20000);
    needs.addThought(4, 't_stress', 'Overworked', 20000);

    const brawls: Array<{ accusedUnitId: number; victimUnitId: number }> = [];
    const rivals = [
      { id: 3, name: 'Doran', x: 20, y: 20, z: 40, hpPct: 100, rest: 0, task: 'Idle', inSocialZone: true, zoneKind: 'tavern' as const },
      { id: 4, name: 'Kael', x: 21, y: 20, z: 40, hpPct: 100, rest: 0, task: 'Idle', inSocialZone: true, zoneKind: 'tavern' as const },
    ];
    for (let tick = 611; tick <= 900; tick++) {
      sm.stepSocialTick(rivals, needs, tick, rng, alerts, {
        onBrawl: (ev) => brawls.push({ accusedUnitId: ev.accusedUnitId, victimUnitId: ev.victimUnitId }),
      });
    }
    expect(brawls.length).toBeGreaterThan(0);
  });

  it('spawns a non-combat Restless Shade after > 3 days unburied/unmemorialized and dismisses on burial or memorial_slab', () => {
    const sm = new SocialManager();
    const needs = new NeedsMoodManager();
    const rng = new Mulberry32(777);
    const alerts: UiAlert[] = [];

    sm.assignTraits(10, 777);
    sm.recordDeath(10, 'Orin', 30, 30, 40, 100, needs, alerts);

    const nearby = [
      { id: 11, name: 'Sera', x: 31, y: 30, z: 40, hpPct: 100, rest: 100, task: 'Working', pauseTicks: 0 },
    ];

    // At 3 days (100 + 360 = 460), shade should NOT yet be haunting
    sm.stepSocialTick(nearby, needs, 100 + 3 * TICKS_PER_DAY, rng, alerts);
    expect(sm.getShades().find((s) => s.unitId === 10)?.haunting).toBe(false);

    // Past 3 days (> 360 ticks), Restless Shade spawns and frightens nearby settlers
    let shadeHauntHookFired = false;
    sm.stepSocialTick(nearby, needs, 100 + 3 * TICKS_PER_DAY + 1, rng, alerts, {
      onShadeHaunting: () => {
        shadeHauntHookFired = true;
      },
    });
    expect(shadeHauntHookFired).toBe(true);
    expect(sm.getShades().find((s) => s.unitId === 10)?.haunting).toBe(true);
    expect(needs.getState(11).recentThoughts.some((t) => t.id === 'shade_terror_10')).toBe(true);
    expect(needs.getState(11).stress).toBeGreaterThan(0);
    expect(nearby[0].pauseTicks).toBeGreaterThan(0);

    // Dismissing via memorial_slab stops the haunting
    const dismissed = sm.dismissShadeForUnit(10, 'memorialized');
    expect(dismissed).toBe(true);
    expect(sm.getShades().find((s) => s.unitId === 10)?.haunting).toBe(false);
    expect(sm.getShades().find((s) => s.unitId === 10)?.memorialized).toBe(true);

    // Second death dismissed by tomb burial
    sm.recordDeath(12, 'Tarin', 35, 35, 40, 500, needs, alerts);
    sm.stepSocialTick(nearby, needs, 500 + 3 * TICKS_PER_DAY + 5, rng, alerts);
    expect(sm.getShades().find((s) => s.unitId === 12)?.haunting).toBe(true);
    sm.dismissShadeForUnit(12, 'buried');
    expect(sm.getShades().find((s) => s.unitId === 12)?.haunting).toBe(false);
    expect(sm.getShades().find((s) => s.unitId === 12)?.buried).toBe(true);

    // Serialize / restore round-trip
    const saved = sm.serialize();
    const restored = new SocialManager();
    restored.restore(saved);
    expect(restored.getTraits(10)).toEqual(sm.getTraits(10));
    expect(restored.getShades()).toEqual(sm.getShades());
  });

  it('defines workshop crafting recipes for altar, memorial_slab, and cell_cage', () => {
    for (const kind of ['altar', 'memorial_slab', 'cell_cage'] as const) {
      const recipe = WORKSHOP_RECIPES.find((r) =>
        r.outputs.some((o) => o.furnitureKind === kind)
      );
      expect(recipe).toBeDefined();
      const output = recipe?.outputs.find((o) => o.furnitureKind === kind);
      expect(output?.label).toBe(FURNITURE_META[kind].label);
    }
  });

  it('does not perma-freeze settlers near a Restless Shade and enforces 1-to-1 memorial_slab dedication + tomb dismissal', async () => {
    const { SimEngine } = await import('../../src/sim/engine');
    const engine = new SimEngine(5151);
    engine.initWorld(5151, 'fortress');
    const z = engine.getSurfaceZ();

    // Verify settlers are not perma-frozen by a haunting shade
    const sm = new SocialManager();
    const needs = new NeedsMoodManager();
    const rng = new Mulberry32(5151);
    const alerts: UiAlert[] = [];
    sm.recordDeath(99, 'Vorn', 40, 40, z, 1, needs, alerts);
    const watcher = [
      { id: 100, name: 'Lina', x: 41, y: 40, z, hpPct: 100, rest: 0, task: 'Patrolling outpost', pauseTicks: 0 },
    ];
    // Trigger haunting at tick 362
    sm.stepSocialTick(watcher, needs, 362, rng, alerts);
    expect(watcher[0].pauseTicks).toBe(2);
    // Simulate engine decrementing pauseTicks over next 5 ticks while standing next to shade
    for (let t = 363; t <= 368; t++) {
      if (watcher[0].pauseTicks > 0) watcher[0].pauseTicks -= 1;
      sm.stepSocialTick(watcher, needs, t, rng, alerts);
    }
    expect(watcher[0].pauseTicks).toBe(0);

    // Live SimEngine socializing triggers with Patrolling/Surveying outpost tasks
    const ents = (engine as unknown as { entities: Array<{ id: number; x: number; y: number; z: number; hpPct: number; task: string }> }).entities;
    ents[0].x = 45;
    ents[0].y = 45;
    ents[0].z = z;
    ents[1].x = 46;
    ents[1].y = 45;
    ents[1].z = z;
    engine.handleCommand({ type: 'STEP_TICKS', count: 30 });
    expect(engine.socialManager.getRelationships(ents[0].id).length).toBeGreaterThan(0);

    // 1 slab = 1 shade: kill 2 settlers, install 1 memorial_slab, engrave both -> only 1st dismissed
    engine.socialManager.recordDeath(ents[2].id, 'DeadA', 48, 48, z, 100, engine.needsMoodManager, []);
    engine.socialManager.recordDeath(ents[3].id, 'DeadB', 49, 48, z, 100, engine.needsMoodManager, []);
    const slab1 = engine.roomManager.placeFurnitureBlueprint(engine.grid, 'memorial_slab', 44, 44, z);
    expect(slab1).not.toBeNull();
    if (slab1) slab1.installed = true;

    engine.handleCommand({ type: 'ENGRAVE_MEMORIAL', deceasedUnitId: ents[2].id });
    engine.handleCommand({ type: 'ENGRAVE_MEMORIAL', deceasedUnitId: ents[3].id });

    const shadesAfterOneSlab = engine.socialManager.getShades();
    expect(shadesAfterOneSlab.find((s) => s.unitId === ents[2].id)?.memorialized).toBe(true);
    expect(shadesAfterOneSlab.find((s) => s.unitId === ents[3].id)?.memorialized).toBe(false);

    // Placing DeadB inside a tomb zone dismisses their shade as buried
    ents[3].x = 50;
    ents[3].y = 50;
    ents[3].z = z;
    engine.handleCommand({
      type: 'CREATE_ZONE',
      kind: 'tomb',
      rect: { x0: 49, y0: 49, x1: 51, y1: 51 },
      z,
    });
    engine.handleCommand({ type: 'STEP_TICKS', count: 2 });
    const shadesAfterTomb = engine.socialManager.getShades();
    expect(shadesAfterTomb.find((s) => s.unitId === ents[3].id)?.buried).toBe(true);
  });
});

import {
  FactionId,
  LaborId,
  OVERLAY_CROP_BASE,
  OVERLAY_WORKSHOP_BASE,
  TileFlag as Tf,
  TileShape as Ts,
} from '../../src/shared/constants';
import { LaborManager } from '../../src/sim/labors/laborManager';
import { RoomManager } from '../../src/sim/rooms/roomManager';
import { VisitorManager } from '../../src/sim/society/visitorManager';
import { WorldGrid } from '../../src/sim/world/WorldGrid';

describe('v2.0 Task 3: Community Zones (Tavern, Temple, Guildhall) & Visitors', () => {
  function makeFlatGrid(z = 10): WorldGrid {
    const grid = new WorldGrid();
    for (let y = 10; y <= 40; y++) {
      for (let x = 10; x <= 40; x++) {
        const idx = grid.index(x, y, z);
        grid.shape[idx] = Ts.FLOOR;
        grid.flags[idx] = Tf.REVEALED;
        grid.overlay[idx] = 0;
      }
    }
    return grid;
  }

  it('tracks tavern, temple, guildhall, office, guardroom checklists, openToVisitors toggle, non-colliding overlays, and tavern priority over meeting_hall', () => {
    const grid = makeFlatGrid(10);
    const rm = new RoomManager();

    const meeting = rm.createZone(grid, 'meeting_hall', { x0: 12, y0: 12, x1: 14, y1: 14 }, 10)!;
    expect(meeting).not.toBeNull();
    // Before tavern exists, meeting_hall is picked
    expect(rm.findPreferredSocialZone('socialize')?.id).toBe(meeting.id);
    expect(rm.findPreferredSocialZone('drink')?.id).toBe(meeting.id);

    const tavern = rm.createZone(grid, 'tavern', { x0: 16, y0: 12, x1: 18, y1: 14 }, 10)!;
    const temple = rm.createZone(grid, 'temple', { x0: 20, y0: 12, x1: 22, y1: 14 }, 10)!;
    const guildhall = rm.createZone(grid, 'guildhall', { x0: 24, y0: 12, x1: 26, y1: 14 }, 10)!;
    const office = rm.createZone(grid, 'office', { x0: 28, y0: 12, x1: 30, y1: 14 }, 10)!;
    const guardroom = rm.createZone(grid, 'guardroom', { x0: 32, y0: 12, x1: 34, y1: 14 }, 10)!;

    // Verify none of the 5 new zones collide with OVERLAY_CROP_BASE (150..169)
    for (const zZone of [tavern, temple, guildhall, office, guardroom]) {
      const ov = grid.overlay[zZone.tiles[0]] & 0x01ff;
      expect(ov >= OVERLAY_CROP_BASE && ov < OVERLAY_WORKSHOP_BASE).toBe(false);
    }

    // Settlers prefer tavern over meeting_hall for drinking/socializing
    expect(rm.findPreferredSocialZone('socialize')?.id).toBe(tavern.id);
    expect(rm.findPreferredSocialZone('drink')?.id).toBe(tavern.id);

    // Check openToVisitors toggle
    expect(rm.setZoneVisitorOpen(tavern.id, true)).toBe(true);
    expect(rm.setZoneVisitorOpen(temple.id, true)).toBe(true);
    expect(rm.setZoneVisitorOpen(office.id, true)).toBe(false); // private room

    const summaries = rm.toZoneSummaries();
    expect(summaries.find((s) => s.id === tavern.id)?.openToVisitors).toBe(true);
    expect(summaries.find((s) => s.id === tavern.id)?.missingFurniture).toEqual(
      expect.arrayContaining(['Dining Table', 'Carved Seat'])
    );
    expect(summaries.find((s) => s.id === temple.id)?.missingFurniture).toContain('Devotional Altar');
    expect(summaries.find((s) => s.id === guildhall.id)?.missingFurniture).toEqual(
      expect.arrayContaining(['Dining Table', 'Carved Seat'])
    );
    expect(summaries.find((s) => s.id === office.id)?.missingFurniture).toEqual(
      expect.arrayContaining(['Dining Table', 'Carved Seat'])
    );
    expect(summaries.find((s) => s.id === guardroom.id)?.missingFurniture).toContain('Stockade Cage');

    // Installing Devotional Altar inside temple clears its missingFurniture checklist
    const altar = rm.placeFurnitureBlueprint(grid, 'altar', 21, 13, 10)!;
    altar.installed = true;
    rm.recomputeAllZones(grid, 10);
    const updatedTemple = rm.toZoneSummaries().find((s) => s.id === temple.id);
    expect(updatedTemple?.missingFurniture).toEqual([]);

    // Deleting a v2 zone clears its overlay cleanly
    const tavernTile = tavern.tiles[0];
    expect(rm.deleteZone(grid, tavern.id)).toBe(true);
    expect(grid.overlay[tavernTile]).toBe(0);
  });

  it('attracts allied-faction visitors to open Taverns/Temples, runs autonomous activities, and submits stay petitions', () => {
    const grid = makeFlatGrid(10);
    const rm = new RoomManager();
    const sm = new SocialManager();
    const vm = new VisitorManager();
    const rng = new Mulberry32(777);

    const tavern = rm.createZone(grid, 'tavern', { x0: 14, y0: 14, x1: 17, y1: 17 }, 10)!;
    const temple = rm.createZone(grid, 'temple', { x0: 20, y0: 14, x1: 23, y1: 17 }, 10)!;
    rm.setZoneVisitorOpen(tavern.id, true);
    rm.setZoneVisitorOpen(temple.id, true);

    let nextId = 500;
    const petitions: Array<{ proposerUnitId?: number; kind: string }> = [];

    for (let tick = 1; tick <= 400; tick++) {
      vm.stepVisitors({
        tick,
        roomManager: rm,
        socialManager: sm,
        rng,
        nextUnitId: () => nextId++,
        onPetition: (p) => petitions.push(p),
      });
    }

    const visitors = vm.getVisitors();
    expect(visitors.length).toBeGreaterThanOrEqual(1);
    for (const v of visitors) {
      expect(v.factionId).not.toBe(FactionId.ASHFANG_HORDE);
      expect(v.status).toBe('visiting');
      expect(sm.getTraits(v.unitId)).toHaveLength(3);
      const rec = vm.getVisitor(v.unitId);
      expect(['socializing', 'performing', 'praying', 'studying', 'patrolling']).toContain(
        rec?.activity
      );
    }

    expect(petitions.some((p) => p.kind === 'visitor_residency')).toBe(true);
  });

  it('approving a visitor turns them into an autonomous resident who also accepts LaborLock overrides', () => {
    const grid = makeFlatGrid(10);
    const rm = new RoomManager();
    const sm = new SocialManager();
    const vm = new VisitorManager();
    const lm = new LaborManager();
    const rng = new Mulberry32(888);

    const tavern = rm.createZone(grid, 'tavern', { x0: 14, y0: 14, x1: 17, y1: 17 }, 10)!;
    rm.setZoneVisitorOpen(tavern.id, true);

    let nextId = 900;
    for (let tick = 1; tick <= 150; tick++) {
      vm.stepVisitors({
        tick,
        roomManager: rm,
        socialManager: sm,
        rng,
        nextUnitId: () => nextId++,
      });
    }

    const visitor = vm.getVisitors()[0];
    expect(visitor).toBeDefined();

    // Register a regular settler for comparison
    lm.registerSettler(1, 'Alden', 'Miner', { [0]: 5 });

    // Approve visitor into autonomous resident
    const approved = vm.approveResident(visitor.unitId, lm);
    expect(approved).not.toBeNull();
    expect(approved?.status).toBe('resident');
    expect(vm.getResidents().some((r) => r.unitId === visitor.unitId)).toBe(true);

    // Recompute auto-labor with high mining demand: settler 1 gets mining, resident stays autonomous (off)
    lm.recompute({ [LaborId.MINING]: 10, [LaborId.HAUL_GOODS]: 10 });
    expect(lm.isLaborEnabled(1, LaborId.MINING)).toBe(true);
    expect(lm.isLaborEnabled(visitor.unitId, LaborId.MINING)).toBe(false);
    expect(lm.isLaborEnabled(visitor.unitId, LaborId.HAUL_GOODS)).toBe(false);

    // Player LaborLock override ('on') IS accepted by the resident and persists across recompute
    expect(lm.setLock(visitor.unitId, LaborId.MINING, 'on')).toBe(true);
    expect(lm.isLaborEnabled(visitor.unitId, LaborId.MINING)).toBe(true);
    lm.recompute({ [LaborId.MINING]: 10 });
    expect(lm.isLaborEnabled(visitor.unitId, LaborId.MINING)).toBe(true);
  });
});



