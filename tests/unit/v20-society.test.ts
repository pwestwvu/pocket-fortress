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

import { PoliticsManager } from '../../src/sim/society/politicsManager';
import { TradeManager } from '../../src/sim/trade/tradeManager';
import { MilitaryManager } from '../../src/sim/military/militaryManager';
import { ItemStore } from '../../src/sim/items/itemStore';
import { ItemKind, MaterialId } from '../../src/shared/constants';

describe('v2.0 Task 4: Leadership, Nobles, Mandates, Mild Diplomacy & Player-Chosen Justice', () => {
  function makeFlatGrid(z = 10): WorldGrid {
    const grid = new WorldGrid();
    for (let y = 0; y < 96; y++) {
      for (let x = 0; x < 96; x++) {
        const idx = grid.index(x, y, z);
        grid.shape[idx] = Ts.FLOOR;
        grid.flags[idx] = Tf.REVEALED;
        grid.overlay[idx] = 0;
      }
    }
    return grid;
  }

  function makeSettlers(count: number, z = 10) {
    return Array.from({ length: count }, (_, i) => ({
      id: i + 1,
      name: `Settler ${i + 1}`,
      x: 20 + (i % 5),
      y: 20 + Math.floor(i / 5),
      z,
      hpPct: 100,
      task: 'Idle',
    }));
  }

  it('elects a Mayor at Pop >= 20, allows assigning approved residents, and enforces noble/office room demands', () => {
    const grid = makeFlatGrid(10);
    const rm = new RoomManager();
    const sm = new SocialManager();
    const vm = new VisitorManager();
    const lm = new LaborManager();
    const needs = new NeedsMoodManager();
    const pm = new PoliticsManager();
    const rng = new Mulberry32(4040);
    const alerts: UiAlert[] = [];

    // Start with 10 settlers -> Expedition Leader appointed, no Mayor yet
    const smallPop = makeSettlers(10, 10);
    pm.stepPolitics({
      tick: 1,
      settlers: smallPop,
      createdWealthMk: 500,
      socialManager: sm,
      visitorManager: vm,
      roomManager: rm,
      needsMoodManager: needs,
      rng,
      alerts,
    });
    expect(pm.getOfficeHolder('expedition_leader')?.unitId).toBe(1);
    expect(pm.getOfficeHolder('mayor')?.unitId).toBeNull();

    // Grow to 20 settlers with social bonds favoring settler #5
    const pop20 = makeSettlers(20, 10);
    sm.adjustAffinity(5, 'Settler 5', 1, 'Settler 1', 70, 50);
    sm.adjustAffinity(5, 'Settler 5', 2, 'Settler 2', 75, 51);
    sm.adjustAffinity(5, 'Settler 5', 3, 'Settler 3', 65, 52);

    let mayorHookFired = false;
    pm.stepPolitics({
      tick: 60,
      settlers: pop20,
      createdWealthMk: 1200,
      socialManager: sm,
      visitorManager: vm,
      roomManager: rm,
      needsMoodManager: needs,
      rng,
      alerts,
      onAutoPause: (modal) => {
        if (modal.hook === 'MAYOR_ELECTED') mayorHookFired = true;
      },
    });
    expect(mayorHookFired).toBe(true);
    expect(pm.getOfficeHolder('mayor')?.unitId).toBe(5);
    expect(pm.getOfficeHolder('mayor')?.elected).toBe(true);

    // Approved resident can be assigned to an office (e.g., broker)
    const tavern = rm.createZone(grid, 'tavern', { x0: 10, y0: 10, x1: 12, y1: 12 }, 10)!;
    rm.setZoneVisitorOpen(tavern.id, true);
    let nextId = 500;
    for (let t = 1; t <= 120; t++) {
      vm.stepVisitors({
        tick: t,
        roomManager: rm,
        socialManager: sm,
        rng,
        nextUnitId: () => nextId++,
      });
    }
    const visitor = vm.getVisitors()[0];
    expect(visitor).toBeDefined();
    // Unapproved visitor cannot be assigned to an office
    expect(pm.assignOffice('broker', visitor.unitId, pop20, vm)).toBe(false);
    // Approved resident CAN be assigned
    vm.approveResident(visitor.unitId, lm);
    expect(pm.assignOffice('broker', visitor.unitId, pop20, vm)).toBe(true);
    expect(pm.getOfficeHolder('broker')?.unitId).toBe(visitor.unitId);

    // Assign Bookkeeper & Captain & elevate Noble Envoy at Pop >= 25 and Wealth >= 5000
    expect(pm.assignOffice('bookkeeper', 6, pop20, vm)).toBe(true);
    expect(pm.assignOffice('captain_of_guard', 7, pop20, vm)).toBe(true);
    const pop25 = makeSettlers(25, 10);
    pm.stepPolitics({
      tick: 120,
      settlers: pop25,
      createdWealthMk: 6000,
      socialManager: sm,
      visitorManager: vm,
      roomManager: rm,
      needsMoodManager: needs,
      rng,
      alerts,
    });
    expect(pm.getOfficeHolder('noble_envoy')?.unitId).not.toBeNull();

    // Unmet room demands add negative thoughts to Mayor (5) and Bookkeeper (6)
    pm.checkNobleDemands(rm, needs, 120);
    expect(pm.getOfficeHolder('mayor')?.demandsMet).toBe(false);
    expect(pm.getOfficeHolder('mayor')?.unmetDemands.length).toBeGreaterThan(0);
    expect(needs.getState(5).stress).toBeGreaterThan(0);
    expect(needs.getState(6).stress).toBeGreaterThan(0);

    // Assign a qualifying Office (Plain+) to Bookkeeper (6) -> demandsMet becomes true
    const officeZone = rm.createZone(grid, 'office', { x0: 30, y0: 30, x1: 35, y1: 35 }, 10)!;
    const table = rm.placeFurnitureBlueprint(grid, 'table', 31, 31, 10)!;
    table.installed = true;
    table.valueMk = 80;
    const seat = rm.placeFurnitureBlueprint(grid, 'seat', 32, 31, 10)!;
    seat.installed = true;
    seat.valueMk = 40;
    rm.recomputeAllZones(grid, 10);
    rm.assignOwner(officeZone.id, 6, 'Settler 6');
    pm.checkNobleDemands(rm, needs, 180);
    expect(pm.getOfficeHolder('bookkeeper')?.demandsMet).toBe(true);
    expect(pm.getOfficeHolder('bookkeeper')?.unmetDemands).toEqual([]);
  });

  it('handles mandates, petitions, and bounded mild diplomacy modifiers (<= +-15%) wired into TradeManager and MilitaryManager', () => {
    const grid = makeFlatGrid(10);
    const rm = new RoomManager();
    const sm = new SocialManager();
    const vm = new VisitorManager();
    const needs = new NeedsMoodManager();
    const pm = new PoliticsManager();
    const rng = new Mulberry32(4141);
    const alerts: UiAlert[] = [];
    const pop20 = makeSettlers(20, 10);

    pm.stepPolitics({
      tick: 1,
      settlers: pop20,
      createdWealthMk: 2000,
      socialManager: sm,
      visitorManager: vm,
      roomManager: rm,
      needsMoodManager: needs,
      rng,
      alerts,
    });

    // Issue and fulfill a craft mandate -> morale boost & positive diplomacy nudge
    const m1 = pm.issueMandate({
      kind: 'craft_item',
      issuerOffice: 'mayor',
      issuerName: 'Settler 1',
      label: 'Craft 2 Round Shields',
      targetKind: 'woodwright_shield',
      requiredCount: 2,
      deadlineTick: 500,
    });
    expect(m1.status).toBe('active');
    pm.recordCraftProgress('woodwright_shield', 2, pop20, needs, 50, alerts);
    expect(pm.getMandates().find((m) => m.id === m1.id)?.status).toBe('fulfilled');
    expect(pm.getDiplomacyModifier(FactionId.SUNREACH_FREEHOLDS)).toBeGreaterThan(0);
    expect(pm.getDiplomacyModifier(FactionId.SUNREACH_FREEHOLDS)).toBeLessThanOrEqual(0.15);

    // Push diplomacy very high and verify strict +15% bound
    for (let i = 0; i < 10; i++) {
      const m = pm.issueMandate({
        kind: 'craft_item',
        issuerOffice: 'mayor',
        issuerName: 'Settler 1',
        label: `Quota ${i}`,
        targetKind: 'stonecutter_block',
        requiredCount: 1,
        deadlineTick: 600,
      });
      pm.recordCraftProgress('stonecutter_block', 1, pop20, needs, 60 + i, alerts);
      expect(pm.getMandates().find((x) => x.id === m.id)?.status).toBe('fulfilled');
    }
    const posMod = pm.getDiplomacyModifier(FactionId.SUNREACH_FREEHOLDS);
    expect(posMod).toBe(0.15);

    // Wire positive diplomacy into TradeManager: lowers effective requestedMk by up to 15%
    const tm = new TradeManager();
    const items = new ItemStore();
    items.spawnItem({
      kind: ItemKind.BOULDER,
      materialId: MaterialId.SPECKLE_GRANITE,
      label: 'Granite Boulder',
      x: 42,
      y: 42,
      z: 10,
      stackCount: 5,
    });
    tm.placeTradePost(grid, items, 40, 40, 10);
    const caravan = tm.triggerCaravan(FactionId.SUNREACH_FREEHOLDS, grid, 100, rng, alerts)!;
    const reqId = caravan.goods[0].id;
    tm.handleAction('toggle_request', undefined, [reqId], items, alerts, 101);
    const neutralCost = tm.toSummary(grid, items, true, 0).activeCaravan!.requestedMk;
    const favoredCost = tm.toSummary(grid, items, true, posMod).activeCaravan!.requestedMk;
    expect(favoredCost).toBeLessThan(neutralCost);

    // Broken mandate triggers unrest, a mandate_breach crime, and negative diplomacy nudge
    const m2 = pm.issueMandate({
      kind: 'export_ban',
      issuerOffice: 'mayor',
      issuerName: 'Settler 1',
      label: 'Ban Weapon Exports',
      targetKind: 'weapon',
      requiredCount: 1,
      deadlineTick: 700,
    });
    pm.recordExport('weapon', 150, alerts);
    expect(pm.getMandates().find((m) => m.id === m2.id)?.status).toBe('broken');
    expect(pm.getCrimes().some((c) => c.kind === 'mandate_breach' && c.status === 'pending_sentence')).toBe(true);

    // Push diplomacy very negative and verify strict -15% bound + MilitaryManager pressure scaling
    for (let i = 0; i < 12; i++) {
      pm.adjustDiplomacy(-0.05);
    }
    const negMod = pm.getDiplomacyModifier();
    expect(negMod).toBe(-0.15);

    const mm = new MilitaryManager();
    const neutralPressure = mm.computeRaidPressure(19, 4500, 0);
    const hostilePressure = mm.computeRaidPressure(19, 4500, negMod);
    expect(hostilePressure.effectivePop).toBeGreaterThan(neutralPressure.effectivePop);
    expect(hostilePressure.effectiveWealthMk).toBeGreaterThan(neutralPressure.effectiveWealthMk);
  });

  it('queues CrimeCaseSummary, dispatches Captain of the Guard for sentences, and falls back/cancels cleanly on missing guardroom or mid-arrest death', () => {
    const grid = makeFlatGrid(10);
    const rm = new RoomManager();
    const sm = new SocialManager();
    const vm = new VisitorManager();
    const needs = new NeedsMoodManager();
    const pm = new PoliticsManager();
    const rng = new Mulberry32(4242);
    const alerts: UiAlert[] = [];
    const settlers = makeSettlers(12, 10);

    pm.stepPolitics({
      tick: 1,
      settlers,
      createdWealthMk: 1000,
      socialManager: sm,
      visitorManager: vm,
      roomManager: rm,
      needsMoodManager: needs,
      rng,
      alerts,
    });
    pm.assignOffice('captain_of_guard', 2, settlers, vm);

    // Case 1: Stockade sentence WITHOUT a guardroom cell_cage -> graceful fallback (no soft-lock)
    let crimeHookFired = false;
    const c1 = pm.reportCrime({
      kind: 'tavern_brawl',
      accusedUnitId: 4,
      accusedName: 'Settler 4',
      victimName: 'Settler 3',
      tick: 10,
      alerts,
      onAutoPause: (modal) => {
        if (modal.hook === 'CRIME_REPORTED') crimeHookFired = true;
      },
    });
    expect(crimeHookFired).toBe(true);
    expect(c1.status).toBe('pending_sentence');

    const sent1 = pm.issueSentence(c1.id, 'stockade', {
      tick: 12,
      settlers,
      roomManager: rm,
      needsMoodManager: needs,
      alerts,
    });
    expect(sent1).toBe(true);
    const afterFallback = pm.getCrimes().find((c) => c.id === c1.id)!;
    // Falls back cleanly to 'fine' and dispatches Captain
    expect(afterFallback.sentence).toBe('fine');
    expect(afterFallback.status).toBe('enforcing');
    expect(afterFallback.enforcerUnitId).toBe(2);

    // Step until Captain reaches accused and resolves
    for (let t = 13; t <= 40; t++) {
      pm.stepPolitics({
        tick: t,
        settlers,
        createdWealthMk: 1000,
        socialManager: sm,
        visitorManager: vm,
        roomManager: rm,
        needsMoodManager: needs,
        rng,
        alerts,
      });
    }
    expect(pm.getCrimes().find((c) => c.id === c1.id)?.status).toBe('resolved');
    expect(needs.getState(4).stress).toBeGreaterThan(0);

    // Case 2: Stockade WITH guardroom + installed cell_cage, then accused dies mid-arrest -> clean cancel
    const guardroom = rm.createZone(grid, 'guardroom', { x0: 5, y0: 5, x1: 7, y1: 7 }, 10)!;
    const cage = rm.placeFurnitureBlueprint(grid, 'cell_cage', 6, 6, 10)!;
    cage.installed = true;
    rm.recomputeAllZones(grid, 10);
    expect(guardroom).toBeDefined();

    settlers[1].x = 10; // Captain (id 2)
    settlers[4].x = 40; // Accused (id 5)
    const c2 = pm.reportCrime({
      kind: 'tantrum_vandalism',
      accusedUnitId: 5,
      accusedName: 'Settler 5',
      tick: 50,
      alerts,
    });
    pm.issueSentence(c2.id, 'stockade', {
      tick: 51,
      settlers,
      roomManager: rm,
      needsMoodManager: needs,
      alerts,
    });
    expect(pm.getCrimes().find((c) => c.id === c2.id)?.sentence).toBe('stockade');
    expect(pm.getCrimes().find((c) => c.id === c2.id)?.status).toBe('enforcing');

    // Step 1 tick so Captain enters 'Arresting ...' state, then accused dies mid-arrest
    pm.stepPolitics({
      tick: 52,
      settlers,
      createdWealthMk: 1000,
      socialManager: sm,
      visitorManager: vm,
      roomManager: rm,
      needsMoodManager: needs,
      rng,
      alerts,
    });
    expect(settlers[1].task).toContain('Arresting');
    settlers[4].hpPct = 0;
    pm.stepPolitics({
      tick: 53,
      settlers,
      createdWealthMk: 1000,
      socialManager: sm,
      visitorManager: vm,
      roomManager: rm,
      needsMoodManager: needs,
      rng,
      alerts,
    });
    expect(pm.getCrimes().find((c) => c.id === c2.id)?.status).toBe('cancelled');
    expect(settlers[1].task).toBe('Idle');

    // Serialize / restore round-trip
    const saved = pm.serialize();
    const restored = new PoliticsManager();
    restored.restore(saved);
    expect(restored.getCrimes()).toEqual(pm.getCrimes());
    expect(restored.getMandates()).toEqual(pm.getMandates());
    expect(restored.getDiplomacyModifier()).toEqual(pm.getDiplomacyModifier());
  });

  it('checks Mayor Bedroom/Dining Hall demands, reprimand sentencing, Captain death mid-arrest, resolvePetition, and export_ban expiration fulfillment', () => {
    const grid = makeFlatGrid(10);
    const rm = new RoomManager();
    const sm = new SocialManager();
    const vm = new VisitorManager();
    const lm = new LaborManager();
    const needs = new NeedsMoodManager();
    const pm = new PoliticsManager();
    const rng = new Mulberry32(4343);
    const alerts: UiAlert[] = [];
    const settlers = makeSettlers(20, 10);

    pm.stepPolitics({
      tick: 1,
      settlers,
      createdWealthMk: 2000,
      socialManager: sm,
      visitorManager: vm,
      roomManager: rm,
      needsMoodManager: needs,
      rng,
      alerts,
    });

    const mayor = pm.getOfficeHolder('mayor')!;
    expect(mayor.unitId).not.toBeNull();
    pm.checkNobleDemands(rm, needs, 10);
    expect(pm.getOfficeHolder('mayor')?.unmetDemands).toEqual(
      expect.arrayContaining([
        expect.stringContaining('Office'),
        expect.stringContaining('Bedroom'),
        expect.stringContaining('Dining'),
      ])
    );

    // Provide Mayor with qualifying Office (Tidy+), Bedroom (Tidy+), and Dining Hall (Modest+)
    const makeOwnedRoom = (
      kind: 'office' | 'bedroom' | 'dining_hall',
      x0: number,
      y0: number,
      furnValue: number
    ) => {
      const z = rm.createZone(grid, kind, { x0, y0, x1: x0 + 5, y1: y0 + 5 }, 10)!;
      const f = rm.placeFurnitureBlueprint(grid, 'statue', x0 + 1, y0 + 1, 10)!;
      f.installed = true;
      f.valueMk = furnValue;
      rm.recomputeAllZones(grid, 10);
      rm.assignOwner(z.id, mayor.unitId!, mayor.unitName!);
    };
    makeOwnedRoom('office', 10, 10, 500);
    makeOwnedRoom('bedroom', 20, 10, 500);
    makeOwnedRoom('dining_hall', 30, 10, 250);
    pm.checkNobleDemands(rm, needs, 20);
    expect(pm.getOfficeHolder('mayor')?.demandsMet).toBe(true);
    expect(pm.getOfficeHolder('mayor')?.unmetDemands).toEqual([]);

    // export_ban expiration fulfillment (surviving past deadlineTick without exporting)
    const ban = pm.issueMandate({
      kind: 'export_ban',
      issuerOffice: 'mayor',
      issuerName: mayor.unitName!,
      label: 'Ban Gem Exports',
      targetKind: 'gem',
      requiredCount: 1,
      deadlineTick: 50,
    });
    const dipBefore = pm.getDiplomacyModifier();
    pm.stepPolitics({
      tick: 50,
      settlers,
      createdWealthMk: 2000,
      socialManager: sm,
      visitorManager: vm,
      roomManager: rm,
      needsMoodManager: needs,
      rng,
      alerts,
    });
    expect(pm.getMandates().find((m) => m.id === ban.id)?.status).toBe('fulfilled');
    expect(pm.getDiplomacyModifier()).toBeGreaterThan(dipBefore);

    // resolvePetition: defer, approve (with VisitorManager residency handoff), reject
    const tavern = rm.createZone(grid, 'tavern', { x0: 40, y0: 40, x1: 43, y1: 43 }, 10)!;
    rm.setZoneVisitorOpen(tavern.id, true);
    let nextId = 700;
    const visitorPetitions: Array<Omit<PetitionSummary, 'id' | 'status'>> = [];
    for (let t = 51; t <= 250; t++) {
      vm.stepVisitors({
        tick: t,
        roomManager: rm,
        socialManager: sm,
        rng,
        nextUnitId: () => nextId++,
        onPetition: (p) => visitorPetitions.push(p),
      });
    }
    expect(visitorPetitions.length).toBeGreaterThanOrEqual(1);
    const p1 = pm.addPetition(visitorPetitions[0], alerts);
    expect(pm.resolvePetition(p1.id, 'defer')).toBe(true);
    expect(pm.getPetitions().find((p) => p.id === p1.id)?.status).toBe('deferred');
    expect(
      pm.resolvePetition(p1.id, 'approve', { visitorManager: vm, laborManager: lm, alerts, tick: 251 })
    ).toBe(true);
    expect(pm.getPetitions().find((p) => p.id === p1.id)?.status).toBe('approved');
    expect(vm.isResident(p1.proposerUnitId!)).toBe(true);

    const p2 = pm.addPetition(
      {
        kind: 'build_temple',
        proposerName: 'Settler 3',
        proposerUnitId: 3,
        title: 'Build a Temple',
        detail: 'Citizens wish for a temple.',
        arrivalTick: 252,
      },
      alerts
    );
    expect(pm.resolvePetition(p2.id, 'reject')).toBe(true);
    expect(pm.getPetitions().find((p) => p.id === p2.id)?.status).toBe('rejected');

    // Reprimand sentencing & Captain dying mid-arrest
    pm.assignOffice('captain_of_guard', 2, settlers, vm);
    settlers[1].x = 20;
    settlers[5].x = 21; // adjacent to Captain
    const repCase = pm.reportCrime({
      kind: 'petty_theft',
      accusedUnitId: 6,
      accusedName: 'Settler 6',
      tick: 260,
      alerts,
    });
    expect(
      pm.issueSentence(repCase.id, 'reprimand', {
        tick: 261,
        settlers,
        roomManager: rm,
        needsMoodManager: needs,
        alerts,
      })
    ).toBe(true);
    pm.stepPolitics({
      tick: 262,
      settlers,
      createdWealthMk: 2000,
      socialManager: sm,
      visitorManager: vm,
      roomManager: rm,
      needsMoodManager: needs,
      rng,
      alerts,
    });
    expect(pm.getCrimes().find((c) => c.id === repCase.id)?.status).toBe('resolved');
    expect(pm.getCrimes().find((c) => c.id === repCase.id)?.sentence).toBe('reprimand');

    // Captain dies mid-arrest
    settlers[1].x = 5;
    settlers[6].x = 50;
    const capDeathCase = pm.reportCrime({
      kind: 'tavern_brawl',
      accusedUnitId: 7,
      accusedName: 'Settler 7',
      tick: 270,
      alerts,
    });
    pm.issueSentence(capDeathCase.id, 'fine', {
      tick: 271,
      settlers,
      roomManager: rm,
      needsMoodManager: needs,
      alerts,
    });
    settlers[1].hpPct = 0; // Captain dies
    pm.stepPolitics({
      tick: 272,
      settlers,
      createdWealthMk: 2000,
      socialManager: sm,
      visitorManager: vm,
      roomManager: rm,
      needsMoodManager: needs,
      rng,
      alerts,
    });
    expect(pm.getCrimes().find((c) => c.id === capDeathCase.id)?.status).toBe('cancelled');
  });
});

