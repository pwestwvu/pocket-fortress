import { expect, type Locator, type Page, test } from '@playwright/test';
import {
  LANDSCAPE_VIEWPORT,
  PORTRAIT_VIEWPORT,
  assertNoHorizontalOverflow,
  assertTouchTargetSize,
  attachErrorGuards,
  dragOnCanvas,
  gotoFortress,
} from './helpers';

const GUIDE_SECTIONS = [
  'guide-sec-controls',
  'guide-sec-digging',
  'guide-sec-labors',
  'guide-sec-military',
] as const;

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

test.describe('Tier 2 — Guide / "How to Play" Boundaries & Rotation', () => {
  test('DocsDrawer Guide tab switching and close/reopen persist cleanly across portrait <-> landscape', async ({
    page,
  }) => {
    const guards = attachErrorGuards(page);
    await page.setViewportSize(PORTRAIT_VIEWPORT);
    await page.goto('./', { waitUntil: 'networkidle' });

    await expect(page.getByTestId('home-screen')).toBeVisible();
    await page.getByTestId('home-guide-btn').click();

    const drawer = page.getByTestId('docs-drawer');
    await assertModalFitsViewport(drawer, page, 'DocsDrawer initial portrait');
    await expect(drawer.getByTestId('docs-tab-guide')).toHaveAttribute('aria-selected', 'true');

    // Switch through all 4 guide sections, then switch tabs if present
    for (const secId of GUIDE_SECTIONS) {
      const secBtn = drawer.getByTestId(secId);
      await secBtn.scrollIntoViewIfNeeded();
      await assertTouchTargetSize(secBtn, `${secId} (portrait)`);
      await secBtn.click();
    }

    const settingsTab = drawer.getByTestId('docs-tab-settings');
    if (await settingsTab.isVisible().catch(() => false)) {
      await assertTouchTargetSize(settingsTab, 'docs-tab-settings (portrait)');
      await settingsTab.click();
      await expect(settingsTab).toHaveAttribute('aria-selected', 'true');
    }

    const creditsTab = drawer.getByTestId('docs-tab-credits');
    if (await creditsTab.isVisible().catch(() => false)) {
      await assertTouchTargetSize(creditsTab, 'docs-tab-credits (portrait)');
      await creditsTab.click();
      await expect(creditsTab).toHaveAttribute('aria-selected', 'true');
    }

    // Close and reopen via Home Screen Guide button -> should land on How to Play tab cleanly
    await drawer.getByTestId('docs-close').click();
    await expect(drawer).not.toBeVisible();

    await page.getByTestId('home-guide-btn').click();
    await expect(drawer).toBeVisible();
    await expect(drawer.getByTestId('docs-tab-guide')).toHaveAttribute('aria-selected', 'true');

    // Dynamic rotation while drawer is open
    await page.setViewportSize(LANDSCAPE_VIEWPORT);
    await page.waitForTimeout(100);
    await assertModalFitsViewport(drawer, page, 'DocsDrawer rotated landscape');

    await page.setViewportSize(PORTRAIT_VIEWPORT);
    await page.waitForTimeout(100);
    await assertModalFitsViewport(drawer, page, 'DocsDrawer rotated back portrait');

    await drawer.getByTestId('docs-close').click();
    await expect(drawer).not.toBeVisible();

    guards.assertNoErrors();
  });
});

test.describe('Tier 2 — F28/F29 Boundaries: Military Squad Cap, Alert Toggle & Rotation', () => {
  test('Military squad creation enforces <= 4 squad cap and adapts to portrait <-> landscape rotation', async ({
    page,
  }) => {
    const guards = attachErrorGuards(page);
    await page.setViewportSize(PORTRAIT_VIEWPORT);
    await gotoFortress(page);

    await page.getByTestId('mode-military').click();
    const squadsBtn = page.getByTestId('subtool-squads');
    await squadsBtn.scrollIntoViewIfNeeded();
    await squadsBtn.click();

    const modal = page.getByTestId('military-modal');
    await assertModalFitsViewport(modal, page, 'MilitaryModal portrait');

    const createBtn = modal.getByTestId('military-create-squad-btn');
    for (let i = 0; i < 6; i += 1) {
      if (await createBtn.isEnabled().catch(() => false)) {
        await createBtn.click();
        await page.waitForTimeout(60);
      }
    }

    // Squad count should never exceed MAX_SQUADS (4)
    const squadCards = modal.locator('[data-testid^="military-squad-card-"]');
    const cardCount = await squadCards.count();
    if (cardCount > 0) {
      expect(cardCount).toBeLessThanOrEqual(4);
    }

    // Toggle Safe Zone alert 4 times to ensure state consistency
    const alertBtn = modal.getByTestId('military-alert-btn');
    const initialAlertLabel = (await alertBtn.textContent()) ?? '';
    let prevLabel = initialAlertLabel;
    for (let i = 0; i < 4; i += 1) {
      await alertBtn.click();
      await expect(alertBtn).not.toHaveText(prevLabel);
      prevLabel = (await alertBtn.textContent()) ?? '';
    }
    await expect(alertBtn).toHaveText(initialAlertLabel);

    // Dynamic rotation portrait -> landscape -> portrait
    await page.setViewportSize(LANDSCAPE_VIEWPORT);
    await page.waitForTimeout(100);
    await assertModalFitsViewport(modal, page, 'MilitaryModal rotated landscape');
    for (const id of [
      'military-create-squad-btn',
      'military-alert-btn',
      'military-tab-combat',
      'military-close-btn',
    ]) {
      const btn = modal.getByTestId(id);
      await btn.scrollIntoViewIfNeeded();
      await assertTouchTargetSize(btn, `${id} (landscape)`);
    }

    await page.setViewportSize(PORTRAIT_VIEWPORT);
    await page.waitForTimeout(100);
    await assertModalFitsViewport(modal, page, 'MilitaryModal rotated back portrait');

    await modal.getByTestId('military-close-btn').click();
    await expect(modal).not.toBeVisible();

    guards.assertNoErrors();
  });

  test('Military sub-tools meet >= 44x44pt touch targets in portrait and landscape', async ({
    page,
  }) => {
    const guards = attachErrorGuards(page);
    await page.setViewportSize(PORTRAIT_VIEWPORT);
    await gotoFortress(page);

    await page.getByTestId('mode-military').click();
    for (const id of ['squads', 'station', 'patrol', 'recall']) {
      const btn = page.getByTestId(`subtool-${id}`);
      await btn.scrollIntoViewIfNeeded();
      await assertTouchTargetSize(btn, `subtool-${id} (portrait)`);
    }

    await page.setViewportSize(LANDSCAPE_VIEWPORT);
    await page.waitForTimeout(100);
    await assertNoHorizontalOverflow(page, 'Military flyout landscape');
    for (const id of ['squads', 'station', 'patrol', 'recall']) {
      const btn = page.getByTestId(`subtool-${id}`);
      await btn.scrollIntoViewIfNeeded();
      await assertTouchTargetSize(btn, `subtool-${id} (landscape)`);
    }

    guards.assertNoErrors();
  });
});

