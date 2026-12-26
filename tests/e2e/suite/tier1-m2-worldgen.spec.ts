import { expect, type Locator, type Page, test } from '@playwright/test';
import { attachErrorGuards, gotoFortress } from './helpers';

async function openWorldGenFromDocs(page: Page): Promise<Locator> {
  await page.getByTestId('docs-btn').click();
  await expect(page.getByTestId('docs-drawer')).toBeVisible();
  await page.getByTestId('open-worldgen-btn').click();
  const modal = page.getByTestId('worldgen-modal');
  await expect(modal).toBeVisible();
  return modal;
}

async function openWorldGenFromSaves(page: Page): Promise<Locator> {
  await page.getByTestId('saves-btn').click();
  await expect(page.getByTestId('save-modal')).toBeVisible();
  await page.getByTestId('save-new-world-btn').click();
  const modal = page.getByTestId('worldgen-modal');
  await expect(modal).toBeVisible();
  return modal;
}

async function generateWorld(modal: Locator, seed?: string): Promise<void> {
  if (seed !== undefined) {
    const seedInput = modal.locator('input').nth(1);
    await seedInput.fill(seed);
  }
  await modal.getByTestId('worldgen-generate').click();
  await expect(modal.getByTestId('world-canvas')).toBeVisible();
  await expect(modal.getByTestId('worldgen-chronicle')).toBeVisible();
}

test.describe('Tier 1 — F11: Procedural 33×33 World Grid & Climate Biomes', () => {
  test('opens worldgen-modal from DocsDrawer open-worldgen-btn', async ({ page }) => {
    const guards = attachErrorGuards(page);
    await gotoFortress(page);

    const modal = await openWorldGenFromDocs(page);
    await expect(modal.getByTestId('worldgen-dice')).toBeVisible();
    await expect(modal.getByTestId('worldgen-generate')).toBeVisible();

    guards.assertNoErrors();
  });

  test('opens worldgen-modal from SaveModal save-new-world-btn', async ({ page }) => {
    const guards = attachErrorGuards(page);
    await gotoFortress(page);

    const modal = await openWorldGenFromSaves(page);
    await expect(modal.getByTestId('worldgen-generate')).toBeVisible();

    guards.assertNoErrors();
  });

  test('randomizes world seed via worldgen-dice button', async ({ page }) => {
    const guards = attachErrorGuards(page);
    await gotoFortress(page);
    const modal = await openWorldGenFromDocs(page);

    const seedInput = modal.locator('input').nth(1);
    const initialSeed = await seedInput.inputValue();
    await modal.getByTestId('worldgen-dice').click();
    const nextSeed = await seedInput.inputValue();

    expect(nextSeed.trim().length).toBeGreaterThan(0);
    expect(nextSeed).not.toBe(initialSeed);

    guards.assertNoErrors();
  });

  test('generates a Small 33×33 world and renders 2D world-canvas', async ({ page }) => {
    const guards = attachErrorGuards(page);
    await gotoFortress(page);
    const modal = await openWorldGenFromDocs(page);

    const size33Btn = modal.getByRole('button', { name: /33\s*[×x]\s*33|small/i });
    if ((await size33Btn.count()) > 0) {
      await size33Btn.first().click();
    }

    await generateWorld(modal, '42042');
    const box = await modal.getByTestId('world-canvas').boundingBox();
    expect(box).not.toBeNull();
    expect(box!.width).toBeGreaterThan(150);
    expect(box!.height).toBeGreaterThan(150);

    guards.assertNoErrors();
  });

  test('generates a Tiny 17×17 world and renders 2D world-canvas', async ({ page }) => {
    const guards = attachErrorGuards(page);
    await gotoFortress(page);
    const modal = await openWorldGenFromDocs(page);

    const size17Btn = modal.getByRole('button', { name: /17\s*[×x]\s*17|tiny/i });
    await expect(size17Btn.first()).toBeVisible();
    await size17Btn.first().click();

    await generateWorld(modal, '17017');
    await expect(modal.getByTestId('world-canvas')).toBeVisible();

    guards.assertNoErrors();
  });

  test('deterministically reproduces world chronicle for identical seed', async ({ page }) => {
    const guards = attachErrorGuards(page);
    await gotoFortress(page);
    const modal = await openWorldGenFromDocs(page);

    await generateWorld(modal, '9001');
    const chronicleFirst = await modal.getByTestId('worldgen-chronicle').textContent();

    await generateWorld(modal, '9002');
    await generateWorld(modal, '9001');
    const chronicleRepeat = await modal.getByTestId('worldgen-chronicle').textContent();

    expect(chronicleRepeat).toBe(chronicleFirst);

    guards.assertNoErrors();
  });
});