import { SimEngine } from '../../src/sim/engine';
import { decodeSimSave, encodeSimSave } from '../../src/sim/serialization';

describe('v2.0 Task 5: SimEngine Society Integration, PFSTATE2 Persistence & v1.5 Hydration', () => {
  it('populates UiSnapshot.society, InspectInfo society fields, and meets < 8 ms tick budget on 96x96x72 fortress', () => {
    const engine = new SimEngine(4242);
    engine.initWorld(4242, 'fortress');

    // Step 120 ticks and verify average tick budget < 8 ms
    engine.handleCommand({ type: 'STEP_TICKS', count: 120 });
    const delta = engine.flushFrameDelta(true);
    const snap = delta.snapshot!;

    expect(snap.society).toBeDefined();
    expect(snap.society!.offices.length).toBe(6);
    const leader = snap.society!.offices.find((o) => o.officeId === 'expedition_leader');
    expect(leader?.unitId).not.toBeNull();
    expect(snap.perf.avgTickMs).toBeLessThan(8);

    // Inspect a living settler and verify traits, relationships, officeLabel, residencyStatus
    const leaderUnit = engine.handleCommand({
      type: 'INSPECT_AT',
      x: 48,
      y: 48,
      z: engine.getSurfaceZ(),
    });
    expect(leaderUnit.length).toBeGreaterThan(0);

    // Explicitly assign broker to unit 2 and inspect unit 2 at its coordinates
    engine.handleCommand({ type: 'ASSIGN_OFFICE', officeId: 'broker', unitId: 2 });
    const unit2Snap = engine.flushFrameDelta(true).snapshot!;
    expect(unit2Snap.society!.offices.find((o) => o.officeId === 'broker')?.unitId).toBe(2);

    const settler2 = unit2Snap.settlers?.find((s) => s.unitId === 2);
    expect(settler2).toBeDefined();
    // Directly test inspect on settler 2 via engine state
    const frameAfterInspect = engine.handleCommand({
      type: 'INSPECT_AT',
      x: (engine as unknown as { entities: Array<{ id: number; x: number; y: number; z: number }> }).entities[1].x,
      y: (engine as unknown as { entities: Array<{ id: number; x: number; y: number; z: number }> }).entities[1].y,
      z: (engine as unknown as { entities: Array<{ id: number; x: number; y: number; z: number }> }).entities[1].z,
    });
    const inspDelta = frameAfterInspect.find((m) => m.type === 'FRAME_DELTA');
    if (inspDelta && inspDelta.type === 'FRAME_DELTA' && inspDelta.snapshot?.inspected?.kind === 'entity') {
      expect(inspDelta.snapshot.inspected.traits?.length).toBe(3);
      expect(inspDelta.snapshot.inspected.residencyStatus).toBe('settler');
      expect(inspDelta.snapshot.inspected.officeLabel).toBe('Trade Broker');
    }
  });

  it('handles RESOLVE_PETITION, ISSUE_SENTENCE, ASSIGN_OFFICE, SET_ZONE_VISITOR_OPEN, ENGRAVE_MEMORIAL and includes residents', () => {
    const engine = new SimEngine(777);
    engine.initWorld(777, 'm0_diorama');

    // Create a tavern zone and open it to visitors
    engine.handleCommand({
      type: 'CREATE_ZONE',
      kind: 'tavern',
      rect: { x0: 46, y0: 46, x1: 50, y1: 50 },
      z: engine.getSurfaceZ(),
    });
    let snap = engine.flushFrameDelta(true).snapshot!;
    const tavern = snap.zones?.find((z) => z.kind === 'tavern');
    expect(tavern).toBeDefined();

    engine.handleCommand({
      type: 'SET_ZONE_VISITOR_OPEN',
      zoneId: tavern!.id,
      open: true,
    });
    snap = engine.flushFrameDelta(true).snapshot!;
    expect(snap.zones?.find((z) => z.id === tavern!.id)?.openToVisitors).toBe(true);

    // Step ticks so a visitor arrives and submits a residency petition
    engine.handleCommand({ type: 'STEP_TICKS', count: 300 });
    snap = engine.flushFrameDelta(true).snapshot!;
    expect(snap.society!.visitors.length).toBeGreaterThanOrEqual(1);
    const residencyPet = snap.society!.petitions.find((p) => p.kind === 'visitor_residency');
    expect(residencyPet).toBeDefined();

    // Approve residency -> resident should be assignable to an office (bookkeeper)
    engine.handleCommand({
      type: 'RESOLVE_PETITION',
      petitionId: residencyPet!.id,
      decision: 'approve',
    });
    snap = engine.flushFrameDelta(true).snapshot!;
    const resident = snap.society!.visitors.find((v) => v.status === 'resident');
    expect(resident).toBeDefined();

    engine.handleCommand({
      type: 'ASSIGN_OFFICE',
      officeId: 'bookkeeper',
      unitId: resident!.unitId,
    });
    snap = engine.flushFrameDelta(true).snapshot!;
    expect(snap.society!.offices.find((o) => o.officeId === 'bookkeeper')?.unitId).toBe(
      resident!.unitId
    );

    // Step a tick to verify resident office holder is NOT vacated by stepPolitics
    engine.handleCommand({ type: 'STEP_TICKS', count: 5 });
    snap = engine.flushFrameDelta(true).snapshot!;
    expect(snap.society!.offices.find((o) => o.officeId === 'bookkeeper')?.unitId).toBe(
      resident!.unitId
    );

    // Report a crime via politicsManager and issue a sentence via ISSUE_SENTENCE command
    const crime = engine.politicsManager.reportCrime({
      kind: 'tavern_brawl',
      accusedUnitId: resident!.unitId,
      accusedName: resident!.name,
      tick: engine.getTick(),
      alerts: [],
    });
    engine.handleCommand({
      type: 'ISSUE_SENTENCE',
      caseId: crime.id,
      sentence: 'reprimand',
    });
    snap = engine.flushFrameDelta(true).snapshot!;
    const resolvedCrime = snap.society!.crimes.find((c) => c.id === crime.id);
    expect(resolvedCrime?.status).toBe('resolved');
    expect(resolvedCrime?.sentence).toBe('reprimand');
  });

  it('round-trips society state through REQUEST_SAVE/LOAD_SAVE and hydrates legacy v1.5 PFSTATE2 saves', () => {
    const engine = new SimEngine(909);
    engine.initWorld(909, 'm0_diorama');
    engine.handleCommand({ type: 'ASSIGN_OFFICE', officeId: 'broker', unitId: 3 });
    engine.handleCommand({ type: 'STEP_TICKS', count: 30 });

    const saveOut = engine.handleCommand({ type: 'REQUEST_SAVE', slotId: 'slot_1' });
    const saveMsg = saveOut.find((m) => m.type === 'SAVE_EXPORT');
    expect(saveMsg).toBeDefined();
    if (!saveMsg || saveMsg.type !== 'SAVE_EXPORT') return;

    // 1. Round-trip v2.0 save
    const loadedEngine = new SimEngine(1);
    loadedEngine.handleCommand({ type: 'LOAD_SAVE', buffer: saveMsg.compressedBuffer.slice(0) });
    const loadedSnap = loadedEngine.flushFrameDelta(true).snapshot!;
    expect(loadedSnap.society?.offices.find((o) => o.officeId === 'broker')?.unitId).toBe(3);

    // 2. Simulate legacy v1.5 PFSTATE2 save (lacking meta.society and meta.social)
    const decoded = decodeSimSave(saveMsg.compressedBuffer);
    const legacyMeta = { ...decoded.meta };
    delete legacyMeta.society;
    delete legacyMeta.social;
    const legacyBuffer = encodeSimSave(legacyMeta, engine.grid).buffer as ArrayBuffer;

    const hydratedEngine = new SimEngine(1);
    hydratedEngine.handleCommand({ type: 'LOAD_SAVE', buffer: legacyBuffer });
    const hydratedSnap = hydratedEngine.flushFrameDelta(true).snapshot!;

    expect(hydratedSnap.society).toBeDefined();
    expect(hydratedSnap.society!.offices.find((o) => o.officeId === 'expedition_leader')?.unitId).not.toBeNull();
    // Every settler should have 3 deterministic traits assigned
    expect(hydratedEngine.socialManager.getTraits(1).length).toBe(3);
  });

  it('completes Captain of the Guard stockade & fine enforcement over SimEngine ticks', () => {
    const engine = new SimEngine(1234);
    engine.initWorld(1234, 'm0_diorama');
    const z = engine.getSurfaceZ();

    // Create a guardroom and install a cell_cage inside it
    engine.handleCommand({
      type: 'CREATE_ZONE',
      kind: 'guardroom',
      rect: { x0: 47, y0: 47, x1: 49, y1: 49 },
      z,
    });
    const cage = engine.roomManager.placeFurnitureBlueprint(
      engine.grid,
      'cell_cage',
      49,
      49,
      z,
      () => {}
    );
    expect(cage).not.toBeNull();
    cage!.installed = true;
    engine.roomManager.recomputeAllZones(engine.grid, z);

    // Assign unit 1 as Captain of the Guard and place Captain & Accused (unit 2) on surface
    const entities = (engine as unknown as {
      entities: Array<{ id: number; name: string; x: number; y: number; z: number; xFp: number; yFp: number }>;
    }).entities;
    entities[0].x = 44;
    entities[0].y = 48;
    entities[0].z = z;
    entities[0].xFp = 44 * 256;
    entities[0].yFp = 48 * 256;
    entities[1].x = 46;
    entities[1].y = 48;
    entities[1].z = z;
    entities[1].xFp = 46 * 256;
    entities[1].yFp = 48 * 256;

    engine.handleCommand({ type: 'ASSIGN_OFFICE', officeId: 'captain_of_guard', unitId: 1 });

    // Report crime and sentence accused to stockade
    const c1 = engine.politicsManager.reportCrime({
      kind: 'tavern_brawl',
      accusedUnitId: 2,
      accusedName: entities[1].name,
      tick: engine.getTick(),
      alerts: [],
    });
    engine.handleCommand({ type: 'ISSUE_SENTENCE', caseId: c1.id, sentence: 'stockade' });
    expect(engine.politicsManager.getCrimes().find((c) => c.id === c1.id)?.status).toBe('enforcing');

    // Step ticks so Captain arrests and escorts accused to the guardroom cage
    engine.handleCommand({ type: 'STEP_TICKS', count: 25 });
    const resolvedStockade = engine.politicsManager.getCrimes().find((c) => c.id === c1.id);
    expect(resolvedStockade?.status).toBe('resolved');
    expect(resolvedStockade?.sentence).toBe('stockade');

    // Also verify fine enforcement completes over ticks
    const c2 = engine.politicsManager.reportCrime({
      kind: 'petty_theft',
      accusedUnitId: 2,
      accusedName: entities[1].name,
      tick: engine.getTick(),
      alerts: [],
    });
    engine.handleCommand({ type: 'ISSUE_SENTENCE', caseId: c2.id, sentence: 'fine' });
    engine.handleCommand({ type: 'STEP_TICKS', count: 25 });
    const resolvedFine = engine.politicsManager.getCrimes().find((c) => c.id === c2.id);
    expect(resolvedFine?.status).toBe('resolved');
    expect(resolvedFine?.sentence).toBe('fine');
  });

  it('tracks craft mandate completion via workshop work and export_ban violation via TRADE_ACTION', () => {
    const engine = new SimEngine(5678);
    engine.initWorld(5678, 'm0_diorama');
    const z = engine.getSurfaceZ();

    // 1. Craft mandate: Craft 1 Round Shield
    const mandate = engine.politicsManager.issueMandate({
      kind: 'craft_item',
      issuerOffice: 'mayor',
      issuerName: 'Mayor Test',
      label: 'Craft 1 Round Shield',
      targetKind: 'woodwright_shield',
      requiredCount: 1,
      deadlineTick: 500,
    });

    // Spawn logs first so placeWorkshop can consume one, and keep extra for the shield recipe
    for (let i = 0; i < 4; i++) {
      engine.itemStore.spawnItem({
        kind: 1, // ItemKind.LOG
        materialId: 3,
        label: 'Oak Log',
        x: 42,
        y: 40,
        z,
        stackCount: 2,
      });
    }
    const ws = engine.workshopManager.placeWorkshop(
      engine.grid,
      engine.itemStore,
      'woodwright',
      42,
      40,
      z,
      () => {},
      [],
      0
    );
    expect(ws).not.toBeNull();
    engine.handleCommand({
      type: 'QUEUE_WORKSHOP_ORDER',
      workshopId: ws!.id,
      recipeId: 'woodwright_shield',
      action: 'add',
    });

    // Step ticks until settler crafts the shield and fulfills the mandate
    engine.handleCommand({ type: 'STEP_TICKS', count: 160 });
    const mAfter = engine.politicsManager.getMandates().find((m) => m.id === mandate.id);
    expect(mAfter?.status).toBe('fulfilled');

    // 2. Export ban violation via TRADE_ACTION gift of a WEAPON item
    const ban = engine.politicsManager.issueMandate({
      kind: 'export_ban',
      issuerOffice: 'noble_envoy',
      issuerName: 'Envoy Test',
      label: 'Ban Weapon Exports',
      targetKind: 'weapon',
      requiredCount: 1,
      deadlineTick: 800,
    });

    engine.tradeManager.placeTradePost(
      engine.grid,
      engine.itemStore,
      50,
      46,
      z,
      () => {},
      [],
      engine.getTick()
    );
    engine.tradeManager.triggerCaravan(
      2, // FactionId.SUNREACH_FREEHOLDS
      engine.grid,
      engine.getTick(),
      new Mulberry32(99),
      []
    );
    const weapon = engine.itemStore.spawnItem({
      kind: 12, // ItemKind.WEAPON
      materialId: 10,
      label: 'Iron Shortsword',
      x: 50,
      y: 46,
      z,
      stackCount: 1,
    });

    engine.handleCommand({
      type: 'TRADE_ACTION',
      action: 'stage_goods',
      offerItemIds: [weapon.id],
    });
    engine.handleCommand({ type: 'TRADE_ACTION', action: 'gift' });

    const banAfter = engine.politicsManager.getMandates().find((m) => m.id === ban.id);
    expect(banAfter?.status).toBe('broken');
    expect(
      engine.politicsManager.getCrimes().some((c) => c.kind === 'mandate_breach')
    ).toBe(true);
  });
});

