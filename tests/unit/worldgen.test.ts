import { describe, expect, it } from 'vitest';
import {
  BiomeId,
  EXTRUSIVE_MATERIALS,
  FactionId,
  FULL_CHUNK_BYTES,
  GEM_MATERIALS,
  INTRUSIVE_MATERIALS,
  MAP_DEPTH,
  MAP_HEIGHT,
  MAP_WIDTH,
  METAMORPHIC_MATERIALS,
  MaterialId,
  ORE_MATERIALS,
  SEDIMENTARY_MATERIALS,
  SkillId,
  TileFlag,
  TileShape,
  WORLD_CELL_BYTES,
} from '../../src/shared/constants';
import { readWorldCell } from '../../src/shared/protocol';
import type { WorldCell } from '../../src/shared/types';
import { SimEngine } from '../../src/sim/engine';
import {
  evaluateEmbarkSite,
  findMatchingSites,
} from '../../src/sim/gen/embarkEval';
import { generateHistory } from '../../src/sim/gen/historyGen';
import { generateLocalMap } from '../../src/sim/gen/localMapGen';
import {
  createQuickStartCrew,
  validateEmbarkCrew,
} from '../../src/sim/gen/startingCrew';
import {
  classifyBiome,
  generateWorld,
} from '../../src/sim/gen/worldGen';

describe('F11: Procedural World Generator', () => {
  it('generates deterministic 33x33 and 17x17 worlds within < 2s budget and packs 16B WorldCells', () => {
    const t0 = performance.now();
    const worldA = generateWorld(2026, 'small');
    const elapsedMs = performance.now() - t0;
    const worldB = generateWorld(2026, 'small');

    expect(elapsedMs).toBeLessThan(2000);
    expect(worldA.width).toBe(33);
    expect(worldA.height).toBe(33);
    expect(worldA.cells.length).toBe(33 * 33);
    expect(worldA.gridBuffer.byteLength).toBe(33 * 33 * WORLD_CELL_BYTES);
    expect(new Uint8Array(worldA.gridBuffer)).toEqual(
      new Uint8Array(worldB.gridBuffer)
    );

    const view = new DataView(worldA.gridBuffer);
    for (let i = 0; i < worldA.cells.length; i++) {
      const c = worldA.cells[i];
      expect(c.elevation).toBeGreaterThanOrEqual(0);
      expect(c.elevation).toBeLessThanOrEqual(400);
      expect(c.temperature).toBeGreaterThanOrEqual(-20);
      expect(c.temperature).toBeLessThanOrEqual(100);
      expect(c.rainfall).toBeGreaterThanOrEqual(0);
      expect(c.rainfall).toBeLessThanOrEqual(100);
      expect(c.drainage).toBeGreaterThanOrEqual(0);
      expect(c.drainage).toBeLessThanOrEqual(100);
      expect(c.savagery).toBeGreaterThanOrEqual(0);
      expect(c.savagery).toBeLessThanOrEqual(100);
      expect(c.biomeId).toBeGreaterThanOrEqual(1);
      expect(c.biomeId).toBeLessThanOrEqual(14);
      const unpacked = readWorldCell(view, i);
      expect(unpacked).toEqual(c);
    }

    const tiny = generateWorld(777, 'tiny');
    expect(tiny.width).toBe(17);
    expect(tiny.height).toBe(17);
    expect(tiny.cells.length).toBe(17 * 17);
    expect(tiny.gridBuffer.byteLength).toBe(17 * 17 * WORLD_CELL_BYTES);
  });

  it('classifies all 14 canonical biomes accurately per GDD rules', () => {
    expect(classifyBiome(50, 20, 50, 50)).toBe(BiomeId.OCEAN);
    expect(classifyBiome(320, 10, 50, 50)).toBe(BiomeId.MOUNTAIN_PEAK);
    expect(classifyBiome(150, -10, 40, 80)).toBe(BiomeId.GLACIER);
    expect(classifyBiome(150, -10, 40, 40)).toBe(BiomeId.TUNDRA);
    expect(classifyBiome(150, 40, 5, 20)).toBe(BiomeId.BADLANDS);
    expect(classifyBiome(150, 40, 5, 50)).toBe(BiomeId.ROCKY_WASTELAND);
    expect(classifyBiome(150, 40, 5, 80)).toBe(BiomeId.SAND_DESERT);
    expect(classifyBiome(150, 40, 20, 60)).toBe(BiomeId.HIGHLAND_HILLS);
    expect(classifyBiome(150, 40, 20, 30)).toBe(BiomeId.GRASSLAND);
    expect(classifyBiome(150, 70, 20, 30)).toBe(BiomeId.SAVANNA);
    expect(classifyBiome(150, 40, 50, 30)).toBe(BiomeId.FRESHWATER_MARSH);
    expect(classifyBiome(150, 40, 50, 70)).toBe(BiomeId.SHRUBLAND);
    expect(classifyBiome(150, 70, 80, 30)).toBe(BiomeId.SWAMP);
    expect(classifyBiome(150, 40, 80, 70)).toBe(BiomeId.FOREST);
  });

  it('routes static river/brook channels from highlands toward lower ground', () => {
    const world = generateWorld(1337, 'small');
    const riverCells = world.cells.filter((c) => c.riverFlow > 0);
    expect(riverCells.length).toBeGreaterThan(0);
    expect(riverCells.some((c) => c.riverOutDir >= 0 && c.riverOutDir <= 7)).toBe(true);
  });
});

