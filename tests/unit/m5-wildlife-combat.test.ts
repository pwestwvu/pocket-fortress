import { describe, expect, it } from 'vitest';
import {
  BiomeId,
  ItemKind,
  LaborId,
  MAX_WILD_CAP,
  MaterialId,
  SkillId,
  StockpileCategory,
  TileShape,
} from '../../src/shared/constants';
import { Mulberry32 } from '../../src/shared/rng';
import { SimEngine } from '../../src/sim/engine';

describe('M5 Wildlife, Hunting, 8-Zone Combat & Infirmary Care', () => {
  it('spawns biome-aware wildlife up to MAX_WILD_CAP=20 deterministically and integrates crossbow hunting + butchering', () => {
    const e1 = new SimEngine(8101);
    const e2 = new SimEngine(8101);
    e1.initWorld(8101, 'fortress');
    e2.initWorld(8101, 'fortress');

    e1.wildlifeManager.setLocalBiomes([BiomeId.FOREST, BiomeId.GRASSLAND]);
    e2.wildlifeManager.setLocalBiomes([BiomeId.FOREST, BiomeId.GRASSLAND]);

    const z1 = e1.getSurfaceZ();
    const z2 = e2.getSurfaceZ();
    const rng1 = new Mulberry32(8101);
    const rng2 = new Mulberry32(8101);

    for (let i = 0; i < 25; i++) {
      e1.wildlifeManager.spawnNearEdge(e1.grid, z1, rng1);
      e2.wildlifeManager.spawnNearEdge(e2.grid, z2, rng2);
    }

    // Enforces MAX_WILD_CAP = 20 and seeded determinism
    expect(e1.wildlifeManager.getCount()).toBe(MAX_WILD_CAP);
    expect(e2.wildlifeManager.getCount()).toBe(MAX_WILD_CAP);
    expect(e1.wildlifeManager.getAnimals().map((a) => a.speciesId)).toEqual(
      e2.wildlifeManager.getAnimals().map((a) => a.speciesId)
    );

    // Clear and test crossbow hunting -> CORPSE -> Butcher's Block -> Bone output
    e1.wildlifeManager.clear();
    const prey = e1.wildlifeManager.spawnSpecies('bristlehare', 50, 48, z1);
    expect(prey).not.toBeNull();

    // Ensure hunter settler has HUNTING enabled, crossbow + bolts, and is nearby
    const settlers = (
      e1 as unknown as {
        entities: Array<{
          id: number;
          x: number;
          y: number;
          z: number;
          activeJobId?: number;
          skills?: Record<number, number>;
        }>;
      }
    ).entities;
    const hunter = settlers[0];
    hunter.x = 48;
    hunter.y = 48;
    hunter.z = z1;
    hunter.activeJobId = undefined;
    hunter.skills = { [SkillId.CROSSBOW_COMBAT]: 8, [SkillId.STALKING]: 5 };
    e1.handleCommand({
      type: 'SET_LABOR_LOCK',
      unitId: hunter.id,
      laborId: LaborId.HUNTING,
      lock: 'on',
    });
    e1.itemStore.spawnItem({
      kind: ItemKind.WEAPON,
      category: StockpileCategory.WEAPONS,
      materialId: MaterialId.IRONBARK_OAK,
      label: 'Wooden Crossbow',
      x: 48,
      y: 48,
      z: z1,
    });
    e1.itemStore.spawnItem({
      kind: ItemKind.AMMO,
      category: StockpileCategory.AMMO,
      materialId: MaterialId.IRONBARK_OAK,
      label: 'Wooden Bolt',
      x: 48,
      y: 48,
      z: z1,
      stackCount: 20,
    });

    e1.handleCommand({ type: 'STEP_TICKS', count: 30 });

    // Prey should be killed and drop ItemKind.CORPSE
    const corpses = e1.itemStore
      .getAllItems()
      .filter((it) => it.kind === ItemKind.CORPSE);
    expect(corpses.length).toBeGreaterThanOrEqual(1);

    // Place Butcher's Block and butcher the carcass -> produces Meat, Raw Hide, and Bone
    for (let dy = 0; dy < 3; dy++) {
      for (let dx = 0; dx < 3; dx++) {
        e1.grid.shape[e1.grid.index(44 + dx, 44 + dy, z1)] = TileShape.FLOOR;
      }
    }
    e1.itemStore.spawnItem({
      kind: ItemKind.LOG,
      materialId: MaterialId.IRONBARK_OAK,
      label: 'Timber Log',
      x: 45,
      y: 45,
      z: z1,
    });
    e1.handleCommand({
      type: 'PLACE_BUILDING',
      kind: 'butcher',
      category: 'workshop',
      x: 44,
      y: 44,
      z: z1,
    });
    const butcherWs = e1.workshopManager.getWorkshops().find((w) => w.kind === 'butcher')!;
    expect(butcherWs).toBeDefined();
    e1.handleCommand({
      type: 'QUEUE_WORKSHOP_ORDER',
      workshopId: butcherWs.id,
      recipeId: 'butcher_carcass',
    });
    e1.handleCommand({ type: 'STEP_TICKS', count: 80 });

    const bones = e1.itemStore
      .getAllItems()
      .filter((it) => it.label.toLowerCase().includes('bone'));
    expect(bones.length).toBeGreaterThanOrEqual(1);
  });

  it('resolves 8-zone combat, wounds, blood loss death + SETTLER_DIED auto-pause, rolling combatLog, and infirmary care', () => {
    const engine = new SimEngine(8202);
    engine.initWorld(8202, 'fortress');
    const z = engine.getSurfaceZ();
    const rng = new Mulberry32(8202);

    const settlers = (
      engine as unknown as {
        entities: Array<{
          id: number;
          name: string;
          x: number;
          y: number;
          z: number;
          hpPct: number;
          skills?: Record<number, number>;
        }>;
      }
    ).entities;
    const victim = settlers[0];
    const medic = settlers[1];

    // Create Infirmary zone
    for (let dy = 0; dy < 3; dy++) {
      for (let dx = 0; dx < 3; dx++) {
        engine.grid.shape[engine.grid.index(52 + dx, 52 + dy, z)] = TileShape.FLOOR;
      }
    }
    engine.handleCommand({
      type: 'CREATE_ZONE',
      kind: 'infirmary',
      rect: { x0: 52, y0: 52, x1: 54, y1: 54 },
      z,
    });
    engine.handleCommand({
      type: 'SET_LABOR_LOCK',
      unitId: medic.id,
      laborId: LaborId.MEDICINE,
      lock: 'on',
    });

    // Spawn medical supplies
    engine.itemStore.spawnItem({
      kind: ItemKind.THREAD,
      materialId: MaterialId.IRONBARK_OAK,
      label: 'Spool of Thread',
      x: 52,
      y: 52,
      z,
      stackCount: 5,
    });
    engine.itemStore.spawnItem({
      kind: ItemKind.CLOTH,
      materialId: MaterialId.IRONBARK_OAK,
      label: 'Woven Cloth',
      x: 52,
      y: 52,
      z,
      stackCount: 5,
    });

    // Apply slash wound via CombatManager and verify rolling combatLog (max 40)
    for (let i = 0; i < 45; i++) {
      engine.combatManager.resolveAttack(
        {
          id: 9999,
          name: 'Cinderwolf',
          x: victim.x,
          y: victim.y,
          z: victim.z,
          hpPct: 100,
          weaponName: 'Fangs',
          baseDamage: 4,
          damageType: 'slash',
        },
        {
          id: victim.id,
          name: victim.name,
          x: victim.x,
          y: victim.y,
          z: victim.z,
          hpPct: victim.hpPct,
          isSettler: true,
        },
        i + 1,
        rng
      );
    }

    const snap = engine.flushFrameDelta(true).snapshot!;
    expect(snap.combatLog).toBeDefined();
    expect(snap.combatLog!.length).toBeLessThanOrEqual(40);
    expect(snap.combatLog!.length).toBeGreaterThan(0);

    // Step ticks so medic rescues victim to infirmary and treats wounds
    engine.handleCommand({ type: 'STEP_TICKS', count: 30 });
    const victimState = engine.combatManager.getUnitState(victim.id);
    expect(victimState.rescuedToInfirmary).toBe(true);
    expect(victimState.wounds.some((w) => w.treated)).toBe(true);

    // Test blood loss -> 0 triggers SETTLER_DIED auto-pause
    const doomed = settlers[2];
    const doomedState = engine.combatManager.getUnitState(doomed.id);
    doomedState.bloodVolume = 2;
    doomedState.wounds.push({
      id: 999,
      zone: 'torso',
      kind: 'bleed',
      severity: 80,
      treated: false,
      sutured: false,
      splinted: true,
      bandaged: false,
      bleedRate: 10,
      healTicksRemaining: 500,
    });
    engine.handleCommand({ type: 'STEP_TICKS', count: 10 });
    const afterDeath = engine.flushFrameDelta(true).snapshot!;
    expect(afterDeath.paused).toBe(true);
    expect(afterDeath.autoPauseModal?.hook).toBe('SETTLER_DIED');
  });
});
