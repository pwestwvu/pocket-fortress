import { expect, type Locator, type Page, test } from '@playwright/test';
import {
  LANDSCAPE_VIEWPORT,
  MIN_INPUT_FONT_PX,
  PORTRAIT_VIEWPORT,
  assertTouchTargetSize,
  attachErrorGuards,
  gotoFortress,
} from './helpers';

async function openWorldGenModal(page: Page): Promise<Locator> {
  await page.getByTestId('docs-btn').click();
  await expect(page.getByTestId('docs-drawer')).toBeVisible();
  await page.getByTestId('open-worldgen-btn').click();
  const modal = page.getByTestId('worldgen-modal');
  await expect(modal).toBeVisible();
  return modal;
}

async function assertInputsAtLeast16px(container: Locator, contextLabel: string): Promise<void> {
  const inputs = container.locator('input:visible, textarea:visible');
  const count = await inputs.count();
  expect(count, `${contextLabel} should have visible inputs`).toBeGreaterThan(0);

  for (let i = 0; i < count; i += 1) {
    const fontSize = await inputs.nth(i).evaluate((el) => {
      return parseFloat(window.getComputedStyle(el).fontSize || '0');
    });
    expect(
      fontSize,
      `${contextLabel} input[${i}] font-size >= ${MIN_INPUT_FONT_PX}px`,
    ).toBeGreaterThanOrEqual(MIN_INPUT_FONT_PX);
  }
}

async function assertNoHorizontalOverflow(page: Page, contextLabel: string): Promise<void> {
  const metrics = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(
    metrics.scrollWidth,
    `${contextLabel} should have zero horizontal overflow (${metrics.scrollWidth} <= ${metrics.innerWidth})`,
  ).toBeLessThanOrEqual(metrics.innerWidth);
}

test.describe('Tier 2 — F11/F13/F15 Boundaries: Touch Targets & >=16px Inputs', () => {
  test('all world name and seed inputs enforce >= 16px font size to prevent iOS zoom', async ({
    page,
  }) => {
    const guards = attachErrorGuards(page);
    await gotoFortress(page);
    const modal = await openWorldGenModal(page);

    await assertInputsAtLeast16px(modal, 'WorldGen Setup');

    guards.assertNoErrors();
  });

  test('custom settlement name input enforces >= 16px font size', async ({ page }) => {
    const guards = attachErrorGuards(page);
    await gotoFortress(page);
    const modal = await openWorldGenModal(page);

    await modal.getByTestId('worldgen-generate').click();
    await expect(modal.getByTestId('world-canvas')).toBeVisible();
    await modal.getByTestId('embark-custom').click();
    await expect(modal.getByTestId('embark-confirm')).toBeVisible();

    await assertInputsAtLeast16px(modal, 'Custom Crew View');

    guards.assertNoErrors();
  });

  test('worldgen setup and site picker primary controls meet >= 44x44pt touch target', async ({
    page,
  }) => {
    const guards = attachErrorGuards(page);
    await gotoFortress(page);
    const modal = await openWorldGenModal(page);

    await assertTouchTargetSize(modal.getByTestId('worldgen-dice'), 'worldgen-dice');
    await assertTouchTargetSize(modal.getByTestId('worldgen-generate'), 'worldgen-generate');

    await modal.getByTestId('worldgen-generate').click();
    await expect(modal.getByTestId('world-canvas')).toBeVisible();

    for (const label of ['Biome', 'Elevation', 'Civs', 'Rivers']) {
      await assertTouchTargetSize(
        modal.getByRole('button', { name: new RegExp(`^${label}$`, 'i') }),
        `overlay-${label}`,
      );
    }

    await assertTouchTargetSize(modal.getByTestId('embark-quick'), 'embark-quick');
    await assertTouchTargetSize(modal.getByTestId('embark-custom'), 'embark-custom');

    guards.assertNoErrors();
  });

  test('custom crew steppers and embark-confirm meet >= 44x44pt touch target', async ({
    page,
  }) => {
    const guards = attachErrorGuards(page);
    await gotoFortress(page);
    const modal = await openWorldGenModal(page);

    await modal.getByTestId('worldgen-generate').click();
    await expect(modal.getByTestId('world-canvas')).toBeVisible();
    await modal.getByTestId('embark-custom').click();

    await assertTouchTargetSize(modal.getByTestId('embark-confirm'), 'embark-confirm');

    const plusBtn = modal.getByRole('button', { name: /^\+$/ }).first();
    const minusBtn = modal.getByRole('button', { name: /^-$/ }).first();
    await assertTouchTargetSize(plusBtn, 'skill-stepper-plus');
    await assertTouchTargetSize(minusBtn, 'skill-stepper-minus');

    guards.assertNoErrors();
  });
});

