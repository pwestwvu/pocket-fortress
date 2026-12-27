import { expect, type Locator, type Page, test } from '@playwright/test';
import { attachErrorGuards, dragOnCanvas, gotoFortress } from './helpers';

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

async function openWorkshopModal(page: Page): Promise<Locator> {
  await page.getByTestId('mode-orders').click();
  await selectSubtool(page, 'workshops');
  const modal = page.getByTestId('workshop-modal');
  await expect(modal).toBeVisible();
  return modal;
}

async function placeZoneAndOpenModal(
  page: Page,
  canvas: Locator,
  subtool = 'farm_plot',
): Promise<Locator> {
  await page.getByTestId('pause-btn').click();
  await page.getByTestId('mode-zone').click();
  await selectSubtool(page, subtool);
  await dragAndConfirm(page, canvas, 64, 64);
  await page.waitForTimeout(300);

  const modal = page.getByTestId('zone-modal');
  if (await modal.isVisible().catch(() => false)) {
    return modal;
  }

  // Fallback: open ZoneModal via Manage Zones subtool if modal did not auto-open
  const flyout = page.getByTestId('subtool-flyout');
  if (!(await flyout.evaluate((el) => el.classList.contains('open')))) {
    await page.getByTestId('mode-zone').click();
  }
  await selectSubtool(page, 'manage_zones');
  await expect(modal).toBeVisible();
  return modal;
}

test.describe('Tier 1 — F22/F23: Workshops, Order Queues, Standing Orders & Kitchen', () => {
  test('Build mode exposes workshop & furniture sub-tools cleanly', async ({ page }) => {
    const guards = attachErrorGuards(page);
    await gotoFortress(page);

    await page.getByTestId('mode-build').click();
    await expect(page.getByTestId('mode-build')).toHaveAttribute('aria-pressed', 'true');

    for (const subtool of [
      'wall',
      'floor',
      'door',
      'woodwright',
      'stonecutter',
      'brewery',
      'kitchen',
      'bunk',
      'table',
    ]) {
      await selectSubtool(page, subtool);
    }

    guards.assertNoErrors();
  });

  test('Orders -> Workshops opens WorkshopModal with Standing Orders and Kitchen tabs', async ({
    page,
  }) => {
    const guards = attachErrorGuards(page);
    await gotoFortress(page);

    const modal = await openWorkshopModal(page);
    await expect(modal.getByTestId('workshop-list')).toBeVisible();
    await expect(modal.getByTestId('workshop-standing-tab')).toBeVisible();
    await expect(modal.getByTestId('workshop-kitchen-tab')).toBeVisible();
    await expect(modal.getByTestId('workshop-close-btn')).toBeVisible();

    await modal.getByTestId('workshop-standing-tab').click();
    await expect(modal).toBeVisible();

    await modal.getByTestId('workshop-kitchen-tab').click();
    await expect(modal).toBeVisible();

    await modal.getByTestId('workshop-close-btn').click();
    await expect(modal).not.toBeVisible();

    guards.assertNoErrors();
  });

  test('Orders -> Standing opens WorkshopModal directly on Standing Orders view', async ({
    page,
  }) => {
    const guards = attachErrorGuards(page);
    await gotoFortress(page);

    await page.getByTestId('mode-orders').click();
    await selectSubtool(page, 'standing');

    const modal = page.getByTestId('workshop-modal');
    await expect(modal).toBeVisible();
    await expect(modal.getByTestId('workshop-standing-tab')).toBeVisible();

    await modal.getByTestId('workshop-close-btn').click();
    await expect(modal).not.toBeVisible();

    guards.assertNoErrors();
  });
});

test.describe('Tier 1 — F24/F25: Zones, Rooms & 4-Season Farming', () => {
  test('Zone mode exposes room/zone and farm plot sub-tools', async ({ page }) => {
    const guards = attachErrorGuards(page);
    await gotoFortress(page);

    await page.getByTestId('mode-zone').click();
    await expect(page.getByTestId('mode-zone')).toHaveAttribute('aria-pressed', 'true');

    for (const subtool of [
      'bedroom',
      'dormitory',
      'dining_hall',
      'meeting_hall',
      'safe_zone',
      'farm_plot',
      'manage_zones',
    ]) {
      await selectSubtool(page, subtool);
    }

    guards.assertNoErrors();
  });

  test('places a Farm Plot zone and exposes seasonal crop selector in ZoneModal', async ({
    page,
  }) => {
    const guards = attachErrorGuards(page);
    const canvas = await gotoFortress(page);

    const modal = await placeZoneAndOpenModal(page, canvas, 'farm_plot');
    await expect(modal.getByTestId('zone-list')).toBeVisible();

    const cropSelect = modal.getByTestId('zone-farm-crop-select').first();
    await cropSelect.scrollIntoViewIfNeeded();
    await expect(cropSelect).toBeVisible();

    const options = await cropSelect.locator('option').allTextContents();
    expect(options.length).toBeGreaterThanOrEqual(2);

    await modal.getByTestId('zone-close-btn').click();
    await expect(modal).not.toBeVisible();

    guards.assertNoErrors();
  });

  test('places a Dormitory/Bedroom zone and allows delete in ZoneModal', async ({ page }) => {
    const guards = attachErrorGuards(page);
    const canvas = await gotoFortress(page);

    const modal = await placeZoneAndOpenModal(page, canvas, 'dormitory');
    await expect(modal.getByTestId('zone-list')).toBeVisible();

    const deleteBtn = modal.getByTestId('zone-delete-btn').first();
    await deleteBtn.scrollIntoViewIfNeeded();
    await expect(deleteBtn).toBeVisible();
    await deleteBtn.click();

    await modal.getByTestId('zone-close-btn').click();
    await expect(modal).not.toBeVisible();

    guards.assertNoErrors();
  });
});

test.describe('Tier 1 — F26: Settler Needs, Stress, Thoughts & Skills Inspection', () => {
  test('inspecting a settler displays Needs, Mood/Stress, and Skills details', async ({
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
    const offsets: Array<[number, number]> = [];
    for (let r = 0; r <= 128; r += 32) {
      for (let dy = -96; dy <= 96; dy += 32) {
        for (let dx = -128; dx <= 128; dx += 32) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) === r) {
            offsets.push([dx, dy]);
          }
        }
      }
    }

    const isLandscape = (page.viewportSize()?.width ?? 0) > (page.viewportSize()?.height ?? 0);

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
        break;
      }
    }

    await expect(inspectSheet).toHaveClass(/open/);
    await expect(inspectLaborsBtn).toBeVisible();

    const sheetText = (await inspectSheet.textContent()) ?? '';
    expect(sheetText).toMatch(/Drink|Thirst/i);
    expect(sheetText).toMatch(/Food|Hunger/i);
    expect(sheetText).toMatch(/Mood|Stress/i);

    await inspectCloseBtn.click();
    await expect(inspectSheet).not.toHaveClass(/open/);

    guards.assertNoErrors();
  });
});