describe('v2.0 Final Review Fixes', () => {
  it('assigns distinct unitIds when spawning a visitor followed by spawnMigrantWave(1)', () => {
    const engine = new SimEngine(901);
    engine.initWorld(901, 'm0_diorama');
    const z = engine.getSurfaceZ();

    engine.handleCommand({
      type: 'CREATE_ZONE',
      kind: 'tavern',
      rect: { x0: 46, y0: 46, x1: 50, y1: 50 },
      z,
    });
    const snap = engine.flushFrameDelta(true).snapshot!;
    const tavern = snap.zones!.find((zn) => zn.kind === 'tavern')!;
    engine.handleCommand({ type: 'SET_ZONE_VISITOR_OPEN', zoneId: tavern.id, open: true });
    engine.handleCommand({ type: 'STEP_TICKS', count: 250 });

    const visitors = engine.visitorManager.getVisitors();
    expect(visitors.length).toBeGreaterThanOrEqual(1);
    const visitorIds = new Set(visitors.map((v) => v.unitId));

    const migrants = engine.spawnMigrantWave(1);
    expect(migrants.length).toBe(1);
    expect(visitorIds.has(migrants[0].id)).toBe(false);
  });

  it('spawns a haulable corpse on settler death and dismisses shade when corpse is placed in a tomb zone', () => {
    const engine = new SimEngine(902);
    engine.initWorld(902, 'm0_diorama');
    const z = engine.getSurfaceZ();

    const ents = (
      engine as unknown as {
        entities: Array<{ id: number; name: string; x: number; y: number; z: number; hpPct: number }>;
        handleSettlerDeath: (unitId: number, x: number, y: number, z: number) => void;
      }
    );
    const victim = ents.entities[0];
    victim.x = 40;
    victim.y = 40;
    victim.z = z;
    ents.handleSettlerDeath(victim.id, 40, 40, z);

    const corpse = engine.itemStore
      .getAllItems()
      .find((it) => it.deceasedUnitId === victim.id);
    expect(corpse).toBeDefined();

    // Create a tomb zone away from the death spot and verify hauling job + shade dismissal
    engine.handleCommand({
      type: 'CREATE_ZONE',
      kind: 'tomb',
      rect: { x0: 46, y0: 46, x1: 48, y1: 48 },
      z,
    });
    engine.jobManager.generateHaulingJobs(
      engine.grid,
      engine.itemStore,
      engine.stockpileManager,
      engine.getTick(),
      engine.roomManager
    );
    const haulJob = engine.jobManager
      .getJobs()
      .find((j) => j.kind === 'haul' && j.itemId === corpse!.id);
    expect(haulJob).toBeDefined();

    // Move corpse into the tomb zone and step ticks
    engine.itemStore.moveItem(corpse!.id, 47, 47, z);
    engine.handleCommand({ type: 'STEP_TICKS', count: 2 });

    const shade = engine.socialManager.getShades().find((s) => s.unitId === victim.id);
    expect(shade?.buried).toBe(true);
  });

  it('matches TradeModal quote diplomacy modifier to active caravan faction and warns on ENGRAVE_MEMORIAL without free slab', () => {
    const engine = new SimEngine(903);
    engine.initWorld(903, 'm0_diorama');
    const z = engine.getSurfaceZ();

    // Ensure 3 logs exist for Trade Post construction (ItemKind.LOG = 1)
    for (let i = 0; i < 3; i++) {
      engine.itemStore.spawnItem({
        kind: 1,
        materialId: 3,
        label: 'Timber Log',
        x: 50 + i,
        y: 46,
        z,
        stackCount: 1,
      });
    }

    // Boost Sunreach Freeholds diplomacy specifically
    engine.politicsManager.adjustDiplomacy(0.15, FactionId.SUNREACH_FREEHOLDS);
    const tp = engine.tradeManager.placeTradePost(
      engine.grid,
      engine.itemStore,
      50,
      46,
      z,
      () => {},
      [],
      engine.getTick()
    );
    expect(tp).not.toBeNull();
    const caravan = engine.tradeManager.triggerCaravan(
      FactionId.SUNREACH_FREEHOLDS,
      engine.grid,
      engine.getTick(),
      new Mulberry32(903),
      []
    );
    expect(caravan).not.toBeNull();

    const boulder = engine.itemStore.spawnItem({
      kind: 3, // ItemKind.BOULDER
      materialId: 1,
      label: 'Granite Boulder',
      x: 48,
      y: 48,
      z,
      stackCount: 5,
    });
    engine.handleCommand({
      type: 'TRADE_ACTION',
      action: 'stage_goods',
      offerItemIds: [boulder.id],
    });
    engine.handleCommand({
      type: 'TRADE_ACTION',
      action: 'toggle_request',
      requestItemIds: [caravan!.goods[0].id],
    });
    const snap = engine.flushFrameDelta(true).snapshot!;
    expect(snap.trade?.activeCaravan?.requestedMk).toBeLessThan(
      engine.tradeManager.toSummary(engine.grid, engine.itemStore, true, 0).activeCaravan!.requestedMk
    );

    // ENGRAVE_MEMORIAL without any installed slab emits a warn alert and reports availableMemorialSlabs = 0
    expect(snap.society?.availableMemorialSlabs).toBe(0);
    engine.handleCommand({ type: 'ENGRAVE_MEMORIAL', deceasedUnitId: 999 });
    const snapAfter = engine.flushFrameDelta(true).snapshot!;
    expect(
      snapAfter.alerts.some(
        (a) => a.severity === 'warn' && a.text.includes('Memorial Slab')
      )
    ).toBe(true);
  });
});