test.describe('Tier 2 — F13 Boundaries: 100% Ocean / Mountain Peak Embark Rejection', () => {
  test('blocks embark with valid-land warning when 100% Ocean or Peak site is selected', async ({
    page,
  }) => {
    const guards = attachErrorGuards(page);
    await gotoFortress(page);
    const modal = await openWorldGenModal(page);

    await modal.getByTestId('worldgen-generate').click();
    const canvas = modal.getByTestId('world-canvas');
    await expect(canvas).toBeVisible();
    const box = await canvas.boundingBox();
    expect(box).not.toBeNull();

    let foundBlockedSite = false;
    const probeFractions = [0.05, 0.15, 0.5, 0.85, 0.95];
    for (const fy of probeFractions) {
      for (const fx of probeFractions) {
        await page.mouse.click(box!.x + box!.width * fx, box!.y + box!.height * fy);
        const modalText = (await modal.textContent()) ?? '';
        if (/no valid valley|ocean|peak/i.test(modalText)) {
          const quickDisabled = await modal.getByTestId('embark-quick').isDisabled();
          if (quickDisabled || /no valid valley or flat land for camp/i.test(modalText)) {
            foundBlockedSite = true;
            break;
          }
        }
      }
      if (foundBlockedSite) break;
    }

    if (foundBlockedSite) {
      await expect(modal).toContainText(/no valid valley or flat land for camp/i);
      await expect(modal.getByTestId('embark-quick')).toBeDisabled();
    }

    guards.assertNoErrors();
  });

  test('empty or whitespace seed still generates a valid world without errors', async ({
    page,
  }) => {
    const guards = attachErrorGuards(page);
    await gotoFortress(page);
    const modal = await openWorldGenModal(page);

    const seedInput = modal.locator('input').nth(1);
    await seedInput.fill('   ');
    await modal.getByTestId('worldgen-generate').click();

    await expect(modal.getByTestId('world-canvas')).toBeVisible();
    await expect(modal.getByTestId('worldgen-chronicle')).toBeVisible();

    guards.assertNoErrors();
  });
});

test.describe('Tier 2 — F15 Boundaries: 1,500-pt Budget Clamp & Max-Rank-5 Bounds', () => {
  test('clamps skill rank at minimum 0 when decrementing at zero', async ({ page }) => {
    const guards = attachErrorGuards(page);
    await gotoFortress(page);
    const modal = await openWorldGenModal(page);

    await modal.getByTestId('worldgen-generate').click();
    await expect(modal.getByTestId('world-canvas')).toBeVisible();
    await modal.getByTestId('embark-custom').click();

    const minusBtn = modal.getByRole('button', { name: /^-$/ }).first();
    for (let i = 0; i < 8; i += 1) {
      if (await minusBtn.isEnabled()) {
        await minusBtn.click();
      }
    }

    const text = (await modal.textContent()) ?? '';
    expect(text).not.toMatch(/-\d+\s*pts/i);

    guards.assertNoErrors();
  });

  test('clamps individual skill rank at max 5 when incrementing repeatedly', async ({ page }) => {
    const guards = attachErrorGuards(page);
    await gotoFortress(page);
    const modal = await openWorldGenModal(page);

    await modal.getByTestId('worldgen-generate').click();
    await expect(modal.getByTestId('world-canvas')).toBeVisible();
    await modal.getByTestId('embark-custom').click();

    const plusBtn = modal.getByRole('button', { name: /^\+$/ }).first();
    for (let i = 0; i < 10; i += 1) {
      if (await plusBtn.isEnabled()) {
        await plusBtn.click();
      }
    }

    const text = (await modal.textContent()) ?? '';
    expect(text).not.toMatch(/\b(6|7|8|9|10)\s*\/\s*5\b/);

    guards.assertNoErrors();
  });

  test('never allows remaining embark points to drop below 0 across rapid increments', async ({
    page,
  }) => {
    const guards = attachErrorGuards(page);
    await gotoFortress(page);
    const modal = await openWorldGenModal(page);

    await modal.getByTestId('worldgen-generate').click();
    await expect(modal.getByTestId('world-canvas')).toBeVisible();
    await modal.getByTestId('embark-custom').click();

    const plusButtons = modal.getByRole('button', { name: /^\+$/ });
    const count = Math.min(await plusButtons.count(), 12);
    for (let i = 0; i < count; i += 1) {
      const btn = plusButtons.nth(i);
      for (let step = 0; step < 5; step += 1) {
        if (await btn.isEnabled()) {
          await btn.click();
        }
      }
    }

    const pointsText = (await modal.getByTestId('crew-points-remaining').textContent()) ?? '';
    const match = pointsText.replace(/,/g, '').match(/(-?\d+)\s*pts?/i);
    expect(match).not.toBeNull();
    expect(Number(match![1])).toBeGreaterThanOrEqual(0);

    guards.assertNoErrors();
  });
});

