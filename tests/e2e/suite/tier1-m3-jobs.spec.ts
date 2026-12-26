import { expect, type Locator, type Page, test } from '@playwright/test';
import { attachErrorGuards, dragOnCanvas, gotoFortress } from './helpers';

const DIG_SUBTOOLS = [
  'mine',
  'channel',
  'ramp',
  'stair_up',
  'stair_down',
  'stair_up_down',
  'chop',
  'gather',
  'smooth',
  'engrave',
  'carve_slit',
  'forbid',
  'cancel',
] as const;

const STOCKPILE_SUBTOOLS = [
  'food',
  'wood',
  'stone',
  'ore',
  'goods',
  'refuse',
  'custom',
  'delete',
] as const;

async function selectSubtool(page: Page, id: string): Promise<Locator> {
  const btn = page.getByTestId(`subtool-${id}`);
  await btn.scrollIntoViewIfNeeded();
  await expect(btn).toBeVisible();
  await btn.click();
  return btn;
}

async function dragAndConfirm(
  page: Page,
  canvas: Locator,
  dx = 48,
  dy = 48,
): Promise<void> {
  const box = (await canvas.boundingBox())!;
  const cx = box.x + box.width * 0.5;
  const cy = box.y + box.height * 0.5;
  await dragOnCanvas(page, cx - dx / 2, cy - dy / 2, cx + dx / 2, cy + dy / 2, 6);

  const confirmBar = page.getByTestId('confirm-bar');
  await expect(confirmBar).toHaveClass(/open/);
  await page.getByTestId('confirm-apply').click();
  await expect(confirmBar).not.toHaveClass(/open/);
}

async function placeStockpileAndOpenModal(
  page: Page,
  canvas: Locator,
  subtool = 'food',
): Promise<Locator> {
  await page.getByTestId('pause-btn').click();
  await page.getByTestId('mode-stockpile').click();
  await selectSubtool(page, subtool);
  await dragAndConfirm(page, canvas, 64, 64);

  const modal = page.getByTestId('stockpile-modal');
  if (subtool === 'custom') {
    await expect(modal).toBeVisible();
    return modal;
  }
  if (await modal.isVisible().catch(() => false)) {
    return modal;
  }

  await page.getByTestId('mode-look').click();
  const box = (await canvas.boundingBox())!;
  const cx = box.x + box.width * 0.5;
  const cy = box.y + box.height * 0.5;

  const inspectStockpileBtn = page.getByTestId('inspect-stockpile-btn');
  const offsets: ReadonlyArray<[number, number]> = [
    [0, 0],
    [16, 0],
    [-16, 0],
    [0, 16],
    [0, -16],
  ];

  for (const [ox, oy] of offsets) {
    await page.mouse.click(cx + ox, cy + oy);
    if (await inspectStockpileBtn.isVisible().catch(() => false)) {
      break;
    }
  }

  await expect(page.getByTestId('inspect-sheet')).toHaveClass(/open/);
  await expect(inspectStockpileBtn).toBeVisible();
  await inspectStockpileBtn.click();

  await expect(modal).toBeVisible();
  return modal;
}

async function openLaborModal(page: Page): Promise<Locator> {
  await page.getByTestId('mode-orders').click();
  await selectSubtool(page, 'labors');
  const modal = page.getByTestId('labor-modal');
  await expect(modal).toBeVisible();
  return modal;
}