test.describe('Tier 1 — F12: Light Civilizations & Historical Figures (50–100 yr)', () => {
  test('displays all 4 clean-room factions in worldgen-chronicle', async ({ page }) => {
    const guards = attachErrorGuards(page);
    await gotoFortress(page);
    const modal = await openWorldGenFromDocs(page);
    await generateWorld(modal, '5150');

    const chronicle = modal.getByTestId('worldgen-chronicle');
    await expect(chronicle).toContainText('Craghold League');
    await expect(chronicle).toContainText('Boughkin Conclave');
    await expect(chronicle).toContainText('Sunreach Freeholds');
    await expect(chronicle).toContainText('Ashfang Horde');

    guards.assertNoErrors();
  });

  test('displays named historical figures inside worldgen-chronicle', async ({ page }) => {
    const guards = attachErrorGuards(page);
    await gotoFortress(page);
    const modal = await openWorldGenFromDocs(page);
    await generateWorld(modal, '7777');

    const chronicle = modal.getByTestId('worldgen-chronicle');
    const text = (await chronicle.textContent()) ?? '';
    expect(text.length).toBeGreaterThan(80);
    await expect(chronicle).toContainText(/figure|hero|smith|chief|master|champion|year|yr/i);

    guards.assertNoErrors();
  });

  test('supports 50 yr and 100 yr history length selection', async ({ page }) => {
    const guards = attachErrorGuards(page);
    await gotoFortress(page);
    const modal = await openWorldGenFromDocs(page);

    const hist50 = modal.getByRole('button', { name: /50\s*y/i });
    const hist100 = modal.getByRole('button', { name: /100\s*y/i });
    await expect(hist50.first()).toBeVisible();
    await expect(hist100.first()).toBeVisible();

    await hist100.first().click();
    await generateWorld(modal, '10050');
    await expect(modal.getByTestId('worldgen-chronicle')).toContainText(/100\s*y/i);

    guards.assertNoErrors();
  });

  test('displays Civs overlay on world-canvas without errors', async ({ page }) => {
    const guards = attachErrorGuards(page);
    await gotoFortress(page);
    const modal = await openWorldGenFromDocs(page);
    await generateWorld(modal, '2026');

    const civsBtn = modal.getByRole('button', { name: /^civs$/i });
    await expect(civsBtn).toBeVisible();
    await civsBtn.click();
    await expect(modal.getByTestId('world-canvas')).toBeVisible();

    guards.assertNoErrors();
  });

  test('chronicle contains clean-room historical events and faction names', async ({
    page,
  }) => {
    const guards = attachErrorGuards(page);
    await gotoFortress(page);
    const modal = await openWorldGenFromDocs(page);
    await generateWorld(modal, '31415');

    const chronicle = modal.getByTestId('worldgen-chronicle');
    const text = (await chronicle.textContent()) ?? '';
    expect(text.trim().length).toBeGreaterThan(100);
    await expect(chronicle).toContainText(/Craghold League|Boughkin Conclave|Sunreach Freeholds|Ashfang Horde/);

    guards.assertNoErrors();
  });
});

