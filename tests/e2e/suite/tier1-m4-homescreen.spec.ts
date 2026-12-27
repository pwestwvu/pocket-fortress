import { expect, test } from '@playwright/test';
import {
  LANDSCAPE_VIEWPORT,
  PORTRAIT_VIEWPORT,
  assertNoHorizontalOverflow,
  assertTouchTargetSize,
  attachErrorGuards,
} from './helpers';

const HOME_BUTTON_IDS = [
  'home-continue-btn',
  'home-new-fortress-btn',
  'home-quick-start-btn',
  'home-load-save-btn',
  'home-settings-btn',
  'home-docs-btn',
] as const;

test.describe('Tier 1 — Animated Home Screen & Boot Navigation', () => {
  test('renders home-screen and animating 2D home-art-canvas on direct boot', async ({
    page,
  }) => {
    const guards = attachErrorGuards(page);
    await page.goto('./', { waitUntil: 'networkidle' });

    const homeScreen = page.getByTestId('home-screen');
    await expect(homeScreen).toBeVisible();

    const artCanvas = page.getByTestId('home-art-canvas');
    await expect(artCanvas).toBeVisible();
    const box = await artCanvas.boundingBox();
    expect(box, 'home-art-canvas should have non-zero dimensions').not.toBeNull();
    expect(box!.width).toBeGreaterThan(100);
    expect(box!.height).toBeGreaterThan(80);

    const frame1 = await artCanvas.evaluate((el) => (el as HTMLCanvasElement).toDataURL());
    await page.waitForTimeout(350);
    const frame2 = await artCanvas.evaluate((el) => (el as HTMLCanvasElement).toDataURL());
    expect(frame2, 'home-art-canvas should animate across frames').not.toBe(frame1);

    guards.assertNoErrors();
  });

  test('all Home Screen buttons meet >= 44x44pt touch target size in portrait and landscape', async ({
    page,
  }) => {
    const guards = attachErrorGuards(page);

    await page.setViewportSize(PORTRAIT_VIEWPORT);
    await page.goto('./', { waitUntil: 'networkidle' });
    await expect(page.getByTestId('home-screen')).toBeVisible();
    await assertNoHorizontalOverflow(page, 'Home Screen portrait');

    for (const id of HOME_BUTTON_IDS) {
      const btn = page.getByTestId(id);
      await btn.scrollIntoViewIfNeeded();
      await assertTouchTargetSize(btn, `${id} (portrait)`);
    }

    await page.setViewportSize(LANDSCAPE_VIEWPORT);
    await page.waitForTimeout(100);
    await assertNoHorizontalOverflow(page, 'Home Screen landscape');

    for (const id of HOME_BUTTON_IDS) {
      const btn = page.getByTestId(id);
      await btn.scrollIntoViewIfNeeded();
      await assertTouchTargetSize(btn, `${id} (landscape)`);
    }

    guards.assertNoErrors();
  });

  test('Quick Start dismisses Home Screen and enters playable fortress canvas', async ({
    page,
  }) => {
    const guards = attachErrorGuards(page);
    await page.goto('./', { waitUntil: 'networkidle' });

    const homeScreen = page.getByTestId('home-screen');
    await expect(homeScreen).toBeVisible();

    await page.getByTestId('home-quick-start-btn').click();
    await expect(homeScreen).not.toBeVisible();
    await expect(page.getByTestId('fortress-canvas')).toBeVisible();

    guards.assertNoErrors();
  });

  test('New Fortress opens WorldGenModal cleanly from Home Screen', async ({ page }) => {
    const guards = attachErrorGuards(page);
    await page.goto('./', { waitUntil: 'networkidle' });

    await expect(page.getByTestId('home-screen')).toBeVisible();
    await page.getByTestId('home-new-fortress-btn').click();

    const worldgenModal = page.getByTestId('worldgen-modal');
    await expect(worldgenModal).toBeVisible();

    await page.getByTestId('worldgen-close').click();
    await expect(worldgenModal).not.toBeVisible();

    guards.assertNoErrors();
  });

  test('Load Save opens SaveModal and returns cleanly on close', async ({ page }) => {
    const guards = attachErrorGuards(page);
    await page.goto('./', { waitUntil: 'networkidle' });

    await expect(page.getByTestId('home-screen')).toBeVisible();
    await page.getByTestId('home-load-save-btn').click();

    const saveModal = page.getByTestId('save-modal');
    await expect(saveModal).toBeVisible();

    await page.getByTestId('save-close').click();
    await expect(saveModal).not.toBeVisible();

    guards.assertNoErrors();
  });

  test('Settings and Docs buttons open DocsDrawer and close cleanly', async ({ page }) => {
    const guards = attachErrorGuards(page);
    await page.goto('./', { waitUntil: 'networkidle' });

    await expect(page.getByTestId('home-screen')).toBeVisible();

    await page.getByTestId('home-settings-btn').click();
    const docsDrawer = page.getByTestId('docs-drawer');
    await expect(docsDrawer).toBeVisible();
    await page.getByTestId('docs-close').click();
    await expect(docsDrawer).not.toBeVisible();

    await page.getByTestId('home-docs-btn').click();
    await expect(docsDrawer).toBeVisible();
    await page.getByTestId('docs-close').click();
    await expect(docsDrawer).not.toBeVisible();

    guards.assertNoErrors();
  });
});