test.describe('Tier 1 — F16/F17: Dig Designations & Priority Cycler (1–7)', () => {
  test('displays all 13 documented dig sub-tools and priority cycler in Dig mode', async ({
    page,
  }) => {
    const guards = attachErrorGuards(page);
    await gotoFortress(page);

    await page.getByTestId('mode-dig').click();
    await expect(page.getByTestId('mode-dig')).toHaveAttribute('aria-pressed', 'true');

    for (const id of DIG_SUBTOOLS) {
      const btn = page.getByTestId(`subtool-${id}`);
      await btn.scrollIntoViewIfNeeded();
      await expect(btn, `subtool-${id} should be visible`).toBeVisible();
    }

    const priorityBtn = page.getByTestId('dig-priority-btn');
    await priorityBtn.scrollIntoViewIfNeeded();
    await expect(priorityBtn).toBeVisible();

    guards.assertNoErrors();
  });

  test('dig-priority-btn defaults to P4 and cycles sequentially through P1..P7', async ({
    page,
  }) => {
    const guards = attachErrorGuards(page);
    await gotoFortress(page);

    await page.getByTestId('mode-dig').click();
    const priorityBtn = page.getByTestId('dig-priority-btn');
    await priorityBtn.scrollIntoViewIfNeeded();
    await expect(priorityBtn).toContainText('P4');

    const expectedSequence = ['P5', 'P6', 'P7', 'P1', 'P2', 'P3', 'P4'];
    for (const expected of expectedSequence) {
      await priorityBtn.click();
      await expect(priorityBtn).toContainText(expected);
    }

    guards.assertNoErrors();
  });

  test('Mine designation drag-rectangle opens Confirm Bar and supports Apply and Cancel', async ({
    page,
  }) => {
    const guards = attachErrorGuards(page);
    const canvas = await gotoFortress(page);

    await page.getByTestId('mode-dig').click();
    await selectSubtool(page, 'mine');

    const box = (await canvas.boundingBox())!;
    const cx = box.x + box.width * 0.5;
    const cy = box.y + box.height * 0.5;

    await dragOnCanvas(page, cx - 24, cy - 24, cx + 24, cy + 24, 6);
    const confirmBar = page.getByTestId('confirm-bar');
    await expect(confirmBar).toHaveClass(/open/);
    await page.getByTestId('confirm-cancel').click();
    await expect(confirmBar).not.toHaveClass(/open/);

    await dragAndConfirm(page, canvas, 48, 48);

    guards.assertNoErrors();
  });

  test('Channel, Ramp, and Stair designations can be applied on subterranean Z-levels', async ({
    page,
  }) => {
    const guards = attachErrorGuards(page);
    const canvas = await gotoFortress(page);

    await page.getByTestId('z-down').click();
    await expect(page.getByTestId('z-label')).toHaveText('Z -1');

    await page.getByTestId('mode-dig').click();
    for (const subtool of ['channel', 'ramp', 'stair_up', 'stair_down', 'stair_up_down']) {
      await selectSubtool(page, subtool);
      await dragAndConfirm(page, canvas, 32, 32);
    }

    guards.assertNoErrors();
  });

  test('Chop, Gather, Smooth, Engrave, and Carve Slit designations apply cleanly', async ({
    page,
  }) => {
    const guards = attachErrorGuards(page);
    const canvas = await gotoFortress(page);

    await page.getByTestId('mode-dig').click();
    for (const subtool of ['chop', 'gather', 'smooth', 'engrave', 'carve_slit']) {
      await selectSubtool(page, subtool);
      await dragAndConfirm(page, canvas, 32, 32);
    }

    guards.assertNoErrors();
  });

  test('Forbid and Cancel designations apply over designated terrain without errors', async ({
    page,
  }) => {
    const guards = attachErrorGuards(page);
    const canvas = await gotoFortress(page);

    await page.getByTestId('z-down').click();
    await page.getByTestId('mode-dig').click();
    await selectSubtool(page, 'mine');
    await dragAndConfirm(page, canvas, 48, 48);

    await selectSubtool(page, 'forbid');
    await dragAndConfirm(page, canvas, 48, 48);

    await selectSubtool(page, 'cancel');
    await dragAndConfirm(page, canvas, 48, 48);

    guards.assertNoErrors();
  });
});

