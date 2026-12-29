import { expect, type Page, test } from '@playwright/test';
import {
  IPHONE_15_LANDSCAPE_VIEWPORT,
  IPHONE_15_PORTRAIT_VIEWPORT,
  IPHONE_15_PRO_MAX_LANDSCAPE_VIEWPORT,
  IPHONE_15_PRO_MAX_PORTRAIT_VIEWPORT,
  LANDSCAPE_VIEWPORT,
  PORTRAIT_VIEWPORT,
  assertNoHorizontalOverflow,
  assertTouchTargetSize,
  attachErrorGuards,
  gotoFortress,
} from './helpers';

const VIEWPORT_MATRIX = [
  { label: 'iPhone 13 Portrait (390x844)', viewport: PORTRAIT_VIEWPORT },
  { label: 'iPhone 13 Landscape (844x390)', viewport: LANDSCAPE_VIEWPORT },
  { label: 'iPhone 15 Portrait (393x852)', viewport: IPHONE_15_PORTRAIT_VIEWPORT },
  { label: 'iPhone 15 Landscape (852x393)', viewport: IPHONE_15_LANDSCAPE_VIEWPORT },
  { label: 'iPhone 15 Pro Max Portrait (430x932)', viewport: IPHONE_15_PRO_MAX_PORTRAIT_VIEWPORT },
  { label: 'iPhone 15 Pro Max Landscape (932x430)', viewport: IPHONE_15_PRO_MAX_LANDSCAPE_VIEWPORT },
] as const;

async function setZSliderValue(page: Page, targetZ: number): Promise<void> {
  const slider = page.locator('.z-slider-input');
  await slider.evaluate((el, val) => {
    const input = el as HTMLInputElement;
    input.value = String(val);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }, targetZ);
}

