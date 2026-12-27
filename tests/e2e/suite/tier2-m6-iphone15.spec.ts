import { expect, type Page, test } from '@playwright/test';
import {
  IPHONE_15_LANDSCAPE_VIEWPORT,
  IPHONE_15_PORTRAIT_VIEWPORT,
  IPHONE_15_PRO_MAX_LANDSCAPE_VIEWPORT,
  IPHONE_15_PRO_MAX_PORTRAIT_VIEWPORT,
  MIN_INPUT_FONT_PX,
  assertNoHorizontalOverflow,
  assertTouchTargetSize,
  attachErrorGuards,
  gotoFortress,
} from './helpers';

const IPHONE_15_PLUS_MATRIX = [
  { label: 'iPhone 15 Portrait (393x852)', viewport: IPHONE_15_PORTRAIT_VIEWPORT, isLandscape: false },
  { label: 'iPhone 15 Pro Max Portrait (430x932)', viewport: IPHONE_15_PRO_MAX_PORTRAIT_VIEWPORT, isLandscape: false },
  { label: 'iPhone 15 Landscape (852x393)', viewport: IPHONE_15_LANDSCAPE_VIEWPORT, isLandscape: true },
  { label: 'iPhone 15 Pro Max Landscape (932x430)', viewport: IPHONE_15_PRO_MAX_LANDSCAPE_VIEWPORT, isLandscape: true },
] as const;

async function assertInputsPreventSafariZoom(page: Page, contextLabel: string): Promise<void> {
  const smallInputs = await page.evaluate((minPx) => {
    const els = Array.from(document.querySelectorAll('input, textarea, select'));
    const bad: Array<{ tag: string; testId: string | null; fontSize: number }> = [];
    for (const el of els) {
      const style = getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden') continue;
      if (el.classList.contains('sr-only-input')) continue;
      const fontSize = Number.parseFloat(style.fontSize);
      if (Number.isFinite(fontSize) && fontSize < minPx) {
        bad.push({
          tag: el.tagName.toLowerCase(),
          testId: el.getAttribute('data-testid'),
          fontSize,
        });
      }
    }
    return bad;
  }, MIN_INPUT_FONT_PX);

  expect(smallInputs, `${contextLabel}: all visible inputs must be >= ${MIN_INPUT_FONT_PX}px`).toEqual([]);
}

