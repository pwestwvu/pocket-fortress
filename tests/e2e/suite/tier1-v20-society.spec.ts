import { expect, type Locator, type Page, test } from '@playwright/test';
import {
  assertNoHorizontalOverflow,
  assertTouchTargetSize,
  attachErrorGuards,
  dragOnCanvas,
  gotoFortress,
} from './helpers';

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
  offsetX: number,
  offsetY: number,
  dx = 48,
  dy = 48,
): Promise<void> {
  const box = (await canvas.boundingBox())!;
  const cx = box.x + box.width * 0.5 + offsetX;
  const cy = box.y + box.height * 0.5 + offsetY;
  await dragOnCanvas(page, cx - dx / 2, cy - dy / 2, cx + dx / 2, cy + dy / 2, 6);

  const confirmBar = page.getByTestId('confirm-bar');
  await expect(confirmBar).toHaveClass(/open/);
  await page.getByTestId('confirm-apply').click();
  await expect(confirmBar).not.toHaveClass(/open/);
}

async function openZoneModal(page: Page): Promise<Locator> {
  const modal = page.getByTestId('zone-modal');
  if (await modal.isVisible().catch(() => false)) {
    return modal;
  }
  const flyout = page.getByTestId('subtool-flyout');
  if (!(await flyout.evaluate((el) => el.classList.contains('open')))) {
    await page.getByTestId('mode-zone').click();
  }
  await selectSubtool(page, 'manage_zones');
  await expect(modal).toBeVisible();
  return modal;
}

