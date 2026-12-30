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
