import {
  BiomeId,
  FACTION_NAMES,
  FactionId,
  type FactionIdValue,
  WorldCellFlag,
} from '../../shared/constants';
import { Mulberry32, splitMix32 } from '../../shared/rng';
import type {
  HistoricalFigure,
  WorldCell,
  WorldChronicle,
  WorldCiv,
  WorldSite,
} from '../../shared/types';

const WORLD_PREFIXES = [
  'Iron',
  'Stone',
  'Amber',
  'Frost',
  'Sun',
  'Ash',
  'Thorn',
  'Moss',
  'Crag',
  'Star',
  'Copper',
  'Mist',
] as const;

const WORLD_SUFFIXES = [
  'veil',
  'reach',
  'hearth',
  'hold',
  'vale',
  'crest',
  'watch',
  'haven',
  'garde',
  'mere',
  'march',
  'spire',
] as const;

const CRAGKIN_FIRST = [
  'Bramwell',
  'Tamsin',
  'Kaelen',
  'Doran',
  'Sera',
  'Orin',
  'Mira',
  'Thrain',
  'Garrick',
  'Helga',
  'Bryn',
  'Torin',
] as const;

const CRAGKIN_LAST = [
  'Flintbeard',
  'Ironpick',
  'Shalehand',
  'Coppervein',
  'Mossbrow',
  'Granitejaw',
  'Oakhart',
  'Deepdelver',
  'Anvilborn',
  'Coalhelm',
] as const;

const BOUGHKIN_NAMES = [
  'Sylvaris',
  'Thornweft',
  'Liora',
  'Mosswhisper',
  'Fernhollow',
  'Rowanveil',
  'Alderwyn',
  'Bramblethorn',
  'Willowshade',
] as const;

const SUNREACH_NAMES = [
  'Caelum Reed',
  'Maris Ford',
  'Vespera Hale',
  'Corin Brook',
  'Lyra Wheatcroft',
  'Joren Millward',
  'Talia Sunmeadow',
  'Alden Ferryman',
] as const;

const ASHFANG_NAMES = [
  'Kragor Skullcleaver',
  'Vorgash Ashhide',
  'Skarn Fangtooth',
  'Draka Ironmaw',
  'Grommash Cinderhorn',
  'Zulrak Bonebreaker',
  'Rukha Scarblade',
  'Morgath Bloodridge',
] as const;

const SITE_NAMES: Record<FactionIdValue, readonly string[]> = {
  [FactionId.CRAGHOLD_LEAGUE]: [
    'High Craghold',
    'Copperdelve Bastion',
    'Shalewatch Outpost',
    'Anvilspire',
    'Granite Gate',
  ],
  [FactionId.BOUGHKIN_CONCLAVE]: [
    'Verdant Sanctuary',
    'Alderheart Grove',
    'Mossbough Glade',
  ],
  [FactionId.SUNREACH_FREEHOLDS]: [
    'Sunreach Crossing',
    'Amberford',
    'Meadowhaven',
  ],
  [FactionId.ASHFANG_HORDE]: [
    'Ashfang Citadel',
    'Cinderscar Keep',
    'Gnarlrock',
  ],
};

export function generateWorldName(seed: number): string {
  const rng = new Mulberry32(splitMix32(seed ^ 0x7711aa33));
  return `${rng.pick(WORLD_PREFIXES)}${rng.pick(WORLD_SUFFIXES)}`;
}