test.describe('Tier 1 — F18/F19/F20: Stockpile Placement & 13-Category Modal', () => {
  test('displays all 8 stockpile sub-tools when Stockpile mode is active', async ({ page }) => {
    const guards = attachErrorGuards(page);
    await gotoFortress(page);

    await page.getByTestId('mode-stockpile').click();
    await expect(page.getByTestId('mode-stockpile')).toHaveAttribute('aria-pressed', 'true');

    for (const id of STOCKPILE_SUBTOOLS) {
      const btn = page.getByTestId(`subtool-${id}`);
      await btn.scrollIntoViewIfNeeded();
      await expect(btn, `subtool-${id} should be visible`).toBeVisible();
    }

    guards.assertNoErrors();
  });

  test('places a Food stockpile via drag-rectangle and opens Stockpile Modal from Inspect Sheet', async ({
    page,
  }) => {
    const guards = attachErrorGuards(page);
    const canvas = await gotoFortress(page);

    const modal = await placeStockpileAndOpenModal(page, canvas, 'food');
    await expect(modal).toBeVisible();

    await page.getByTestId('stockpile-close-btn').click();
    await expect(modal).not.toBeVisible();

    guards.assertNoErrors();
  });

  test('Stockpile Modal exposes all 13 GDD categories, presets, and container controls', async ({
    page,
  }) => {
    const guards = attachErrorGuards(page);
    const canvas = await gotoFortress(page);

    const modal = await placeStockpileAndOpenModal(page, canvas, 'custom');

    const categories = modal.locator('[data-testid^="stockpile-cat-"]');
    await expect(categories).toHaveCount(13);

    await expect(modal.getByTestId('stockpile-all-btn')).toBeVisible();
    await expect(modal.getByTestId('stockpile-none-btn')).toBeVisible();
    await expect(modal.getByTestId('stockpile-casks-dec')).toBeVisible();
    await expect(modal.getByTestId('stockpile-casks-inc')).toBeVisible();
    await expect(modal.getByTestId('stockpile-crates-dec')).toBeVisible();
    await expect(modal.getByTestId('stockpile-crates-inc')).toBeVisible();
    await expect(modal.getByTestId('stockpile-anywhere-toggle')).toBeVisible();
    await expect(modal.getByTestId('stockpile-delete-btn')).toBeVisible();

    guards.assertNoErrors();
  });

  test('toggling individual stockpile categories and allow-anywhere toggle updates state', async ({
    page,
  }) => {
    const guards = attachErrorGuards(page);
    const canvas = await gotoFortress(page);

    const modal = await placeStockpileAndOpenModal(page, canvas, 'stone');
    const firstCat = modal.locator('[data-testid^="stockpile-cat-"]').first();
    await firstCat.scrollIntoViewIfNeeded();

    const beforePressed = await firstCat.getAttribute('aria-pressed');
    await firstCat.click();
    const afterPressed = await firstCat.getAttribute('aria-pressed');
    if (beforePressed !== null) {
      expect(afterPressed).not.toBe(beforePressed);
    }

    const anywhereBtn = modal.getByTestId('stockpile-anywhere-toggle');
    await anywhereBtn.scrollIntoViewIfNeeded();
    const beforeAnywhere = await anywhereBtn.getAttribute('aria-pressed');
    await anywhereBtn.click();
    const afterAnywhere = await anywhereBtn.getAttribute('aria-pressed');
    if (beforeAnywhere !== null) {
      expect(afterAnywhere).not.toBe(beforeAnywhere);
    }

    guards.assertNoErrors();
  });

  test('Cask and Crate max container steppers increment and decrement cleanly', async ({
    page,
  }) => {
    const guards = attachErrorGuards(page);
    const canvas = await gotoFortress(page);

    const modal = await placeStockpileAndOpenModal(page, canvas, 'goods');

    const casksInc = modal.getByTestId('stockpile-casks-inc');
    const casksDec = modal.getByTestId('stockpile-casks-dec');
    const cratesInc = modal.getByTestId('stockpile-crates-inc');
    const cratesDec = modal.getByTestId('stockpile-crates-dec');

    await casksInc.scrollIntoViewIfNeeded();
    await casksInc.click();
    await casksInc.click();
    await casksDec.click();

    await cratesInc.scrollIntoViewIfNeeded();
    await cratesInc.click();
    await cratesDec.click();

    await expect(modal).toBeVisible();
    guards.assertNoErrors();
  });

  test('stockpile-delete-btn removes the stockpile and dismisses Stockpile Modal', async ({
    page,
  }) => {
    const guards = attachErrorGuards(page);
    const canvas = await gotoFortress(page);

    const modal = await placeStockpileAndOpenModal(page, canvas, 'refuse');
    const deleteBtn = modal.getByTestId('stockpile-delete-btn');
    await deleteBtn.scrollIntoViewIfNeeded();
    await deleteBtn.click();

    await expect(modal).not.toBeVisible();
    guards.assertNoErrors();
  });
});

