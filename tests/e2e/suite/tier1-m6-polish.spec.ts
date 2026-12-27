import { expect, type Page, test } from '@playwright/test';
import {
  IPHONE_15_LANDSCAPE_VIEWPORT,
  IPHONE_15_PORTRAIT_VIEWPORT,
  assertNoHorizontalOverflow,
  assertTouchTargetSize,
  attachErrorGuards,
  gotoFortress,
} from './helpers';

const ALL_M6_GUIDE_SECTIONS = [
  'guide-sec-controls',
  'guide-sec-digging',
  'guide-sec-materials',
  'guide-sec-labors',
  'guide-sec-farming',
  'guide-sec-military',
  'guide-sec-tips',
] as const;

async function selectSubtool(page: Page, id: string): Promise<void> {
  const btn = page.getByTestId(`subtool-${id}`);
  await btn.scrollIntoViewIfNeeded();
  await expect(btn).toBeVisible();
  await btn.click();
}

test.describe('Tier 1 — F31: Expanded Guide ("How to Play") & Tool Hints', () => {
  test('DocsDrawer displays all 7 How to Play sections including Ores & Woods, Farming & Needs, and Touch & Survival', async ({
    page,
  }) => {
    const guards = attachErrorGuards(page);
    await page.setViewportSize(IPHONE_15_PORTRAIT_VIEWPORT);
    await page.goto('./', { waitUntil: 'networkidle' });

    await expect(page.getByTestId('home-screen')).toBeVisible();
    const guideBtn = page.getByTestId('home-guide-btn');
    await assertTouchTargetSize(guideBtn, 'home-guide-btn');
    await guideBtn.click();

    const drawer = page.getByTestId('docs-drawer');
    await expect(drawer).toBeVisible();
    await expect(drawer.getByTestId('docs-tab-guide')).toHaveAttribute('aria-selected', 'true');

    for (const secId of ALL_M6_GUIDE_SECTIONS) {
      const secBtn = drawer.getByTestId(secId);
      await secBtn.scrollIntoViewIfNeeded();
      await assertTouchTargetSize(secBtn, `${secId} (iPhone 15 portrait)`);
      await secBtn.click();
      await expect(secBtn).toHaveAttribute('aria-selected', 'true');

      const card = drawer.getByTestId('guide-active-card');
      await expect(card).toBeVisible();
      const text = (await card.textContent()) ?? '';
      expect(text.trim().length).toBeGreaterThan(80);
      await assertNoHorizontalOverflow(page, `Guide section ${secId} portrait`);
    }

    // Verify Ores & Woods clean-room material content
    await drawer.getByTestId('guide-sec-materials').click();
    const materialsText = (await drawer.getByTestId('guide-active-card').textContent()) ?? '';
    expect(materialsText).toContain('Verdigris');
    expect(materialsText).toContain('Deep Ironwood');
    expect(materialsText.toLowerCase()).not.toContain('dwarf fortress');

    // Verify landscape switching preserves clean layout across new sections
    await page.setViewportSize(IPHONE_15_LANDSCAPE_VIEWPORT);
    await page.waitForTimeout(100);
    await drawer.getByTestId('guide-sec-farming').click();
    await expect(drawer.getByTestId('guide-active-card')).toContainText('Subterranean');
    await assertNoHorizontalOverflow(page, 'Guide section farming landscape');

    await drawer.getByTestId('guide-sec-tips').click();
    await expect(drawer.getByTestId('guide-active-card')).toContainText('.pfsave');
    await assertNoHorizontalOverflow(page, 'Guide section tips landscape');

    await drawer.getByTestId('docs-close').click();
    await expect(drawer).not.toBeVisible();

    guards.assertNoErrors();
  });

  test('Mode and subtool selection updates non-blocking tool-hint-pill', async ({ page }) => {
    const guards = attachErrorGuards(page);
    await page.setViewportSize(IPHONE_15_PORTRAIT_VIEWPORT);
    await gotoFortress(page);

    const hintPill = page.getByTestId('tool-hint-pill');

    await page.getByTestId('mode-dig').click();
    await expect(hintPill).toBeVisible();
    const digHint = (await hintPill.textContent()) ?? '';
    expect(digHint.trim().length).toBeGreaterThan(10);

    const pointerEvents = await hintPill.evaluate((el) => getComputedStyle(el).pointerEvents);
    expect(pointerEvents).toBe('none');

    await selectSubtool(page, 'channel');
    await expect(hintPill).toBeVisible();
    await expect(hintPill).toContainText('Channel');

    await page.getByTestId('mode-build').click();
    await expect(hintPill).toBeVisible();
    await selectSubtool(page, 'trade_post');
    await expect(hintPill).toContainText('Trade Post');

    await page.getByTestId('mode-look').click();
    await expect(hintPill).toBeVisible();
    await expect(hintPill).toContainText('pan');

    guards.assertNoErrors();
  });
});