function pickBestCell(
  cells: WorldCell[],
  width: number,
  height: number,
  rng: Mulberry32,
  usedSites: Set<number>,
  scorer: (c: WorldCell) => number
): WorldCell {
  let best: WorldCell | null = null;
  let bestScore = -Infinity;

  for (let i = 0; i < cells.length; i++) {
    const c = cells[i];
    if (c.biomeId === BiomeId.OCEAN || c.biomeId === BiomeId.MOUNTAIN_PEAK) continue;
    if (usedSites.has(i)) continue;

    // Prefer keeping sites spaced apart
    let minSiteDist = 999;
    for (const sIdx of usedSites) {
      const sx = sIdx % width;
      const sy = Math.floor(sIdx / width);
      const dist = Math.abs(c.wx - sx) + Math.abs(c.wy - sy);
      if (dist < minSiteDist) minSiteDist = dist;
    }
    const spacingBonus = Math.min(minSiteDist, 8) * 1.5;
    const score = scorer(c) + spacingBonus + rng.next() * 2;
    if (score > bestScore) {
      bestScore = score;
      best = c;
    }
  }

  if (best) return best;
  // Ultimate fallback: any embarkable cell
  for (const c of cells) {
    if (c.biomeId !== BiomeId.OCEAN && c.biomeId !== BiomeId.MOUNTAIN_PEAK) {
      return c;
    }
  }
  return cells[Math.floor((height / 2) * width + width / 2)];
}

function claimTerritory(
  cells: WorldCell[],
  width: number,
  height: number,
  center: WorldCell,
  factionId: FactionIdValue,
  siteId: number
): void {
  center.ownerFactionId = factionId;
  center.siteId = siteId;
  center.flags |= WorldCellFlag.HAS_SITE;

  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      if (dx === 0 && dy === 0) continue;
      const nx = center.wx + dx;
      const ny = center.wy + dy;
      if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
      const neighbor = cells[ny * width + nx];
      if (
        neighbor.biomeId !== BiomeId.OCEAN &&
        neighbor.biomeId !== BiomeId.MOUNTAIN_PEAK &&
        neighbor.ownerFactionId === -1
      ) {
        neighbor.ownerFactionId = factionId;
      }
    }
  }
}

function pickFigureName(factionId: FactionIdValue, rng: Mulberry32): string {
  switch (factionId) {
    case FactionId.CRAGHOLD_LEAGUE:
      return `${rng.pick(CRAGKIN_FIRST)} ${rng.pick(CRAGKIN_LAST)}`;
    case FactionId.BOUGHKIN_CONCLAVE:
      return rng.pick(BOUGHKIN_NAMES);
    case FactionId.SUNREACH_FREEHOLDS:
      return rng.pick(SUNREACH_NAMES);
    case FactionId.ASHFANG_HORDE:
      return rng.pick(ASHFANG_NAMES);
  }
}