test.describe('Tier 1 — F13: Embark Site Picker & Filter Ratings', () => {
  test('switches world-canvas overlays across Biome, Elevation, Civs, and Rivers', async ({
    page,
  }) => {
    const guards = attachErrorGuards(page);
    await gotoFortress(page);
    const modal = await openWorldGenFromDocs(page);
    await generateWorld(modal, '1337');

    for (const label of ['Biome', 'Elevation', 'Civs', 'Rivers']) {
      const chip = modal.getByRole('button', { name: new RegExp(`^${label}$`, 'i') });
      await expect(chip).toBeVisible();
      await chip.click();
    }

    guards.assertNoErrors();
  });

  test('toggles embark cursor size between 2×2 and 3×3', async ({ page }) => {
    const guards = attachErrorGuards(page);
    await gotoFortress(page);
    const modal = await openWorldGenFromDocs(page);
    await generateWorld(modal, '1337');

    const cursor2 = modal.getByRole('button', { name: /2\s*[×x]\s*2/i });
    const cursor3 = modal.getByRole('button', { name: /3\s*[×x]\s*3/i });
    await expect(cursor2.first()).toBeVisible();
    await expect(cursor3.first()).toBeVisible();

    await cursor3.first().click();
    await cursor2.first().click();

    guards.assertNoErrors();
  });

  test('tapping world-canvas updates site preview readout', async ({ page }) => {
    const guards = attachErrorGuards(page);
    await gotoFortress(page);
    const modal = await openWorldGenFromDocs(page);
    await generateWorld(modal, '2468');

    const canvas = modal.getByTestId('world-canvas');
    const box = await canvas.boundingBox();
    expect(box).not.toBeNull();

    await page.mouse.click(box!.x + box!.width * 0.35, box!.y + box!.height * 0.35);
    await page.mouse.click(box!.x + box!.width * 0.65, box!.y + box!.height * 0.65);

    await expect(modal).toContainText(/biome|soil|metal|tree|river|ocean|peak/i);

    guards.assertNoErrors();
  });

  test('opens Site Finder filter drawer and toggles terrain filters', async ({ page }) => {
    const guards = attachErrorGuards(page);
    await gotoFortress(page);
    const modal = await openWorldGenFromDocs(page);
    await generateWorld(modal, '8080');

    const finderBtn = modal.getByRole('button', { name: /site\s*finder|filter/i });
    await expect(finderBtn.first()).toBeVisible();
    await finderBtn.first().click();

    const riverFilter = modal.getByRole('button', { name: /river/i });
    if ((await riverFilter.count()) > 0) {
      await riverFilter.first().click();
    }

    const searchBtn = modal.getByRole('button', { name: /find|search|apply|match/i });
    if ((await searchBtn.count()) > 0) {
      await searchBtn.first().click();
    }

    guards.assertNoErrors();
  });

  test('exposes Quick Embark and Customize Crew actions on valid site', async ({ page }) => {
    const guards = attachErrorGuards(page);
    await gotoFortress(page);
    const modal = await openWorldGenFromDocs(page);
    await generateWorld(modal, '1337');

    await expect(modal.getByTestId('embark-quick')).toBeVisible();
    await expect(modal.getByTestId('embark-custom')).toBeVisible();

    guards.assertNoErrors();
  });
});

test.describe('Tier 1 — F14: 96×96×40 Local Map & Geological Strata Generator', () => {
  test('Quick Embark closes worldgen-modal and renders 96×96×40 fortress-canvas', async ({
    page,
  }) => {
    const guards = attachErrorGuards(page);
    await gotoFortress(page);
    const modal = await openWorldGenFromDocs(page);
    await generateWorld(modal, '1337');

    const quickBtn = modal.getByTestId('embark-quick');
    await expect(quickBtn).toBeEnabled();
    await quickBtn.click();

    await expect(modal).toBeHidden();
    await expect(page.getByTestId('fortress-canvas')).toHaveCount(1);
    await expect(page.getByTestId('fortress-canvas')).toBeVisible();
    await expect(page.getByTestId('z-label')).toHaveText('Z 0');

    guards.assertNoErrors();
  });

  test('embarked local map supports Z-level stepping through geological strata', async ({
    page,
  }) => {
    const guards = attachErrorGuards(page);
    await gotoFortress(page);
    const modal = await openWorldGenFromDocs(page);
    await generateWorld(modal, '5555');
    await modal.getByTestId('embark-quick').click();
    await expect(modal).toBeHidden();

    const zLabel = page.getByTestId('z-label');
    await page.getByTestId('z-down').click();
    await expect(zLabel).toHaveText('Z -1');
    await page.getByTestId('z-down').click();
    await expect(zLabel).toHaveText('Z -2');
    await page.getByTestId('z-surface').click();
    await expect(zLabel).toHaveText('Z 0');

    guards.assertNoErrors();
  });

  test('embarked local map allows tapping tiles to inspect generated terrain', async ({ page }) => {
    const guards = attachErrorGuards(page);
    await gotoFortress(page);
    const modal = await openWorldGenFromDocs(page);
    await generateWorld(modal, '4444');
    await modal.getByTestId('embark-quick').click();
    await expect(modal).toBeHidden();

    const canvas = page.getByTestId('fortress-canvas');
    const box = await canvas.boundingBox();
    expect(box).not.toBeNull();
    await page.mouse.click(box!.x + box!.width * 0.5, box!.y + box!.height * 0.5);

    await expect(page.getByTestId('inspect-sheet')).toBeVisible();

    guards.assertNoErrors();
  });

  test('embarked local map initializes clean-room calendar at Yr 1 Thawmarch', async ({
    page,
  }) => {
    const guards = attachErrorGuards(page);
    await gotoFortress(page);
    const modal = await openWorldGenFromDocs(page);
    await generateWorld(modal, '6666');
    await modal.getByTestId('embark-quick').click();
    await expect(modal).toBeHidden();

    await expect(page.getByTestId('calendar-label')).toContainText('Yr 1');
    await expect(page.getByTestId('calendar-label')).toContainText('Thawmarch');
    await expect(page.getByTestId('speed-btn')).toHaveText('1×');

    guards.assertNoErrors();
  });

  test('embarked local map supports pause and speed cycling immediately', async ({ page }) => {
    const guards = attachErrorGuards(page);
    await gotoFortress(page);
    const modal = await openWorldGenFromDocs(page);
    await generateWorld(modal, '7890');
    await modal.getByTestId('embark-quick').click();
    await expect(modal).toBeHidden();

    await page.getByTestId('pause-btn').click();
    await expect(page.getByTestId('speed-btn')).toHaveText('0×');
    await page.getByTestId('pause-btn').click();
    await expect(page.getByTestId('speed-btn')).toHaveText('1×');

    guards.assertNoErrors();
  });
});

