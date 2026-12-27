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

const GUIDE_SECTION_IDS = [
  'guide-sec-controls',
  'guide-sec-digging',
  'guide-sec-labors',
  'guide-sec-military',
] as const;

const M5_BUILD_SUBTOOLS = [
  'trade_post',
  'trap_cage',
  'trap_spike',
  'trap_stonefall',
] as const;

async function selectSubtool(page: Page, id: string): Promise<Locator> {
  const btn = page.getByTestId(`subtool-${id}`);
  await btn.scrollIntoViewIfNeeded();
  await expect(btn).toBeVisible();
  await btn.click();
  return btn;
}

async function openMilitaryModal(page: Page): Promise<Locator> {
  await page.getByTestId('mode-military').click();
  await expect(page.getByTestId('mode-military')).toHaveAttribute('aria-pressed', 'true');
  await selectSubtool(page, 'squads');
  const modal = page.getByTestId('military-modal');
  await expect(modal).toBeVisible();
  return modal;
}

test.describe('Tier 1 — Guide / "How to Play" (Home Screen & In-Game Menu)', () => {
  test('Home Screen Guide button opens DocsDrawer on How to Play tab and switches all 4 guide sections', async ({
    page,
  }) => {
    const guards = attachErrorGuards(page);
    await page.setViewportSize(PORTRAIT_VIEWPORT);
    await page.goto('./', { waitUntil: 'networkidle' });

    await expect(page.getByTestId('home-screen')).toBeVisible();
    const guideBtn = page.getByTestId('home-guide-btn');
    await guideBtn.scrollIntoViewIfNeeded();
    await assertTouchTargetSize(guideBtn, 'home-guide-btn (portrait)');
    await guideBtn.click();

    const drawer = page.getByTestId('docs-drawer');
    await expect(drawer).toBeVisible();
    await assertNoHorizontalOverflow(page, 'DocsDrawer How to Play portrait');

    const guideTab = drawer.getByTestId('docs-tab-guide');
    await assertTouchTargetSize(guideTab, 'docs-tab-guide (portrait)');
    await expect(guideTab).toHaveAttribute('aria-selected', 'true');

    for (const secId of GUIDE_SECTION_IDS) {
      const secBtn = drawer.getByTestId(secId);
      await secBtn.scrollIntoViewIfNeeded();
      await assertTouchTargetSize(secBtn, `${secId} (portrait)`);
      await secBtn.click();
      await assertNoHorizontalOverflow(page, `DocsDrawer section ${secId}`);
    }

    const closeBtn = drawer.getByTestId('docs-close');
    await assertTouchTargetSize(closeBtn, 'docs-close (portrait)');
    await closeBtn.click();
    await expect(drawer).not.toBeVisible();

    guards.assertNoErrors();
  });

  test('In-game menu opens DocsDrawer with How to Play tab and 4 guide sections in portrait and landscape', async ({
    page,
  }) => {
    const guards = attachErrorGuards(page);
    await page.setViewportSize(PORTRAIT_VIEWPORT);
    await gotoFortress(page);

    const menuBtn = page.getByTestId('docs-btn');
    await assertTouchTargetSize(menuBtn, 'in-game docs-btn (portrait)');
    await menuBtn.click();

    const drawer = page.getByTestId('docs-drawer');
    await expect(drawer).toBeVisible();

    const guideTab = drawer.getByTestId('docs-tab-guide');
    await assertTouchTargetSize(guideTab, 'docs-tab-guide (in-game portrait)');
    await guideTab.click();

    for (const secId of GUIDE_SECTION_IDS) {
      const secBtn = drawer.getByTestId(secId);
      await secBtn.scrollIntoViewIfNeeded();
      await assertTouchTargetSize(secBtn, `${secId} (in-game portrait)`);
      await secBtn.click();
    }

    await page.setViewportSize(LANDSCAPE_VIEWPORT);
    await page.waitForTimeout(100);
    await expect(drawer).toBeVisible();
    await assertNoHorizontalOverflow(page, 'DocsDrawer How to Play landscape');

    for (const secId of GUIDE_SECTION_IDS) {
      const secBtn = drawer.getByTestId(secId);
      await secBtn.scrollIntoViewIfNeeded();
      await assertTouchTargetSize(secBtn, `${secId} (in-game landscape)`);
      await secBtn.click();
    }

    await drawer.getByTestId('docs-close').click();
    await expect(drawer).not.toBeVisible();

    guards.assertNoErrors();
  });
});