test.describe('Tier 1 — v2.0 Living Society, Visitors, Politics & Justice', () => {
  test('SocietyModal tabs, office assignment, hit targets & zero overflow', async ({ page }) => {
    const guards = attachErrorGuards(page);
    await gotoFortress(page);

    await page.getByTestId('pause-btn').click();
    await page.getByTestId('mode-orders').click();
    const societySubtool = await selectSubtool(page, 'society');
    await assertTouchTargetSize(societySubtool, 'subtool-society');

    const modal = page.getByTestId('society-modal');
    await expect(modal).toBeVisible();
    await assertNoHorizontalOverflow(page, 'SocietyModal (Offices)');

    const tabOffices = modal.getByTestId('society-tab-offices');
    const tabPetitions = modal.getByTestId('society-tab-petitions');
    const tabChronicle = modal.getByTestId('society-tab-chronicle');
    const closeBtn = modal.getByTestId('society-close-btn');

    await assertTouchTargetSize(tabOffices, 'society-tab-offices');
    await assertTouchTargetSize(tabPetitions, 'society-tab-petitions');
    await assertTouchTargetSize(tabChronicle, 'society-tab-chronicle');
    await assertTouchTargetSize(closeBtn, 'society-close-btn');

    await expect(tabOffices).toHaveAttribute('aria-selected', 'true');
    await expect(modal.getByTestId('society-body')).toContainText('Colony Standing');
    await expect(modal.getByTestId('society-body')).toContainText('Civic Offices & Nobles');

    // Assign Trade Broker if select is rendered
    const brokerSelect = modal.getByTestId('society-office-select-broker');
    await brokerSelect.scrollIntoViewIfNeeded();
    await assertTouchTargetSize(brokerSelect, 'society-office-select-broker');
    const optionsCount = await brokerSelect.locator('option').count();
    expect(optionsCount).toBeGreaterThan(1);
    const secondValue = await brokerSelect.locator('option').nth(1).getAttribute('value');
    expect(secondValue).toBeTruthy();
    await brokerSelect.selectOption(secondValue!);
    await expect(brokerSelect).toHaveValue(secondValue!);

    // Switch to Petitions & Justice tab
    await tabPetitions.click();
    await expect(tabPetitions).toHaveAttribute('aria-selected', 'true');
    await expect(modal.getByTestId('society-body')).toContainText('Petitions');
    await expect(modal.getByTestId('society-body')).toContainText('Justice & Crimes');
    await assertNoHorizontalOverflow(page, 'SocietyModal (Petitions & Justice)');

    // Switch to Chronicle & Bonds tab
    await tabChronicle.click();
    await expect(tabChronicle).toHaveAttribute('aria-selected', 'true');
    await expect(modal.getByTestId('society-body')).toContainText('Memorials & Restless Shades');
    await expect(modal.getByTestId('society-body')).toContainText('Visitors & Autonomous Residents');
    await expect(modal.getByTestId('society-body')).toContainText('Notable Social Bonds');
    await expect(modal.getByTestId('society-body')).toContainText('Settlement Chronicle');
    await assertNoHorizontalOverflow(page, 'SocietyModal (Chronicle & Bonds)');

    await closeBtn.click();
    await expect(modal).not.toBeVisible();
    guards.assertNoErrors();
  });

  test('ZoneModal exposes Tavern, Temple, Office, Guardroom presets and Open to Visitors toggle', async ({
    page,
  }) => {
    const guards = attachErrorGuards(page);
    const canvas = await gotoFortress(page);

    await page.getByTestId('pause-btn').click();
    await page.getByTestId('mode-zone').click();

    // Verify new v2.0 zone subtool presets exist and meet >= 44pt hit target
    for (const preset of ['tavern', 'temple', 'guildhall', 'office', 'guardroom']) {
      const btn = await selectSubtool(page, preset);
      await assertTouchTargetSize(btn, `subtool-${preset}`);
    }

    // Place Tavern, Temple, Office, and Guardroom zones
    const placements: Array<{ id: string; label: string; ox: number; oy: number }> = [
      { id: 'tavern', label: 'Tavern', ox: -64, oy: -48 },
      { id: 'temple', label: 'Temple', ox: 64, oy: -48 },
      { id: 'office', label: 'Office', ox: -64, oy: 48 },
      { id: 'guardroom', label: 'Guardroom', ox: 64, oy: 48 },
    ];

    for (const p of placements) {
      const flyout = page.getByTestId('subtool-flyout');
      if (!(await flyout.evaluate((el) => el.classList.contains('open')))) {
        await page.getByTestId('mode-zone').click();
      }
      await selectSubtool(page, p.id);
      await dragAndConfirm(page, canvas, p.ox, p.oy, 48, 48);
      await page.waitForTimeout(200);

      // Dismiss auto-opened ZoneModal between placements if needed
      const modal = page.getByTestId('zone-modal');
      if (await modal.isVisible().catch(() => false)) {
        await modal.getByTestId('zone-close-btn').click();
        await expect(modal).not.toBeVisible();
      }
    }

    const zoneModal = await openZoneModal(page);
    await assertNoHorizontalOverflow(page, 'ZoneModal (v2.0 presets)');
    await assertTouchTargetSize(zoneModal.getByTestId('zone-close-btn'), 'zone-close-btn');

    const modalText = (await zoneModal.textContent()) ?? '';
    expect(modalText).toContain('Tavern');
    expect(modalText).toContain('Temple');
    expect(modalText).toContain('Office');
    expect(modalText).toContain('Guardroom');

    // Verify furniture checklist and Open to Visitors toggle on community zones
    const checklists = zoneModal.locator('[data-testid^="zone-checklist-"]');
    const checklistCount = await checklists.count();
    expect(checklistCount).toBeGreaterThanOrEqual(4); // Tavern, Temple, Office, Guardroom
    for (let i = 0; i < checklistCount; i++) {
      const checklistText = (await checklists.nth(i).textContent()) ?? '';
      expect(checklistText).toMatch(/Missing furniture:|✓ Required furniture installed/);
    }

    const visitorToggles = zoneModal.locator('[data-testid^="zone-visitor-toggle-"]');
    const toggleCount = await visitorToggles.count();
    expect(toggleCount).toBeGreaterThanOrEqual(2); // Tavern + Temple

    const firstToggle = visitorToggles.first();
    await firstToggle.scrollIntoViewIfNeeded();
    await assertTouchTargetSize(firstToggle, 'zone-visitor-toggle');
    const beforePressed = await firstToggle.getAttribute('aria-pressed');
    await firstToggle.click();
    await page.waitForTimeout(150);
    const expectedAfter = beforePressed === 'true' ? 'false' : 'true';
    await expect(firstToggle).toHaveAttribute('aria-pressed', expectedAfter);

    await zoneModal.getByTestId('zone-close-btn').click();
    await expect(zoneModal).not.toBeVisible();
    guards.assertNoErrors();
  });

  test('InspectSheet displays settler personality Traits and social Bonds', async ({ page }) => {
    test.setTimeout(45_000);
    const guards = attachErrorGuards(page);
    const canvas = await gotoFortress(page);

    // Let sim advance >= 5 ticks at 1x speed so nearby off-shift settlers socialize and form bonds
    await page.waitForTimeout(800);

    await page.getByTestId('pause-btn').click();
    await page.getByTestId('z-surface').click();
    await expect(page.getByTestId('z-label')).toHaveText('Z 0');
    await page.waitForTimeout(200);

    await page.getByTestId('mode-look').click();
    const box = (await canvas.boundingBox())!;
    const cx = box.x + box.width * 0.5;
    const cy = box.y + box.height * 0.5;

    const inspectSheet = page.getByTestId('inspect-sheet');
    const inspectLaborsBtn = page.getByTestId('inspect-labors-btn');
    const inspectCloseBtn = page.getByTestId('inspect-close');
    const isLandscape = (page.viewportSize()?.width ?? 0) > (page.viewportSize()?.height ?? 0);

    const offsets: Array<[number, number]> = [];
    for (let r = 0; r <= 128; r += 32) {
      for (let dy = -64; dy <= 64; dy += 32) {
        for (let dx = -128; dx <= 128; dx += 32) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) === r) {
            offsets.push([dx, dy]);
          }
        }
      }
    }

    for (const [ox, oy] of offsets) {
      if (await inspectSheet.evaluate((el) => el.classList.contains('open'))) {
        await inspectCloseBtn.click();
        await expect(inspectSheet).not.toHaveClass(/open/);
        if (isLandscape && ox > 32) {
          await page.waitForTimeout(220);
        }
      }
      await page.mouse.click(cx + ox, cy + oy);
      await page.waitForTimeout(60);
      if (await inspectLaborsBtn.isVisible().catch(() => false)) {
        const text = (await page.getByTestId('inspect-details').textContent()) ?? '';
        if (text.includes('Bonds:')) {
          break;
        }
      }
    }

    await expect(inspectSheet).toHaveClass(/open/);
    await expect(inspectLaborsBtn).toBeVisible();
    const detailsText = (await page.getByTestId('inspect-details').textContent()) ?? '';
    expect(detailsText).toContain('Traits:');
    expect(detailsText).toContain('Bonds:');
    await assertNoHorizontalOverflow(page, 'InspectSheet (Settler Traits & Bonds)');

    await inspectCloseBtn.click();
    await expect(inspectSheet).not.toHaveClass(/open/);
    guards.assertNoErrors();
  });

  test('DocsDrawer includes Society & Politics guide with >= 44pt touch target', async ({
    page,
  }) => {
    const guards = attachErrorGuards(page);
    await gotoFortress(page);

    await page.getByTestId('docs-btn').click();
    const drawer = page.getByTestId('docs-drawer');
    await expect(drawer).toBeVisible();
    await drawer.getByTestId('docs-tab-guide').click();
    const societyGuideBtn = drawer.getByTestId('guide-sec-society');
    await assertTouchTargetSize(societyGuideBtn, 'guide-sec-society');
    await societyGuideBtn.click();
    await expect(drawer.getByTestId('guide-active-card')).toContainText('Offices, Nobles & Mandates');
    await assertNoHorizontalOverflow(page, 'DocsDrawer (Society Guide)');

    await drawer.getByTestId('docs-close').click();
    await expect(drawer).not.toHaveClass(/open/);
    guards.assertNoErrors();
  });
});