test.describe('Tier 2 — iPhone 15+ Viewports, Safe-Area Clearance & Touch Targets', () => {
  for (const entry of IPHONE_15_PLUS_MATRIX) {
    test(`${entry.label}: Home Screen and HUD fit viewport with zero overflow and >=44pt targets`, async ({
      page,
    }) => {
      const guards = attachErrorGuards(page);
      await page.setViewportSize(entry.viewport);
      await page.goto('./', { waitUntil: 'networkidle' });

      await expect(page.getByTestId('home-screen')).toBeVisible();
      await assertNoHorizontalOverflow(page, `Home Screen ${entry.label}`);
      await assertTouchTargetSize(page.getByTestId('home-quick-start-btn'), `home-quick-start-btn (${entry.label})`);
      await assertTouchTargetSize(page.getByTestId('home-guide-btn'), `home-guide-btn (${entry.label})`);

      // Enter fortress and verify HUD controls & bounds
      await page.getByTestId('home-quick-start-btn').click();
      await expect(page.getByTestId('fortress-canvas')).toBeVisible();
      await assertNoHorizontalOverflow(page, `Fortress HUD ${entry.label}`);
      await assertInputsPreventSafariZoom(page, `Fortress HUD ${entry.label}`);

      await assertTouchTargetSize(page.getByTestId('pause-btn'), `pause-btn (${entry.label})`);
      await assertTouchTargetSize(page.getByTestId('speed-btn'), `speed-btn (${entry.label})`);
      await assertTouchTargetSize(page.getByTestId('saves-btn'), `saves-btn (${entry.label})`);
      await assertTouchTargetSize(page.getByTestId('mute-btn'), `mute-btn (${entry.label})`);
      await assertTouchTargetSize(page.getByTestId('docs-btn'), `docs-btn (${entry.label})`);
      await assertTouchTargetSize(page.getByTestId('z-up'), `z-up (${entry.label})`);
      await assertTouchTargetSize(page.getByTestId('z-down'), `z-down (${entry.label})`);
      await assertTouchTargetSize(page.getByTestId('mode-look'), `mode-look (${entry.label})`);
      await assertTouchTargetSize(page.getByTestId('mode-dig'), `mode-dig (${entry.label})`);

      // Open Dig subtool flyout and verify it stays within viewport bounds (clearing Dynamic Island / rails)
      await page.getByTestId('mode-dig').click();
      const flyout = page.locator('.subtool-flyout');
      await expect(flyout).toBeVisible();
      const flyoutBox = await flyout.boundingBox();
      expect(flyoutBox).not.toBeNull();
      expect(flyoutBox!.x).toBeGreaterThanOrEqual(-1);
      expect(flyoutBox!.y).toBeGreaterThanOrEqual(-1);
      expect(flyoutBox!.x + flyoutBox!.width).toBeLessThanOrEqual(entry.viewport.width + 1);
      expect(flyoutBox!.y + flyoutBox!.height).toBeLessThanOrEqual(entry.viewport.height + 1);

      if (entry.isLandscape) {
        const railBox = await page.locator('.mode-toolbar').boundingBox();
        const zRailBox = await page.locator('.z-rail').boundingBox();
        expect(railBox).not.toBeNull();
        expect(zRailBox).not.toBeNull();
        expect(flyoutBox!.x).toBeGreaterThanOrEqual(railBox!.x + railBox!.width - 2);
        expect(flyoutBox!.x + flyoutBox!.width).toBeLessThanOrEqual(zRailBox!.x + 2);
      }

      guards.assertNoErrors();
    });
  }

  test('Live rotation between iPhone 15 Portrait (393x852) and Landscape (852x393) keeps HUD & modals intact', async ({
    page,
  }) => {
    const guards = attachErrorGuards(page);
    await page.setViewportSize(IPHONE_15_PORTRAIT_VIEWPORT);
    await gotoFortress(page);

    await page.getByTestId('docs-btn').click();
    const drawer = page.getByTestId('docs-drawer');
    await expect(drawer).toBeVisible();
    await assertNoHorizontalOverflow(page, 'DocsDrawer 393x852');

    await page.setViewportSize(IPHONE_15_LANDSCAPE_VIEWPORT);
    await page.waitForTimeout(120);
    await expect(drawer).toBeVisible();
    await assertNoHorizontalOverflow(page, 'DocsDrawer 852x393');

    await page.setViewportSize(IPHONE_15_PRO_MAX_PORTRAIT_VIEWPORT);
    await page.waitForTimeout(120);
    await expect(drawer).toBeVisible();
    await assertNoHorizontalOverflow(page, 'DocsDrawer 430x932');

    await drawer.getByTestId('docs-close').click();
    await expect(drawer).not.toBeVisible();
    await assertNoHorizontalOverflow(page, 'HUD after rotation');

    guards.assertNoErrors();
  });
});

test.describe('Tier 2 — .pfsave Import Validation & Boundary Handling', () => {
  test('SaveModal rejects non-.pfsave extension, 0-byte file, and corrupt payload without uncaught errors', async ({
    page,
  }) => {
    const guards = attachErrorGuards(page);
    await page.setViewportSize(IPHONE_15_PORTRAIT_VIEWPORT);
    await gotoFortress(page);

    await page.getByTestId('saves-btn').click();
    const saveModal = page.getByTestId('save-modal');
    await expect(saveModal).toBeVisible();

    const fileInput = saveModal.getByTestId('import-pfsave-input');
    const statusEl = saveModal.getByTestId('save-status');

    // 1. Invalid extension
    await fileInput.setInputFiles({
      name: 'notes.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from('not a save'),
    });
    await expect(statusEl).toContainText('Import failed:');
    await expect(statusEl).toHaveClass(/save-status-error/);

    // 2. Empty 0-byte .pfsave
    await fileInput.setInputFiles({
      name: 'empty.pfsave',
      mimeType: 'application/octet-stream',
      buffer: Buffer.alloc(0),
    });
    await expect(statusEl).toContainText('empty');
    await expect(statusEl).toHaveClass(/save-status-error/);

    // 3. Corrupt .pfsave payload
    await fileInput.setInputFiles({
      name: 'corrupt.pfsave',
      mimeType: 'application/octet-stream',
      buffer: Buffer.from('CORRUPT_ARCHIVE_BYTES_12345'),
    });
    await expect(statusEl).toContainText('Import failed:');
    await expect(statusEl).toHaveClass(/save-status-error/);

    await saveModal.getByTestId('save-close').click();
    guards.assertNoErrors();
  });
});