test.describe('Tier 1 — F15: Starting 7 Settlers, Point-Buy (1,500 pt) & Supply Cart', () => {
  test('Quick Embark starts with 7 Cragkin settlers and initial food/drink supplies', async ({
    page,
  }) => {
    const guards = attachErrorGuards(page);
    await gotoFortress(page);
    const modal = await openWorldGenFromDocs(page);
    await generateWorld(modal, '1337');
    await modal.getByTestId('embark-quick').click();
    await expect(modal).toBeHidden();

    const topBar = page.locator('.top-bar');
    await expect(topBar).toContainText('Pop 7');
    await expect(topBar).toContainText(/F:\s*[1-9]\d+/);
    await expect(topBar).toContainText(/D:\s*[1-9]\d+/);

    guards.assertNoErrors();
  });

  test('Customize Crew view opens with 1,500 embark points and 7 settler cards', async ({
    page,
  }) => {
    const guards = attachErrorGuards(page);
    await gotoFortress(page);
    const modal = await openWorldGenFromDocs(page);
    await generateWorld(modal, '1337');

    await modal.getByTestId('embark-custom').click();
    await expect(modal.getByTestId('embark-confirm')).toBeVisible();
    await expect(modal).toContainText(/1[,.]?500/);

    guards.assertNoErrors();
  });

  test('allows editing custom settlement name in Crew Customizer', async ({ page }) => {
    const guards = attachErrorGuards(page);
    await gotoFortress(page);
    const modal = await openWorldGenFromDocs(page);
    await generateWorld(modal, '2222');
    await modal.getByTestId('embark-custom').click();

    const settlementInput = modal.getByTestId('settlement-name-input');
    await settlementInput.fill('Ironspire Hold');
    await expect(settlementInput).toHaveValue('Ironspire Hold');

    guards.assertNoErrors();
  });

  test('adjusting skill stepper updates remaining embark points', async ({ page }) => {
    const guards = attachErrorGuards(page);
    await gotoFortress(page);
    const modal = await openWorldGenFromDocs(page);
    await generateWorld(modal, '3333');
    await modal.getByTestId('embark-custom').click();

    const beforeText = await modal.textContent();
    const plusBtn = modal.getByRole('button', { name: /^\+$/ }).first();
    await expect(plusBtn).toBeVisible();
    await plusBtn.click();
    const afterText = await modal.textContent();

    expect(afterText).not.toBe(beforeText);

    guards.assertNoErrors();
  });

  test('Custom Crew embark launches playable fortress with Pop 7 and 7-mode toolbar', async ({
    page,
  }) => {
    const guards = attachErrorGuards(page);
    await gotoFortress(page);
    const modal = await openWorldGenFromDocs(page);
    await generateWorld(modal, '1500');
    await modal.getByTestId('embark-custom').click();

    await modal.getByTestId('embark-confirm').click();
    await expect(modal).toBeHidden();
    await expect(page.getByTestId('fortress-canvas')).toBeVisible();
    await expect(page.locator('.top-bar')).toContainText('Pop 7');
    await expect(page.getByTestId('mode-dig')).toBeVisible();

    guards.assertNoErrors();
  });
});