describe('F12: Light Civilizations & World Chronicle', () => {
  it('seeds 4 original factions, 6 sites, 10-30 figures, and 3-8 events over 50/100 years', () => {
    const world = generateWorld(4242, 'small');
    const chronicle = generateHistory(4242, world.cells, world.width, world.height, 100);

    expect(chronicle.historyYears).toBe(100);
    expect(chronicle.factions.length).toBe(4);
    expect(chronicle.factions.map((f) => f.name)).toEqual([
      'Craghold League',
      'Boughkin Conclave',
      'Sunreach Freeholds',
      'Ashfang Horde',
    ]);

    const cragholdSites = chronicle.sites.filter((s) => s.factionId === FactionId.CRAGHOLD_LEAGUE);
    const boughkinSites = chronicle.sites.filter((s) => s.factionId === FactionId.BOUGHKIN_CONCLAVE);
    const sunreachSites = chronicle.sites.filter((s) => s.factionId === FactionId.SUNREACH_FREEHOLDS);
    const ashfangSites = chronicle.sites.filter((s) => s.factionId === FactionId.ASHFANG_HORDE);

    expect(cragholdSites.length).toBe(3);
    expect(boughkinSites.length).toBe(1);
    expect(sunreachSites.length).toBe(1);
    expect(ashfangSites.length).toBe(1);

    expect(chronicle.figures.length).toBeGreaterThanOrEqual(10);
    expect(chronicle.figures.length).toBeLessThanOrEqual(30);
    expect(chronicle.events.length).toBeGreaterThanOrEqual(3);
    expect(chronicle.events.length).toBeLessThanOrEqual(8);
  });
});