export function generateHistory(
  seed: number,
  cells: WorldCell[],
  width: number,
  height: number,
  historyYears: 50 | 100,
  worldName?: string
): WorldChronicle {
  const rng = new Mulberry32(splitMix32(seed ^ 0x45f2c891));
  const resolvedWorldName = worldName?.trim() || generateWorldName(seed);
  const usedSiteIndices = new Set<number>();
  const sites: WorldSite[] = [];
  let nextSiteId = 1;

  const addSite = (
    factionId: FactionIdValue,
    kind: WorldSite['kind'],
    name: string,
    initialPop: number,
    foundedYear: number,
    scorer: (c: WorldCell) => number
  ): WorldSite => {
    const cell = pickBestCell(cells, width, height, rng, usedSiteIndices, scorer);
    const idx = cell.wy * width + cell.wx;
    usedSiteIndices.add(idx);
    const siteId = nextSiteId++;
    claimTerritory(cells, width, height, cell, factionId, siteId);
    const site: WorldSite = {
      id: siteId,
      name,
      factionId,
      kind,
      wx: cell.wx,
      wy: cell.wy,
      population: initialPop,
      foundedYear,
    };
    sites.push(site);
    return site;
  };

  // 1. Seed 4 Factions' initial sites per GDD §3.3
  // Craghold League: 1 mountain capital + 2 highland outposts
  addSite(
    FactionId.CRAGHOLD_LEAGUE,
    'capital',
    SITE_NAMES[FactionId.CRAGHOLD_LEAGUE][0],
    85,
    1,
    (c) =>
      (c.biomeId === BiomeId.HIGHLAND_HILLS ? 20 : 0) +
      c.elevation * 0.08 +
      (c.flags & WorldCellFlag.DEEP_METALS ? 6 : 0)
  );
  addSite(
    FactionId.CRAGHOLD_LEAGUE,
    'outpost',
    SITE_NAMES[FactionId.CRAGHOLD_LEAGUE][1],
    35,
    rng.nextInt(4, 12),
    (c) => (c.biomeId === BiomeId.HIGHLAND_HILLS ? 16 : 0) + c.elevation * 0.06
  );
  addSite(
    FactionId.CRAGHOLD_LEAGUE,
    'outpost',
    SITE_NAMES[FactionId.CRAGHOLD_LEAGUE][2],
    30,
    rng.nextInt(10, 22),
    (c) => (c.biomeId === BiomeId.HIGHLAND_HILLS || c.biomeId === BiomeId.SHRUBLAND ? 14 : 0) + c.elevation * 0.05
  );

  // Boughkin Conclave: 1 deep forest grove
  addSite(
    FactionId.BOUGHKIN_CONCLAVE,
    'grove',
    SITE_NAMES[FactionId.BOUGHKIN_CONCLAVE][0],
    60,
    1,
    (c) =>
      (c.biomeId === BiomeId.FOREST ? 28 : c.biomeId === BiomeId.SHRUBLAND ? 10 : 0) +
      c.rainfall * 0.15
  );

  // Sunreach Freeholds: 1 lowland river town
  addSite(
    FactionId.SUNREACH_FREEHOLDS,
    'town',
    SITE_NAMES[FactionId.SUNREACH_FREEHOLDS][0],
    75,
    1,
    (c) =>
      (c.riverFlow > 0 ? 22 : 0) +
      (c.biomeId === BiomeId.GRASSLAND || c.biomeId === BiomeId.SAVANNA ? 16 : 0) +
      (220 - Math.abs(c.elevation - 130)) * 0.05
  );

  // Ashfang Horde: 1 badlands/mountain stronghold
  addSite(
    FactionId.ASHFANG_HORDE,
    'stronghold',
    SITE_NAMES[FactionId.ASHFANG_HORDE][0],
    65,
    1,
    (c) =>
      (c.biomeId === BiomeId.BADLANDS || c.biomeId === BiomeId.ROCKY_WASTELAND ? 24 : 0) +
      c.savagery * 0.18
  );

  // 2. Simulate 50 or 100 annual ticks
  const figures: HistoricalFigure[] = [];
  const events: string[] = [];
  let nextFigureId = 1;

  const targetFigures = historyYears === 100 ? rng.nextInt(18, 28) : rng.nextInt(12, 20);
  const targetEvents = historyYears === 100 ? rng.nextInt(5, 8) : rng.nextInt(3, 6);

  const rolesByFaction: Record<FactionIdValue, readonly string[]> = {
    [FactionId.CRAGHOLD_LEAGUE]: ['Guild Master', 'Smith-Lord', 'Expedition Champion', 'Master Delver'],
    [FactionId.BOUGHKIN_CONCLAVE]: ['Grove Elder', 'Barkweaver', 'Pathfinder', 'Seedkeeper'],
    [FactionId.SUNREACH_FREEHOLDS]: ['Caravan Master', 'Freehold Mayor', 'Bridgewarden', 'Vintner'],
    [FactionId.ASHFANG_HORDE]: ['War-Chief', 'Raider Captain', 'Siegebreaker', 'Scoutmaster'],
  };

  const deedTemplates = [
    'forged the Great Pick of High Craghold',
    'chartered the Autumn Wagon Compact',
    'defended the mountain pass against Ashfang scouts',
    'opened the deep copper seams of Copperdelve',
    'led the first Spring pack-beast caravan',
    'established the Amberford River Crossing',
    'rallied the border watch during the Frostveil Skirmish',
    'crafted an heirloom bronze anvil of renown',
  ] as const;

  const eventTemplates = [
    (yr: number, fName: string, site: string) =>
      `Yr ${yr}: ${fName} expanded ${site} with deep stone storehouses.`,
    (yr: number, _fName: string, site: string) =>
      `Yr ${yr}: The Battle of ${site} repelled an Ashfang Horde probing raid.`,
    (yr: number, _fName: string, _site: string) =>
      `Yr ${yr}: Craghold League and Sunreach Freeholds signed the Three-Season Trade Pact.`,
    (yr: number, _fName: string, site: string) =>
      `Yr ${yr}: Boughkin Conclave blessed the ancient canopy of ${site}.`,
    (yr: number, fName: string, site: string) =>
      `Yr ${yr}: A Mastercraft Relic was forged in ${site} by ${fName} artisans.`,
    (yr: number, _fName: string, site: string) =>
      `Yr ${yr}: Ashfang warbands fortified ${site} along the arid ridge.`,
  ] as const;

  for (let year = 1; year <= historyYears; year++) {
    // Grow populations
    for (const site of sites) {
      const growth = rng.nextInt(1, 4);
      site.population = Math.min(950, site.population + growth);
    }

    // Spawn historical figures evenly across history
    if (figures.length < targetFigures && (year % Math.max(2, Math.floor(historyYears / targetFigures)) === 0 || year === historyYears)) {
      const factionId = (figures.length % 4) as FactionIdValue;
      const role = rng.pick(rolesByFaction[factionId]);
      figures.push({
        id: nextFigureId++,
        name: pickFigureName(factionId, rng),
        factionId,
        role,
        birthYear: Math.max(1, year - rng.nextInt(18, 35)),
        deed: rng.pick(deedTemplates),
      });
    }

    // Record notable chronicle events
    if (events.length < targetEvents && year % Math.max(5, Math.floor(historyYears / (targetEvents + 1))) === 0) {
      const site = rng.pick(sites);
      const fName = FACTION_NAMES[site.factionId];
      const tpl = eventTemplates[events.length % eventTemplates.length];
      events.push(tpl(year, fName, site.name));
    }
  }

  // Ensure exact bounds: 10..30 figures and 3..8 events
  while (figures.length < 10) {
    const factionId = (figures.length % 4) as FactionIdValue;
    figures.push({
      id: nextFigureId++,
      name: pickFigureName(factionId, rng),
      factionId,
      role: rng.pick(rolesByFaction[factionId]),
      birthYear: rng.nextInt(1, Math.max(1, historyYears - 15)),
      deed: rng.pick(deedTemplates),
    });
  }
  while (events.length < 3) {
    const site = rng.pick(sites);
    const tpl = eventTemplates[events.length % eventTemplates.length];
    events.push(tpl(rng.nextInt(5, historyYears), FACTION_NAMES[site.factionId], site.name));
  }

  // Summarize 4 factions
  const factionMeta: Array<{
    id: FactionIdValue;
    kind: WorldCiv['kind'];
    relation: WorldCiv['relation'];
  }> = [
    { id: FactionId.CRAGHOLD_LEAGUE, kind: 'cragkin', relation: 'allied' },
    { id: FactionId.BOUGHKIN_CONCLAVE, kind: 'boughkin', relation: 'trade' },
    { id: FactionId.SUNREACH_FREEHOLDS, kind: 'sunreach', relation: 'trade' },
    { id: FactionId.ASHFANG_HORDE, kind: 'ashfang', relation: 'hostile' },
  ];

  const factions: WorldCiv[] = factionMeta.map((fm) => {
    const ownedSites = sites.filter((s) => s.factionId === fm.id);
    const population = ownedSites.reduce((acc, s) => acc + s.population, 0);
    return {
      id: fm.id,
      name: FACTION_NAMES[fm.id],
      kind: fm.kind,
      population,
      siteCount: ownedSites.length,
      relation: fm.relation,
    };
  });

  return {
    seed: seed | 0,
    worldName: resolvedWorldName,
    historyYears,
    factions,
    sites,
    figures: figures.slice(0, 30),
    events: events.slice(0, 8),
  };
}