test.describe('Tier 1 — F21: Auto-Labor Heuristic & Settler × Labor Grid', () => {
  test('opens Labor Modal from Orders -> Labors with 7 starting Cragkin settlers', async ({
    page,
  }) => {
    const guards = attachErrorGuards(page);
    await gotoFortress(page);

    const modal = await openLaborModal(page);
    await expect(modal.getByTestId('auto-labor-toggle')).toBeVisible();
    await expect(modal.getByTestId('labor-close-btn')).toBeVisible();

    const presetButtons = modal.locator('[data-testid^="labor-preset-"]');
    const count = await presetButtons.count();
    expect(count).toBeGreaterThanOrEqual(7);

    const cells = modal.locator('[data-testid^="labor-cell-"]');
    expect(await cells.count()).toBeGreaterThanOrEqual(7 * 18);

    guards.assertNoErrors();
  });

  test('opens Labor Modal from Inspect Sheet inspect-labors-btn and closes via labor-close-btn', async ({
    page,
  }) => {
    const guards = attachErrorGuards(page);
    const canvas = await gotoFortress(page);

    await page.getByTestId('pause-btn').click();
    await page.getByTestId('z-surface').click();
    await expect(page.getByTestId('z-label')).toHaveText('Z 0');
    await page.waitForTimeout(250);

    await page.getByTestId('mode-look').click();
    const box = (await canvas.boundingBox())!;
    const cx = box.x + box.width * 0.5;
    const cy = box.y + box.height * 0.5;

    const inspectSheet = page.getByTestId('inspect-sheet');
    const inspectLaborsBtn = page.getByTestId('inspect-labors-btn');
    const inspectCloseBtn = page.getByTestId('inspect-close');
    const offsets: ReadonlyArray<[number, number]> = [
      [0, 0],
      [-32, 0],
      [0, -64],
      [0, 64],
      [-64, -32],
      [64, -32],
      [-64, 32],
      [64, 32],
      [16, 0],
      [-16, 0],
      [0, 16],
      [0, -16],
      [16, 16],
      [-16, -16],
      [16, -16],
      [-16, 16],
      [32, 0],
      [0, 32],
      [0, -32],
      [32, 32],
      [-32, -32],
      [32, -32],
      [-32, 32],
      [48, 0],
      [-48, 0],
      [0, 48],
      [0, -48],
      [48, 48],
      [-48, -48],
      [48, -48],
      [-48, 48],
      [64, 0],
      [-64, 0],
      [64, 64],
      [-64, -64],
      [64, -64],
      [-64, 64],
    ];

    for (const [ox, oy] of offsets) {
      if (await inspectSheet.evaluate((el) => el.classList.contains('open'))) {
        await inspectCloseBtn.click();
        await expect(inspectSheet).not.toHaveClass(/open/);
      }
      await page.mouse.click(cx + ox, cy + oy);
      await expect(inspectSheet)
        .toHaveClass(/open/, { timeout: 500 })
        .catch(() => {});
      if (await inspectLaborsBtn.isVisible()) {
        break;
      }
    }

    await expect(inspectSheet).toHaveClass(/open/);
    await expect(inspectLaborsBtn).toBeVisible();
    await inspectLaborsBtn.click();

    const modal = page.getByTestId('labor-modal');
    await expect(modal).toBeVisible();
    await modal.getByTestId('labor-close-btn').click();
    await expect(modal).not.toBeVisible();

    guards.assertNoErrors();
  });

  test('auto-labor-toggle switches Auto-Labor assignment state cleanly', async ({ page }) => {
    const guards = attachErrorGuards(page);
    await gotoFortress(page);

    const modal = await openLaborModal(page);
    const autoToggle = modal.getByTestId('auto-labor-toggle');
    const beforeText = (await autoToggle.textContent()) ?? '';
    const beforePressed = await autoToggle.getAttribute('aria-pressed');

    await autoToggle.click();

    const afterText = (await autoToggle.textContent()) ?? '';
    const afterPressed = await autoToggle.getAttribute('aria-pressed');
    expect(afterText !== beforeText || afterPressed !== beforePressed).toBe(true);

    await autoToggle.click();
    guards.assertNoErrors();
  });

  test('tapping a labor cell cycles through Auto (•) -> Locked On (✓) -> Locked Off (✕) -> Auto (•)', async ({
    page,
  }) => {
    const guards = attachErrorGuards(page);
    await gotoFortress(page);

    const modal = await openLaborModal(page);
    const cell = modal.locator('[data-testid^="labor-cell-"]').first();
    await cell.scrollIntoViewIfNeeded();

    await expect(cell).toContainText('•');
    await cell.click();
    await expect(cell).toContainText('✓');
    await cell.click();
    await expect(cell).toContainText('✕');
    await cell.click();
    await expect(cell).toContainText('•');

    guards.assertNoErrors();
  });

  test('selecting a settler row preset applies role preset to that settler', async ({
    page,
  }) => {
    const guards = attachErrorGuards(page);
    await gotoFortress(page);

    const modal = await openLaborModal(page);
    const presetSelect = modal.locator('[data-testid^="labor-preset-"]').first();
    const testId = await presetSelect.getAttribute('data-testid');
    const unitId = testId?.replace('labor-preset-', '') ?? '';
    expect(unitId.length).toBeGreaterThan(0);

    await presetSelect.scrollIntoViewIfNeeded();
    await presetSelect.selectOption('miner');
    await expect(modal).toBeVisible();

    const miningCell = modal.getByTestId(`labor-cell-${unitId}-0`);
    await expect(miningCell).toContainText('✓');

    guards.assertNoErrors();
  });

  test('active designations and labor assignments run smoothly at 4x speed', async ({ page }) => {
    const guards = attachErrorGuards(page);
    const canvas = await gotoFortress(page);

    await page.getByTestId('z-down').click();
    await page.getByTestId('mode-dig').click();
    await selectSubtool(page, 'mine');
    await dragAndConfirm(page, canvas, 48, 48);

    await page.getByTestId('z-surface').click();
    await page.getByTestId('mode-stockpile').click();
    await selectSubtool(page, 'stone');
    await dragAndConfirm(page, canvas, 48, 48);

    const speedBtn = page.getByTestId('speed-btn');
    await speedBtn.click(); // 2x
    await speedBtn.click(); // 4x
    await expect(speedBtn).toHaveText('4×');

    await page.waitForTimeout(800);
    await expect(page.locator('.top-bar')).toContainText('Pop 7');

    guards.assertNoErrors();
  });
});