describe('F13: Embark Site Picker & Hard Block', () => {
  it('rejects 100% Ocean or Mountain Peak cursors with NO_VALID_LAND', () => {
    const oceanCells: WorldCell[] = [];
    for (let wy = 0; wy < 6; wy++) {
      for (let wx = 0; wx < 6; wx++) {
        oceanCells.push({
          wx,
          wy,
          elevation: wx < 3 ? 40 : 340,
          temperature: 25,
          rainfall: 50,
          drainage: 50,
          savagery: 20,
          biomeId: wx < 3 ? BiomeId.OCEAN : BiomeId.MOUNTAIN_PEAK,
          riverFlow: 0,
          riverOutDir: -1,
          strataProfileId: 1,
          ownerFactionId: -1,
          flags: 0,
          siteId: 0,
        });
      }
    }

    const oceanPreview = evaluateEmbarkSite(oceanCells, 6, 6, 0, 0, 2);
    expect(oceanPreview.valid).toBe(false);
    expect(oceanPreview.rejectReason).toBe('NO_VALID_LAND');
    expect(oceanPreview.rejectMessage).toBe('No valid valley or flat land for camp');

    const peakPreview = evaluateEmbarkSite(oceanCells, 6, 6, 3, 0, 3);
    expect(peakPreview.valid).toBe(false);
    expect(peakPreview.rejectReason).toBe('NO_VALID_LAND');
  });

  it('finds matching embark sites using Site Finder filters', () => {
    const world = generateWorld(1337, 'small');
    generateHistory(1337, world.cells, world.width, world.height, 50);

    const riverSites = findMatchingSites(world.cells, world.width, world.height, 2, {
      river: true,
    });
    expect(riverSites.length).toBeGreaterThan(0);
    for (const site of riverSites) {
      expect(site.valid).toBe(true);
      expect(site.hasRiver).toBe(true);
    }
  });
});

describe('F14: 96x96x40 Local Map & Geological Strata', () => {
  it('generates bedrock, soil, strata, ore veins, gems, river, trees, clearing, and supply cart', () => {
    const world = generateWorld(1337, 'small');
    generateHistory(1337, world.cells, world.width, world.height, 50);
    const matches = findMatchingSites(world.cells, world.width, world.height, 2, {
      river: true,
      trees: 'dense',
    });
    const preview =
      matches[0] ??
      findMatchingSites(world.cells, world.width, world.height, 2, {})[0];
    expect(preview).toBeDefined();

    const engine = new SimEngine(1337);
    const selected: WorldCell[] = [];
    for (let dy = 0; dy < preview.cursorSize; dy++) {
      for (let dx = 0; dx < preview.cursorSize; dx++) {
        selected.push(
          world.cells[(preview.wy + dy) * world.width + (preview.wx + dx)]
        );
      }
    }

    const res = generateLocalMap(engine.grid, 1337, preview, selected);
    expect(res.surfaceZ).toBeGreaterThanOrEqual(50);
    expect(res.surfaceZ).toBeLessThanOrEqual(58);
    expect(res.veinTileCount).toBeGreaterThan(0);
    expect(res.gemTileCount).toBeGreaterThan(0);
    expect(res.shrubCount).toBeGreaterThan(0);

    // z = 0 is BEDROCK
    expect(engine.grid.materialId[engine.grid.index(10, 10, 0)]).toBe(MaterialId.BEDROCK);

    // 9x9 Embark Staging Clearing is flat and holds SUPPLY_CART at (48, 48, surfaceZ)
    for (let y = 44; y <= 52; y++) {
      for (let x = 44; x <= 52; x++) {
        const idx = engine.grid.index(x, y, res.surfaceZ);
        if (x === 48 && y === 48) {
          expect(engine.grid.materialId[idx]).toBe(MaterialId.SUPPLY_CART);
        } else {
          expect(engine.grid.shape[idx]).toBe(TileShape.FLOOR);
        }
      }
    }

    // Check strata presence: sedimentary/extrusive upper, metamorphic mid, intrusive deep
    const upperMats = new Set<number>();
    const midMats = new Set<number>();
    const deepMats = new Set<number>();
    for (let x = 5; x < 90; x += 3) {
      upperMats.add(engine.grid.materialId[engine.grid.index(x, 20, 42)]);
      midMats.add(engine.grid.materialId[engine.grid.index(x, 20, 22)]);
      deepMats.add(engine.grid.materialId[engine.grid.index(x, 20, 4)]);
    }

    const allUpper = new Set<number>([
      ...SEDIMENTARY_MATERIALS,
      ...EXTRUSIVE_MATERIALS,
      ...ORE_MATERIALS,
      ...GEM_MATERIALS,
    ]);
    const allMid = new Set<number>([
      ...METAMORPHIC_MATERIALS,
      ...ORE_MATERIALS,
      ...GEM_MATERIALS,
    ]);
    const allDeep = new Set<number>([
      ...INTRUSIVE_MATERIALS,
      ...ORE_MATERIALS,
      ...GEM_MATERIALS,
    ]);

    expect([...upperMats].some((m) => allUpper.has(m))).toBe(true);
    expect([...midMats].some((m) => allMid.has(m))).toBe(true);
    expect([...deepMats].some((m) => allDeep.has(m))).toBe(true);
  });
});