test.describe('Tier 1 — F31: Audio Mute Toggle & .pfsave Export/Import Round-Trip', () => {
  test('Audio mute toggle synchronizes TopBar and DocsDrawer without Web Audio errors', async ({
    page,
  }) => {
    const guards = attachErrorGuards(page);
    await page.setViewportSize(IPHONE_15_PORTRAIT_VIEWPORT);
    await gotoFortress(page);

    const topMuteBtn = page.getByTestId('mute-btn');
    await assertTouchTargetSize(topMuteBtn, 'topBar mute-btn');
    await expect(topMuteBtn).toHaveText('🔊');

    // Gesture unlock + mute toggle
    await topMuteBtn.click();
    await expect(topMuteBtn).toHaveAttribute('aria-pressed', 'true');
    await expect(topMuteBtn).toHaveText('🔇');

    // Open DocsDrawer Settings and verify mute state is synced
    await page.getByTestId('docs-btn').click();
    const drawer = page.getByTestId('docs-drawer');
    await expect(drawer).toBeVisible();
    await drawer.getByTestId('docs-tab-settings').click();

    const docsMuteBtn = drawer.getByTestId('docs-mute-btn');
    await assertTouchTargetSize(docsMuteBtn, 'docs-mute-btn');
    await expect(docsMuteBtn).toHaveAttribute('aria-pressed', 'true');
    await expect(docsMuteBtn).toContainText('Muted');

    // Unmute from DocsDrawer and verify TopBar syncs back
    await docsMuteBtn.click();
    await expect(docsMuteBtn).toHaveAttribute('aria-pressed', 'false');
    await expect(docsMuteBtn).toContainText('Audio: On');

    await drawer.getByTestId('docs-close').click();
    await expect(topMuteBtn).toHaveAttribute('aria-pressed', 'false');
    await expect(topMuteBtn).toHaveText('🔊');

    guards.assertNoErrors();
  });

  test('.pfsave export produces timestamped archive and re-imports cleanly into SaveModal', async ({
    page,
  }) => {
    const guards = attachErrorGuards(page);
    await page.setViewportSize(IPHONE_15_PORTRAIT_VIEWPORT);
    await gotoFortress(page);

    await page.getByTestId('saves-btn').click();
    const saveModal = page.getByTestId('save-modal');
    await expect(saveModal).toBeVisible();

    // Save to Manual Slot 1
    const saveSlot1Btn = saveModal.getByTestId('save-slot-slot-1');
    await assertTouchTargetSize(saveSlot1Btn, 'save-slot-slot-1');
    await saveSlot1Btn.click();

    const exportBtn = saveModal.getByTestId('export-pfsave-slot-1');
    const loadBtn = saveModal.getByTestId('load-slot-slot-1');
    await expect(exportBtn).toBeEnabled({ timeout: 10_000 });
    await expect(loadBtn).toBeEnabled();

    // Export .pfsave and inspect downloaded bytes + filename
    const downloadPromise = page.waitForEvent('download');
    await exportBtn.click();
    const download = await downloadPromise;
    const filename = download.suggestedFilename();
    expect(filename).toMatch(/^pocket-fortress-.*\.pfsave$/);

    const stream = await download.createReadStream();
    const chunks: Buffer[] = [];
    for await (const chunk of stream) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    const exportedBytes = Buffer.concat(chunks);
    expect(exportedBytes.length).toBeGreaterThan(64);

    // Import the exported .pfsave buffer back through SaveModal
    const fileInput = saveModal.getByTestId('import-pfsave-input');
    await fileInput.setInputFiles({
      name: filename,
      mimeType: 'application/octet-stream',
      buffer: exportedBytes,
    });

    const statusEl = saveModal.getByTestId('save-status');
    await expect(statusEl).toContainText('Imported', { timeout: 10_000 });
    await expect(statusEl).toHaveClass(/save-status-ok/);

    await saveModal.getByTestId('save-close').click();
    await expect(saveModal).not.toBeVisible();

    guards.assertNoErrors();
  });
});