test.describe('Tier 1 — v1.5 Deeper World, Z-Slider 0..71 & Caverns Guide', () => {
  test('ZSlider spans 0..71, navigates Upper Fungal & Deep Echo caverns, and snaps to surface', async ({
    page,
  }) => {
    const guards = attachErrorGuards(page);
    await gotoFortress(page);

    // Embark a fresh 96x96x72 world where surfaceZ ≈ 50..58 and caverns lie at z=26..34 and z=8..16
    await page.getByTestId('docs-btn').click();
    await expect(page.getByTestId('docs-drawer')).toBeVisible();
    await page.getByTestId('open-worldgen-btn').click();
    const modal = page.getByTestId('worldgen-modal');
    await expect(modal).toBeVisible();
    await modal.locator('input').nth(1).fill('1337');
    await modal.getByTestId('worldgen-generate').click();
    await expect(modal.getByTestId('world-canvas')).toBeVisible();
    await modal.getByTestId('embark-quick').click();
    await expect(modal).toBeHidden();

    const slider = page.locator('.z-slider-input');
    const zLabel = page.getByTestId('z-label');
    await expect(slider).toHaveAttribute('min', '0');
    await expect(slider).toHaveAttribute('max', '71');

    // Verify surface starts at Z 0 (z ≈ 50..58)
    await expect(zLabel).toHaveText('Z 0');
    const surfaceZ = Number(await slider.inputValue());
    expect(surfaceZ).toBeGreaterThanOrEqual(50);
    expect(surfaceZ).toBeLessThanOrEqual(58);

    // Navigate down to Upper Fungal Cavern (z = 26..34)
    await setZSliderValue(page, 30);
    await expect(slider).toHaveAttribute('data-layer', 'upper-fungal');
    await expect(zLabel).toHaveText(`Z ${30 - surfaceZ}`);
    await expect(slider).toHaveAttribute('aria-valuetext', /Upper Fungal Cavern/);

    // Navigate down to Deep Echo Cavern (z = 8..16)
    await setZSliderValue(page, 12);
    await expect(slider).toHaveAttribute('data-layer', 'deep-echo');
    await expect(zLabel).toHaveText(`Z ${12 - surfaceZ}`);
    await expect(slider).toHaveAttribute('aria-valuetext', /Deep Echo Cavern/);

    // Navigate to Bedrock (z = 0) and verify z-down clamps at 0
    await setZSliderValue(page, 0);
    await expect(zLabel).toHaveText(`Z ${-surfaceZ}`);
    await expect(slider).toHaveAttribute('data-layer', 'bedrock');
    await page.getByTestId('z-down').click();
    await expect(slider).toHaveAttribute('data-z', '0');

    // Navigate to Sky (z = 71) and verify z-up clamps at 71
    await setZSliderValue(page, 71);
    await expect(zLabel).toHaveText(`Z +${71 - surfaceZ}`);
    await expect(slider).toHaveAttribute('data-layer', 'sky');
    await page.getByTestId('z-up').click();
    await expect(slider).toHaveAttribute('data-z', '71');

    // Snap back to surface
    await page.getByTestId('z-surface').click();
    await expect(zLabel).toHaveText('Z 0');
    await expect(slider).toHaveAttribute('data-layer', 'surface');

    guards.assertNoErrors();
  });

  test('How to Play includes Caverns & Deep World section and 72-slice Z-level docs', async ({
    page,
  }) => {
    const guards = attachErrorGuards(page);
    await gotoFortress(page);

    await page.getByTestId('docs-btn').click();
    const drawer = page.getByTestId('docs-drawer');
    await expect(drawer).toBeVisible();

    await drawer.getByTestId('docs-tab-guide').click();
    await expect(drawer.getByTestId('docs-tab-guide')).toHaveAttribute('aria-selected', 'true');

    // Controls section reflects 72-slice world
    await drawer.getByTestId('guide-sec-controls').click();
    const activeCard = drawer.getByTestId('guide-active-card');
    await expect(activeCard).toContainText('72-slice');
    await expect(activeCard).toContainText('72 depth slices');

    // New Caverns & Deep World section
    const cavernsBtn = drawer.getByTestId('guide-sec-caverns');
    await assertTouchTargetSize(cavernsBtn, 'guide-sec-caverns');
    await cavernsBtn.click();
    await expect(cavernsBtn).toHaveAttribute('aria-selected', 'true');
    await expect(activeCard).toContainText('Upper Fungal Cavern');
    await expect(activeCard).toContainText('Gloom-Moss');
    await expect(activeCard).toContainText('Lantern-Cap');
    await expect(activeCard).toContainText('Spore-Stalk');
    await expect(activeCard).toContainText('Deep Echo Cavern');
    await expect(activeCard).toContainText('Blind Cave-Crawler');
    await expect(activeCard).toContainText('Deepscale Wyrm');

    await drawer.getByTestId('docs-close').click();
    await expect(drawer).not.toHaveClass(/open/);
    guards.assertNoErrors();
  });

  for (const entry of VIEWPORT_MATRIX) {
    test(`${entry.label}: Z-rail, cavern guide & HUD pass >=44pt touch targets and zero overflow`, async ({
      page,
    }) => {
      const guards = attachErrorGuards(page);
      await page.setViewportSize(entry.viewport);
      await gotoFortress(page);

      await assertNoHorizontalOverflow(page, `Fortress HUD (${entry.label})`);
      await assertTouchTargetSize(page.getByTestId('z-up'), `z-up (${entry.label})`);
      await assertTouchTargetSize(page.getByTestId('z-down'), `z-down (${entry.label})`);
      await assertTouchTargetSize(page.getByTestId('z-surface'), `z-surface (${entry.label})`);

      // On Quick Start (surfaceZ = 24), z = 30 is Mountain Sky and z = 12 is Subterranean Strata
      await setZSliderValue(page, 30);
      await expect(page.locator('.z-slider-input')).toHaveAttribute('data-layer', 'sky');
      await setZSliderValue(page, 12);
      await expect(page.locator('.z-slider-input')).toHaveAttribute('data-layer', 'subterranean');

      await page.getByTestId('docs-btn').click();
      const drawer = page.getByTestId('docs-drawer');
      await drawer.getByTestId('docs-tab-guide').click();
      const cavernsBtn = drawer.getByTestId('guide-sec-caverns');
      await assertTouchTargetSize(cavernsBtn, `guide-sec-caverns (${entry.label})`);
      await cavernsBtn.click();
      await assertNoHorizontalOverflow(page, `DocsDrawer Caverns (${entry.label})`);

      await drawer.getByTestId('docs-close').click();
      guards.assertNoErrors();
    });
  }
});
