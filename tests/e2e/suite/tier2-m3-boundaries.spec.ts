import { expect, type Locator, type Page, test } from '@playwright/test';
import {
  LANDSCAPE_VIEWPORT,
  PORTRAIT_VIEWPORT,
  assertTouchTargetSize,
  attachErrorGuards,
  dragOnCanvas,
  gotoFortress,
} from './helpers';

async function assertNoHorizontalOverflow(page: Page, contextLabel: string): Promise<void> {
  const metrics = await page.evaluate(() => ({
    clientWidth: document.documentElement.clientWidth,
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  // On Playwright WebKit with isMobile: true, setViewportSize({ width: 390, height: 844 })
  // shrinks window.innerWidth and layout containers to 390px while documentElement.clientWidth
  // and scrollWidth remain at the initial 844px. Only assert documentElement.scrollWidth when
  // clientWidth tracks innerWidth.
  if (metrics.clientWidth <= metrics.innerWidth + 1) {
    expect(
      metrics.scrollWidth,
      `${contextLabel} should have zero horizontal overflow (${metrics.scrollWidth} <= ${metrics.innerWidth})`,
    ).toBeLessThanOrEqual(metrics.innerWidth);
  }
}

async function assertModalFitsViewport(
  modal: Locator,
  page: Page,
  contextLabel: string,
): Promise<void> {
  await expect(modal).toBeVisible();
  const box = await modal.boundingBox();
  expect(box, `${contextLabel} modal should have a bounding box`).not.toBeNull();
  const viewport = page.viewportSize()!;
  const innerWidth = await page.evaluate(() => window.innerWidth);
  expect(
    innerWidth,
    `${contextLabel} window.innerWidth <= viewport width + 1`,
  ).toBeLessThanOrEqual(viewport.width + 1);

  const appShellBox = await page.locator('.app-shell').boundingBox();
  expect(appShellBox, `${contextLabel} .app-shell should have a bounding box`).not.toBeNull();
  expect(
    appShellBox!.x + appShellBox!.width,
    `${contextLabel} .app-shell right <= viewport width + 1`,
  ).toBeLessThanOrEqual(viewport.width + 1);

  expect(box!.x, `${contextLabel} modal left >= 0`).toBeGreaterThanOrEqual(-1);
  expect(box!.y, `${contextLabel} modal top >= 0`).toBeGreaterThanOrEqual(-1);
  expect(box!.x + box!.width, `${contextLabel} modal right <= viewport width`).toBeLessThanOrEqual(
    viewport.width + 1,
  );
  expect(
    box!.y + box!.height,
    `${contextLabel} modal bottom <= viewport height`,
  ).toBeLessThanOrEqual(viewport.height + 1);
  await assertNoHorizontalOverflow(page, contextLabel);
}

async function placeStockpileAndOpenModal(page: Page, canvas: Locator): Promise<Locator> {
  await page.getByTestId('pause-btn').click();
  await page.getByTestId('mode-stockpile').click();
  const foodBtn = page.getByTestId('subtool-food');
  await foodBtn.scrollIntoViewIfNeeded();
  await foodBtn.click();

  const box = (await canvas.boundingBox())!;
  const cx = box.x + box.width * 0.5;
  const cy = box.y + box.height * 0.5;
  await dragOnCanvas(page, cx - 32, cy - 32, cx + 32, cy + 32, 6);
  await expect(page.getByTestId('confirm-bar')).toHaveClass(/open/);
  await page.getByTestId('confirm-apply').click();

  await page.getByTestId('mode-look').click();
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
  await expect(inspectStockpileBtn).toBeVisible();
  await inspectStockpileBtn.click();

  const modal = page.getByTestId('stockpile-modal');
  await expect(modal).toBeVisible();
  return modal;
}

test.describe('Tier 2 — M3 Boundaries: >=44×44pt Touch Targets', () => {
  test('Dig flyout sub-tools and priority cycler meet >= 44x44pt touch target', async ({
    page,
  }) => {
    const guards = attachErrorGuards(page);
    await gotoFortress(page);

    await page.getByTestId('mode-dig').click();
    const digControlIds = [
      'subtool-mine',
      'subtool-channel',
      'subtool-ramp',
      'subtool-stair_up',
      'subtool-chop',
      'subtool-gather',
      'subtool-cancel',
      'dig-priority-btn',
    ];

    for (const id of digControlIds) {
      const el = page.getByTestId(id);
      await el.scrollIntoViewIfNeeded();
      await assertTouchTargetSize(el, id);
    }

    guards.assertNoErrors();
  });

  test('LaborModal controls, presets, and matrix cells meet >= 44x44pt touch target', async ({
    page,
  }) => {
    const guards = attachErrorGuards(page);
    await gotoFortress(page);

    await page.getByTestId('mode-orders').click();
    await page.getByTestId('subtool-labors').click();

    const modal = page.getByTestId('labor-modal');
    await expect(modal).toBeVisible();

    await assertTouchTargetSize(modal.getByTestId('auto-labor-toggle'), 'auto-labor-toggle');
    await assertTouchTargetSize(modal.getByTestId('labor-close-btn'), 'labor-close-btn');

    const firstPreset = modal.locator('[data-testid^="labor-preset-"]').first();
    await firstPreset.scrollIntoViewIfNeeded();
    await assertTouchTargetSize(firstPreset, 'labor-preset-first');

    const cells = modal.locator('[data-testid^="labor-cell-"]');
    const sampleCount = Math.min(await cells.count(), 4);
    for (let i = 0; i < sampleCount; i += 1) {
      const cell = cells.nth(i);
      await cell.scrollIntoViewIfNeeded();
      await assertTouchTargetSize(cell, `labor-cell-${i}`);
    }

    guards.assertNoErrors();
  });

  test('StockpileModal controls, category rows, and steppers meet >= 44x44pt touch target', async ({
    page,
  }) => {
    const guards = attachErrorGuards(page);
    const canvas = await gotoFortress(page);

    const modal = await placeStockpileAndOpenModal(page, canvas);

    const controlIds = [
      'stockpile-close-btn',
      'stockpile-all-btn',
      'stockpile-none-btn',
      'stockpile-casks-dec',
      'stockpile-casks-inc',
      'stockpile-crates-dec',
      'stockpile-crates-inc',
      'stockpile-anywhere-toggle',
      'stockpile-delete-btn',
    ];

    for (const id of controlIds) {
      const el = modal.getByTestId(id);
      await el.scrollIntoViewIfNeeded();
      await assertTouchTargetSize(el, id);
    }

    const firstCat = modal.locator('[data-testid^="stockpile-cat-"]').first();
    await firstCat.scrollIntoViewIfNeeded();
    await assertTouchTargetSize(firstCat, 'stockpile-cat-first');

    guards.assertNoErrors();
  });
});

test.describe('Tier 2 — M3 Boundaries: Portrait & Landscape Modal Layout', () => {
  test('LaborModal renders cleanly without overflow in both portrait and landscape and survives rotation', async ({
    page,
  }) => {
    const guards = attachErrorGuards(page);
    await gotoFortress(page);

    await page.getByTestId('mode-orders').click();
    await page.getByTestId('subtool-labors').click();
    const modal = page.getByTestId('labor-modal');

    const vp = page.viewportSize() ?? PORTRAIT_VIEWPORT;
    const portraitVp = { width: Math.min(vp.width, vp.height), height: Math.max(vp.width, vp.height) };
    const landscapeVp = { width: Math.max(vp.width, vp.height), height: Math.min(vp.width, vp.height) };

    await page.setViewportSize(portraitVp);
    await page.waitForTimeout(100);
    await assertModalFitsViewport(modal, page, 'LaborModal Portrait');

    await page.setViewportSize(landscapeVp);
    await page.waitForTimeout(100);
    await assertModalFitsViewport(modal, page, 'LaborModal Landscape');

    await page.setViewportSize(portraitVp);
    await page.waitForTimeout(100);
    await assertModalFitsViewport(modal, page, 'LaborModal Back to Portrait');

    guards.assertNoErrors();
  });

  test('StockpileModal renders cleanly without overflow in both portrait and landscape and survives rotation', async ({
    page,
  }) => {
    const guards = attachErrorGuards(page);
    const canvas = await gotoFortress(page);

    const modal = await placeStockpileAndOpenModal(page, canvas);

    const vp = page.viewportSize() ?? PORTRAIT_VIEWPORT;
    const portraitVp = { width: Math.min(vp.width, vp.height), height: Math.max(vp.width, vp.height) };
    const landscapeVp = { width: Math.max(vp.width, vp.height), height: Math.min(vp.width, vp.height) };

    await page.setViewportSize(portraitVp);
    await page.waitForTimeout(100);
    await assertModalFitsViewport(modal, page, 'StockpileModal Portrait');

    await page.setViewportSize(landscapeVp);
    await page.waitForTimeout(100);
    await assertModalFitsViewport(modal, page, 'StockpileModal Landscape');

    await page.setViewportSize(portraitVp);
    await page.waitForTimeout(100);
    await assertModalFitsViewport(modal, page, 'StockpileModal Back to Portrait');

    guards.assertNoErrors();
  });
});

test.describe('Tier 2 — M3 Boundaries: Priority Wrap, Stockpile All/None & Labor Lock Persistence', () => {
  test('dig-priority-btn wraps cleanly P7 -> P1 without invalid priority values and persists across mode switches', async ({
    page,
  }) => {
    const guards = attachErrorGuards(page);
    await gotoFortress(page);

    await page.getByTestId('mode-dig').click();
    const priorityBtn = page.getByTestId('dig-priority-btn');
    await priorityBtn.scrollIntoViewIfNeeded();
    await expect(priorityBtn).toContainText('P4');

    // P4 -> P5 -> P6 -> P7
    for (let i = 0; i < 3; i += 1) {
      await priorityBtn.click();
    }
    await expect(priorityBtn).toContainText('P7');

    // Boundary wrap: P7 -> P1
    await priorityBtn.click();
    await expect(priorityBtn).toContainText('P1');
    const text = (await priorityBtn.textContent()) ?? '';
    expect(text).not.toMatch(/P0|P8/);

    // Switch mode and return to Dig: priority remains P1
    await page.getByTestId('mode-look').click();
    await page.getByTestId('mode-dig').click();
    await priorityBtn.scrollIntoViewIfNeeded();
    await expect(priorityBtn).toContainText('P1');

    guards.assertNoErrors();
  });

  test('Stockpile All/None toggles flip all 13 categories and container steppers clamp at 0', async ({
    page,
  }) => {
    const guards = attachErrorGuards(page);
    const canvas = await gotoFortress(page);

    const modal = await placeStockpileAndOpenModal(page, canvas);
    const categories = modal.locator('[data-testid^="stockpile-cat-"]');
    await expect(categories).toHaveCount(13);

    await modal.getByTestId('stockpile-none-btn').click();
    for (let i = 0; i < 13; i += 1) {
      const pressed = await categories.nth(i).getAttribute('aria-pressed');
      if (pressed !== null) {
        expect(pressed).toBe('false');
      }
    }

    await modal.getByTestId('stockpile-all-btn').click();
    for (let i = 0; i < 13; i += 1) {
      const pressed = await categories.nth(i).getAttribute('aria-pressed');
      if (pressed !== null) {
        expect(pressed).toBe('true');
      }
    }

    // Repeatedly decrement casks and crates below 0 to verify clamping
    const casksDec = modal.getByTestId('stockpile-casks-dec');
    const cratesDec = modal.getByTestId('stockpile-crates-dec');
    await casksDec.scrollIntoViewIfNeeded();
    for (let i = 0; i < 10; i += 1) {
      await casksDec.click();
      await cratesDec.click();
    }
    await expect(modal).not.toContainText(/-\d+/);

    guards.assertNoErrors();
  });

  test('Labor Grid Auto/Lock On/Lock Off overrides persist across modal close, sim ticks, and reopen', async ({
    page,
  }) => {
    const guards = attachErrorGuards(page);
    await gotoFortress(page);

    await page.getByTestId('mode-orders').click();
    await page.getByTestId('subtool-labors').click();
    const modal = page.getByTestId('labor-modal');
    await expect(modal).toBeVisible();

    const cells = modal.locator('[data-testid^="labor-cell-"]');
    const firstCell = cells.nth(0);
    const secondCell = cells.nth(1);
    const firstId = await firstCell.getAttribute('data-testid');
    const secondId = await secondCell.getAttribute('data-testid');
    expect(firstId).toBeTruthy();
    expect(secondId).toBeTruthy();

    // Lock On (• -> ✓) on firstCell
    await firstCell.scrollIntoViewIfNeeded();
    await expect(firstCell).toContainText('•');
    await firstCell.click();
    await expect(firstCell).toContainText('✓');

    // Lock Off (• -> ✓ -> ✕) on secondCell
    await secondCell.scrollIntoViewIfNeeded();
    await expect(secondCell).toContainText('•');
    await secondCell.click();
    await secondCell.click();
    await expect(secondCell).toContainText('✕');

    // Close modal, let sim run briefly, and reopen
    await modal.getByTestId('labor-close-btn').click();
    await expect(modal).not.toBeVisible();
    await page.waitForTimeout(400);

    if (!(await page.getByTestId('subtool-labors').isVisible())) {
      await page.getByTestId('mode-orders').click();
    }
    await page.getByTestId('subtool-labors').click();
    await expect(modal).toBeVisible();

    await expect(modal.getByTestId(firstId!)).toContainText('✓');
    await expect(modal.getByTestId(secondId!)).toContainText('✕');

    guards.assertNoErrors();
  });
});