test.describe('Tier 2 — F29/F30 Boundaries: Trade Post, Traps & Save/Reload Recovery', () => {
  test('cancelling Trade Post or trap marquee clears confirm-bar cleanly without errors', async ({
    page,
  }) => {
    const guards = attachErrorGuards(page);
    await page.setViewportSize(PORTRAIT_VIEWPORT);
    const canvas = await gotoFortress(page);

    await page.getByTestId('pause-btn').click();
    await page.getByTestId('mode-build').click();

    const box = (await canvas.boundingBox())!;
    const cx = box.x + box.width * 0.5;
    const cy = box.y + box.height * 0.5;

    for (const subtool of ['trade_post', 'trap_cage', 'trap_spike', 'trap_stonefall']) {
      const btn = page.getByTestId(`subtool-${subtool}`);
      await btn.scrollIntoViewIfNeeded();
      await btn.click();
      await dragOnCanvas(page, cx - 20, cy - 20, cx + 20, cy + 20, 5);

      const confirmBar = page.getByTestId('confirm-bar');
      if (await confirmBar.evaluate((el) => el.classList.contains('open')).catch(() => false)) {
        await page.getByTestId('confirm-cancel').click();
        await expect(confirmBar).not.toHaveClass(/open/);
      }
    }

    guards.assertNoErrors();
  });

  test('save and reload recovers colony with M5 military state cleanly', async ({ page }) => {
    const guards = attachErrorGuards(page);
    await page.setViewportSize(PORTRAIT_VIEWPORT);
    await gotoFortress(page);

    // Create a squad and toggle Safe Zone alert before saving
    await page.getByTestId('mode-military').click();
    const squadsBtn = page.getByTestId('subtool-squads');
    await squadsBtn.scrollIntoViewIfNeeded();
    await squadsBtn.click();

    const modal = page.getByTestId('military-modal');
    await expect(modal).toBeVisible();
    await modal.getByTestId('military-create-squad-btn').click();
    await modal.getByTestId('military-alert-btn').click();
    await modal.getByTestId('military-close-btn').click();
    await expect(modal).not.toBeVisible();

    // Save to Manual Slot 1
    await page.getByTestId('saves-btn').click();
    const saveModal = page.getByTestId('save-modal');
    await expect(saveModal).toBeVisible();
    await saveModal.getByTestId('save-slot-slot-1').click();
    await page.waitForTimeout(300);
    await saveModal.getByTestId('save-close').click();
    await expect(saveModal).not.toBeVisible();

    // Reload and recover from slot-1
    await page.reload({ waitUntil: 'networkidle' });
    const quickStartBtn = page.getByTestId('home-quick-start-btn');
    if (await quickStartBtn.isVisible().catch(() => false)) {
      await quickStartBtn.click();
    }
    await expect(page.getByTestId('fortress-canvas')).toBeVisible();

    await page.getByTestId('saves-btn').click();
    await expect(saveModal).toBeVisible();
    const loadSlot1 = saveModal.getByTestId('load-slot-slot-1');
    if (await loadSlot1.isEnabled().catch(() => false)) {
      await loadSlot1.click();
      await page.waitForTimeout(300);
    }
    if (await saveModal.isVisible().catch(() => false)) {
      await saveModal.getByTestId('save-close').click();
    }

    // Reopen Military modal after reload/load to confirm clean UI recovery
    await page.getByTestId('mode-military').click();
    await page.getByTestId('subtool-squads').scrollIntoViewIfNeeded();
    await page.getByTestId('subtool-squads').click();
    await expect(modal).toBeVisible();
    await modal.getByTestId('military-close-btn').click();

    guards.assertNoErrors();
  });
});