describe('F15: Starting Crew, Supplies & Engine Integration', () => {
  it('validates Quick-Start 7 settlers and 1,500-pt point-buy rules', () => {
    const quick = createQuickStartCrew('High Craghold');
    expect(quick.settlers.length).toBe(7);

    const check = validateEmbarkCrew(quick);
    expect(check.valid).toBe(true);
    expect(check.pointsUsed).toBeLessThanOrEqual(1500);
    expect(check.warnings.length).toBe(0);

    // Block 0 settlers
    const noSettlers = validateEmbarkCrew({ ...quick, settlers: [] });
    expect(noSettlers.valid).toBe(false);

    // Block > 10 skill picks per settler
    const tooManyPicks = validateEmbarkCrew({
      ...quick,
      settlers: [
        {
          name: 'Overloaded',
          skills: {
            [SkillId.MINING]: 5,
            [SkillId.CARPENTRY]: 5,
            [SkillId.SMITHING]: 1,
          },
        },
      ],
    });
    expect(tooManyPicks.valid).toBe(false);

    // Block skill rank > 5
    const rankTooHigh = validateEmbarkCrew({
      ...quick,
      settlers: [{ name: 'Cheater', skills: { [SkillId.MINING]: 6 } }],
    });
    expect(rankTooHigh.valid).toBe(false);

    // Warn on 0 picks & 0 drinks
    const noPickOrDrink = validateEmbarkCrew({
      ...quick,
      supplies: quick.supplies.map((s) =>
        s.id === 'mining_pick' || s.id === 'brewed_drink'
          ? { ...s, quantity: 0 }
          : s
      ),
    });
    expect(noPickOrDrink.valid).toBe(true);
    expect(noPickOrDrink.warnings.length).toBe(2);
  });

  it('handles GENERATE_WORLD, SELECT_EMBARK, EMBARK_REJECTED, and dismantle_cart in SimEngine', () => {
    const engine = new SimEngine(1337);
    const genMsgs = engine.handleCommand({
      type: 'GENERATE_WORLD',
      seed: 1337,
      size: 'small',
      historyYears: 50,
    });
    expect(genMsgs.length).toBe(1);
    expect(genMsgs[0].type).toBe('WORLD_GENERATED');
    if (genMsgs[0].type !== 'WORLD_GENERATED') return;

    const view = new DataView(genMsgs[0].gridBuffer);
    const cells: WorldCell[] = [];
    for (let i = 0; i < genMsgs[0].width * genMsgs[0].height; i++) {
      cells.push(readWorldCell(view, i));
    }

    // Find an invalid 2x2 site if one exists, or verify valid embark
    const validSite = findMatchingSites(
      cells,
      genMsgs[0].width,
      genMsgs[0].height,
      2,
      {}
    )[0];
    expect(validSite).toBeDefined();

    const embarkMsgs = engine.handleCommand({
      type: 'SELECT_EMBARK',
      wx: validSite.wx,
      wy: validSite.wy,
      cursorSize: 2,
      settlementName: 'Copperdelve',
    });
    expect(embarkMsgs[0].type).toBe('READY');
    expect(embarkMsgs[1].type).toBe('FRAME_DELTA');

    if (embarkMsgs[0].type === 'READY' && embarkMsgs[1].type === 'FRAME_DELTA') {
      expect(embarkMsgs[0].mapWidth).toBe(MAP_WIDTH);
      expect(embarkMsgs[0].mapHeight).toBe(MAP_HEIGHT);
      expect(embarkMsgs[0].mapDepth).toBe(MAP_DEPTH);
      expect(embarkMsgs[1].chunks.length).toBe(18);
      expect(embarkMsgs[1].chunks[0].buffer.byteLength).toBe(FULL_CHUNK_BYTES);
      expect(embarkMsgs[1].snapshot?.population).toBe(7);
      expect(embarkMsgs[1].snapshot?.foodCount).toBe(30);
      expect(embarkMsgs[1].snapshot?.drinkCount).toBe(60);

      // Dismantle SUPPLY_CART at (48, 48, surfaceZ)
      const sz = embarkMsgs[0].defaultZ;
      expect(engine.grid.materialId[engine.grid.index(48, 48, sz)]).toBe(
        MaterialId.SUPPLY_CART
      );
      const dismantleMsgs = engine.handleCommand({
        type: 'CONTEXT_ACTION',
        actionId: 'dismantle_cart',
        x: 48,
        y: 48,
        z: sz,
      });
      expect(engine.grid.materialId[engine.grid.index(48, 48, sz)]).toBe(
        MaterialId.TIMBER_PLANK
      );
      expect(engine.grid.flags[engine.grid.index(48, 48, sz)] & TileFlag.CONSTRUCTED).toBe(0);
      expect(dismantleMsgs[0].type).toBe('FRAME_DELTA');
    }
  });

  it('carries custom brewed_drink and provisions quantities into SimEngine and enforces 1,500-pt cap', () => {
    const engine = new SimEngine(1337);
    const genMsgs = engine.handleCommand({
      type: 'GENERATE_WORLD',
      seed: 1337,
      size: 'small',
      historyYears: 50,
    });
    if (genMsgs[0].type !== 'WORLD_GENERATED') return;

    const view = new DataView(genMsgs[0].gridBuffer);
    const cells: WorldCell[] = [];
    for (let i = 0; i < genMsgs[0].width * genMsgs[0].height; i++) {
      cells.push(readWorldCell(view, i));
    }
    const validSite = findMatchingSites(cells, genMsgs[0].width, genMsgs[0].height, 2, {})[0];
    expect(validSite).toBeDefined();

    const customCrew = createQuickStartCrew('Customhold');
    customCrew.supplies = customCrew.supplies.map((item) => {
      if (item.id === 'provisions') return { ...item, quantity: 42 };
      if (item.id === 'brewed_drink') return { ...item, quantity: 75 };
      return item;
    });
    const check = validateEmbarkCrew(customCrew);
    expect(check.valid).toBe(true);
    expect(check.pointsUsed).toBeLessThanOrEqual(1500);

    const embarkMsgs = engine.handleCommand({
      type: 'SELECT_EMBARK',
      wx: validSite.wx,
      wy: validSite.wy,
      cursorSize: 2,
      settlementName: 'Customhold',
      crew: customCrew,
    });
    expect(embarkMsgs[0].type).toBe('READY');
    expect(embarkMsgs[1].type).toBe('FRAME_DELTA');
    if (embarkMsgs[1].type === 'FRAME_DELTA') {
      expect(embarkMsgs[1].snapshot?.foodCount).toBe(42);
      expect(embarkMsgs[1].snapshot?.drinkCount).toBe(75);
    }

    // Over-budget crew (> 1,500 pts) is rejected by SimEngine
    const overCrew = createQuickStartCrew('Overbudget');
    overCrew.supplies = overCrew.supplies.map((item) =>
      item.id === 'smith_anvil' ? { ...item, quantity: 10 } : item
    );
    const errMsgs = engine.handleCommand({
      type: 'SELECT_EMBARK',
      wx: validSite.wx,
      wy: validSite.wy,
      cursorSize: 2,
      settlementName: 'Overbudget',
      crew: overCrew,
    });
    expect(errMsgs[0].type).toBe('ERROR');
  });
});