test.describe('Tier 1 — F28/F29: Military Squads, Safe Zone Alert & Combat Log', () => {
  test('Military -> Squads creates a squad, toggles Safe Zone alert, views Combat Log, and closes cleanly', async ({
    page,
  }) => {
    const guards = attachErrorGuards(page);
    await page.setViewportSize(PORTRAIT_VIEWPORT);
    await gotoFortress(page);

    const modal = await openMilitaryModal(page);
    await assertNoHorizontalOverflow(page, 'MilitaryModal portrait');

    const createBtn = modal.getByTestId('military-create-squad-btn');
    await assertTouchTargetSize(createBtn, 'military-create-squad-btn (portrait)');
    await createBtn.click();

    const alertBtn = modal.getByTestId('military-alert-btn');
    await assertTouchTargetSize(alertBtn, 'military-alert-btn (portrait)');
    const beforeAlertText = (await alertBtn.textContent()) ?? '';
    await alertBtn.click();
    const afterAlertText = (await alertBtn.textContent()) ?? '';
    expect(afterAlertText).not.toBe(beforeAlertText);

    const combatTab = modal.getByTestId('military-tab-combat');
    await assertTouchTargetSize(combatTab, 'military-tab-combat (portrait)');
    await combatTab.click();
    await expect(modal).toBeVisible();
    await assertNoHorizontalOverflow(page, 'MilitaryModal Combat Log portrait');

    const closeBtn = modal.getByTestId('military-close-btn');
    await assertTouchTargetSize(closeBtn, 'military-close-btn (portrait)');
    await closeBtn.click();
    await expect(modal).not.toBeVisible();

    guards.assertNoErrors();
  });

  test('Military modal controls meet >= 44x44pt touch targets with zero overflow in landscape', async ({
    page,
  }) => {
    const guards = attachErrorGuards(page);
    await page.setViewportSize(LANDSCAPE_VIEWPORT);
    await gotoFortress(page);

    const modal = await openMilitaryModal(page);
    await assertNoHorizontalOverflow(page, 'MilitaryModal landscape');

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

    await modal.getByTestId('military-close-btn').click();
    await expect(modal).not.toBeVisible();

    guards.assertNoErrors();
  });
});

test.describe('Tier 1 — F29/F30: Trade Post & Passive Traps in Build Mode', () => {
  test('Build flyout exposes trade_post, trap_cage, trap_spike, and trap_stonefall with >= 44x44pt targets', async ({
    page,
  }) => {
    const guards = attachErrorGuards(page);
    await page.setViewportSize(PORTRAIT_VIEWPORT);
    await gotoFortress(page);

    await page.getByTestId('mode-build').click();
    await expect(page.getByTestId('mode-build')).toHaveAttribute('aria-pressed', 'true');

    for (const id of M5_BUILD_SUBTOOLS) {
      const btn = page.getByTestId(`subtool-${id}`);
      await btn.scrollIntoViewIfNeeded();
      await assertTouchTargetSize(btn, `subtool-${id} (portrait)`);
    }

    await page.setViewportSize(LANDSCAPE_VIEWPORT);
    await page.waitForTimeout(100);
    await assertNoHorizontalOverflow(page, 'Build flyout M5 subtools landscape');

    for (const id of M5_BUILD_SUBTOOLS) {
      const btn = page.getByTestId(`subtool-${id}`);
      await btn.scrollIntoViewIfNeeded();
      await assertTouchTargetSize(btn, `subtool-${id} (landscape)`);
    }

    guards.assertNoErrors();
  });

  test('placing a Trade Post via Build -> trade_post completes cleanly without errors', async ({
    page,
  }) => {
    const guards = attachErrorGuards(page);
    await page.setViewportSize(PORTRAIT_VIEWPORT);
    const canvas = await gotoFortress(page);

    await page.getByTestId('pause-btn').click();
    await page.getByTestId('mode-build').click();
    await selectSubtool(page, 'trade_post');

    const box = (await canvas.boundingBox())!;
    const cx = box.x + box.width * 0.5;
    const cy = box.y + box.height * 0.5;
    await dragOnCanvas(page, cx - 24, cy - 24, cx + 24, cy + 24, 6);

    const confirmBar = page.getByTestId('confirm-bar');
    if (await confirmBar.evaluate((el) => el.classList.contains('open')).catch(() => false)) {
      await page.getByTestId('confirm-apply').click();
      await expect(confirmBar).not.toHaveClass(/open/);
    }

    await assertNoHorizontalOverflow(page, 'Trade Post placement portrait');
    guards.assertNoErrors();
  });
});