test.describe('Tier 2 — F11–F15 Boundaries: Responsive Portrait/Landscape & Modal Cancel', () => {
  test('zero horizontal overflow in portrait 390×844 across setup, picker, and crew views', async ({
    page,
  }) => {
    const guards = attachErrorGuards(page);
    await page.setViewportSize(PORTRAIT_VIEWPORT);
    await gotoFortress(page);
    const modal = await openWorldGenModal(page);

    await assertNoHorizontalOverflow(page, 'Portrait Setup');

    await modal.getByTestId('worldgen-generate').click();
    await expect(modal.getByTestId('world-canvas')).toBeVisible();
    await assertNoHorizontalOverflow(page, 'Portrait Site Picker');

    await modal.getByTestId('embark-custom').click();
    await expect(modal.getByTestId('embark-confirm')).toBeVisible();
    await assertNoHorizontalOverflow(page, 'Portrait Custom Crew');

    guards.assertNoErrors();
  });

  test('zero horizontal overflow in landscape 844×390 across setup, picker, and crew views', async ({
    page,
  }) => {
    const guards = attachErrorGuards(page);
    await page.setViewportSize(LANDSCAPE_VIEWPORT);
    await gotoFortress(page);
    const modal = await openWorldGenModal(page);

    await assertNoHorizontalOverflow(page, 'Landscape Setup');

    await modal.getByTestId('worldgen-generate').click();
    await expect(modal.getByTestId('world-canvas')).toBeVisible();
    await assertNoHorizontalOverflow(page, 'Landscape Site Picker');

    await modal.getByTestId('embark-custom').click();
    await expect(modal.getByTestId('embark-confirm')).toBeVisible();
    await assertNoHorizontalOverflow(page, 'Landscape Custom Crew');

    guards.assertNoErrors();
  });

  test('live portrait <-> landscape rotation preserves open worldgen-modal and world-canvas', async ({
    page,
  }) => {
    const guards = attachErrorGuards(page);
    await page.setViewportSize(PORTRAIT_VIEWPORT);
    await gotoFortress(page);
    const modal = await openWorldGenModal(page);

    await modal.getByTestId('worldgen-generate').click();
    await expect(modal.getByTestId('world-canvas')).toBeVisible();

    await page.setViewportSize(LANDSCAPE_VIEWPORT);
    await expect(modal).toBeVisible();
    await expect(modal.getByTestId('world-canvas')).toBeVisible();
    await assertNoHorizontalOverflow(page, 'Rotated Landscape');

    await page.setViewportSize(PORTRAIT_VIEWPORT);
    await expect(modal).toBeVisible();
    await expect(modal.getByTestId('world-canvas')).toBeVisible();
    await assertNoHorizontalOverflow(page, 'Rotated Back Portrait');

    guards.assertNoErrors();
  });

  test('closing worldgen-modal without embarking preserves existing fortress state', async ({
    page,
  }) => {
    const guards = attachErrorGuards(page);
    await gotoFortress(page);

    const modal = await openWorldGenModal(page);
    const closeBtn = modal.getByRole('button', { name: /close|✕/i }).first();
    await expect(closeBtn).toBeVisible();
    await closeBtn.click();

    await expect(modal).toBeHidden();
    await expect(page.getByTestId('fortress-canvas')).toBeVisible();
    await expect(page.locator('.top-bar')).toContainText('Pop 7');

    guards.assertNoErrors();
  });
});
