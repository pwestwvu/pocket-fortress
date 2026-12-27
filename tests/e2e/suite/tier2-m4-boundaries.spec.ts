import { expect, type Locator, type Page, test } from '@playwright/test';
import {
  LANDSCAPE_VIEWPORT,
  MIN_INPUT_FONT_PX,
  PORTRAIT_VIEWPORT,
  assertNoHorizontalOverflow,
  assertTouchTargetSize,
  attachErrorGuards,
  dragOnCanvas,
  gotoFortress,
} from './helpers';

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

async function assertSelectFontSize(locator: Locator, label: string): Promise<void> {
  const fontSize = await locator.evaluate((el) =>
    Number.parseFloat(window.getComputedStyle(el).fontSize),
  );
  expect(fontSize, `${label} font-size >= ${MIN_INPUT_FONT_PX}px`).toBeGreaterThanOrEqual(
    MIN_INPUT_FONT_PX,
  );
}

test.describe('Tier 2 — M4 Boundaries: Home Screen Portrait/Landscape & Dynamic Rotation', () => {
  test('Home Screen adapts cleanly across portrait -> landscape -> portrait rotation', async ({
    page,
  }) => {
    const guards = attachErrorGuards(page);
    await page.setViewportSize(PORTRAIT_VIEWPORT);
    await page.goto('./', { waitUntil: 'networkidle' });

    const homeScreen = page.getByTestId('home-screen');
    await expect(homeScreen).toBeVisible();
    await assertNoHorizontalOverflow(page, 'Home Screen initial portrait');

    const homeButtons = [
      'home-continue-btn',
      'home-new-fortress-btn',
      'home-quick-start-btn',
      'home-load-save-btn',
      'home-settings-btn',
      'home-docs-btn',
    ];

    for (const id of homeButtons) {
      const btn = page.getByTestId(id);
      await btn.scrollIntoViewIfNeeded();
      await assertTouchTargetSize(btn, `${id} (portrait)`);
    }

    await page.setViewportSize(LANDSCAPE_VIEWPORT);
    await page.waitForTimeout(100);
    await expect(homeScreen).toBeVisible();
    await assertNoHorizontalOverflow(page, 'Home Screen rotated landscape');
    for (const id of homeButtons) {
      const btn = page.getByTestId(id);
      await btn.scrollIntoViewIfNeeded();
      await assertTouchTargetSize(btn, `${id} (landscape)`);
    }

    await page.setViewportSize(PORTRAIT_VIEWPORT);
    await page.waitForTimeout(100);
    await expect(homeScreen).toBeVisible();
    await assertNoHorizontalOverflow(page, 'Home Screen rotated back to portrait');

    guards.assertNoErrors();
  });
});

test.describe('Tier 2 — M4 Boundaries: WorkshopModal & ZoneModal Touch Targets & Rotation', () => {
  test('WorkshopModal controls meet >= 44x44pt and adapt to dynamic rotation', async ({ page }) => {
    const guards = attachErrorGuards(page);
    await page.setViewportSize(PORTRAIT_VIEWPORT);
    await gotoFortress(page);

    await page.getByTestId('mode-orders').click();
    const workshopsBtn = page.getByTestId('subtool-workshops');
    await workshopsBtn.scrollIntoViewIfNeeded();
    await workshopsBtn.click();

    const modal = page.getByTestId('workshop-modal');
    await assertModalFitsViewport(modal, page, 'WorkshopModal portrait');

    for (const id of ['workshop-standing-tab', 'workshop-kitchen-tab', 'workshop-close-btn']) {
      const btn = modal.getByTestId(id);
      await btn.scrollIntoViewIfNeeded();
      await assertTouchTargetSize(btn, `${id} (portrait)`);
    }

    await page.setViewportSize(LANDSCAPE_VIEWPORT);
    await page.waitForTimeout(100);
    await assertModalFitsViewport(modal, page, 'WorkshopModal landscape');

    for (const id of ['workshop-standing-tab', 'workshop-kitchen-tab', 'workshop-close-btn']) {
      const btn = modal.getByTestId(id);
      await btn.scrollIntoViewIfNeeded();
      await assertTouchTargetSize(btn, `${id} (landscape)`);
    }

    await page.setViewportSize(PORTRAIT_VIEWPORT);
    await page.waitForTimeout(100);
    await assertModalFitsViewport(modal, page, 'WorkshopModal rotated back');

    await modal.getByTestId('workshop-close-btn').click();
    await expect(modal).not.toBeVisible();

    guards.assertNoErrors();
  });

  test('ZoneModal controls meet >= 44x44pt, >= 16px select font, and adapt to dynamic rotation', async ({
    page,
  }) => {
    const guards = attachErrorGuards(page);
    await page.setViewportSize(PORTRAIT_VIEWPORT);
    const canvas = await gotoFortress(page);

    await page.getByTestId('pause-btn').click();
    await page.getByTestId('mode-zone').click();
    const farmBtn = page.getByTestId('subtool-farm_plot');
    await farmBtn.scrollIntoViewIfNeeded();
    await farmBtn.click();

    const box = (await canvas.boundingBox())!;
    const cx = box.x + box.width * 0.5;
    const cy = box.y + box.height * 0.5;
    await dragOnCanvas(page, cx - 32, cy - 32, cx + 32, cy + 32, 6);
    await expect(page.getByTestId('confirm-bar')).toHaveClass(/open/);
    await page.getByTestId('confirm-apply').click();

    const modal = page.getByTestId('zone-modal');
    if (!(await modal.isVisible().catch(() => false))) {
      const flyout = page.getByTestId('subtool-flyout');
      if (!(await flyout.evaluate((el) => el.classList.contains('open')))) {
        await page.getByTestId('mode-zone').click();
      }
      const manageBtn = page.getByTestId('subtool-manage_zones');
      await manageBtn.scrollIntoViewIfNeeded();
      await manageBtn.click();
    }

    await assertModalFitsViewport(modal, page, 'ZoneModal portrait');

    const closeBtn = modal.getByTestId('zone-close-btn');
    await assertTouchTargetSize(closeBtn, 'zone-close-btn (portrait)');

    const cropSelect = modal.getByTestId('zone-farm-crop-select').first();
    if (await cropSelect.isVisible().catch(() => false)) {
      await cropSelect.scrollIntoViewIfNeeded();
      await assertTouchTargetSize(cropSelect, 'zone-farm-crop-select (portrait)');
      await assertSelectFontSize(cropSelect, 'zone-farm-crop-select');
    }

    await page.setViewportSize(LANDSCAPE_VIEWPORT);
    await page.waitForTimeout(100);
    await assertModalFitsViewport(modal, page, 'ZoneModal landscape');
    await assertTouchTargetSize(closeBtn, 'zone-close-btn (landscape)');

    await page.setViewportSize(PORTRAIT_VIEWPORT);
    await page.waitForTimeout(100);
    await assertModalFitsViewport(modal, page, 'ZoneModal rotated back');

    await closeBtn.click();
    await expect(modal).not.toBeVisible();

    guards.assertNoErrors();
  });
});
