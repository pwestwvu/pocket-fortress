import { expect, test } from '@playwright/test';

test.describe('Pocket Fortress M2 World Gen & Embark', () => {
  test('supports WorldGenModal, Chronicle, 2D Site Picker, Quick Embark & 1500-pt Crew Customizer', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];

    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text());
      }
    });
    page.on('pageerror', (err) => {
      pageErrors.push(err.message);
    });

    await page.goto('./', { waitUntil: 'networkidle' });

    const quickStartBtn = page.getByTestId('home-quick-start-btn');
    if (await quickStartBtn.isVisible()) {
      await quickStartBtn.click();
    }

    await expect(page.getByTestId('fortress-canvas')).toBeVisible();

    // 1. Open WorldGenModal from SaveModal trigger, then close, then open from DocsDrawer
    await page.getByTestId('saves-btn').click();
    await expect(page.getByTestId('save-modal')).toHaveClass(/open/);
    await page.getByTestId('save-new-world-btn').click();
    const modal = page.getByTestId('worldgen-modal');
    await expect(modal).toHaveClass(/open/);
    await page.getByTestId('worldgen-close').click();
    await expect(modal).not.toHaveClass(/open/);

    await page.getByTestId('docs-btn').click();
    await expect(page.getByTestId('docs-drawer')).toHaveClass(/open/);
    await page.getByTestId('open-worldgen-btn').click();
    await expect(modal).toHaveClass(/open/);

    // 2. Verify >= 16px input font-size, >= 44x44 touch targets, and zero horizontal overflow
    const layoutMetrics = await page.evaluate(() => {
      const nameInput = document.querySelector('[data-testid="worldgen-name-input"]') as HTMLElement;
      const seedInput = document.querySelector('[data-testid="worldgen-seed-input"]') as HTMLElement;
      const genBtn = document.querySelector('[data-testid="worldgen-generate"]') as HTMLElement;
      const modalEl = document.querySelector('[data-testid="worldgen-modal"]') as HTMLElement;
      return {
        nameFontPx: parseFloat(getComputedStyle(nameInput).fontSize),
        seedFontPx: parseFloat(getComputedStyle(seedInput).fontSize),
        genRect: genBtn.getBoundingClientRect(),
        docOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
        modalOverflow: modalEl.scrollWidth > modalEl.clientWidth,
      };
    });
    expect(layoutMetrics.nameFontPx).toBeGreaterThanOrEqual(16);
    expect(layoutMetrics.seedFontPx).toBeGreaterThanOrEqual(16);
    expect(layoutMetrics.genRect.width).toBeGreaterThanOrEqual(44);
    expect(layoutMetrics.genRect.height).toBeGreaterThanOrEqual(44);
    expect(layoutMetrics.docOverflow).toBe(false);
    expect(layoutMetrics.modalOverflow).toBe(false);

    // 3. Configure World Name, Dice Seed, Size & History, then Generate World
    await page.getByTestId('worldgen-name-input').fill('Elderglen');
    const initialSeed = await page.getByTestId('worldgen-seed-input').inputValue();
    await page.getByTestId('worldgen-dice').click();
    const rolledSeed = await page.getByTestId('worldgen-seed-input').inputValue();
    expect(rolledSeed).not.toBe('');
    if (rolledSeed === initialSeed) {
      await page.getByTestId('worldgen-seed-input').fill('4242');
    }

    await page.getByTestId('worldgen-size-17').click();
    await page.getByTestId('worldgen-size-33').click();
    await page.getByTestId('worldgen-years-100').click();
    await page.getByTestId('worldgen-years-50').click();
    await page.getByTestId('worldgen-generate').click();

    // 4. Verify World Chronicle displays 4 factions, figures, and events
    const chronicle = page.getByTestId('worldgen-chronicle');
    await expect(chronicle).toBeVisible({ timeout: 5000 });
    await expect(chronicle).toContainText('Elderglen');
    await expect(chronicle).toContainText('Craghold League');
    await expect(chronicle).toContainText('Boughkin Conclave');
    await expect(chronicle).toContainText('Sunreach Freeholds');
    await expect(chronicle).toContainText('Ashfang Horde');

    // 5. Verify 2D World Canvas, layer chips, cursor toggle, and Site Finder filters
    const worldCanvas = page.getByTestId('world-canvas');
    await expect(worldCanvas).toBeVisible();
    await page.getByTestId('layer-elevation').click();
    await page.getByTestId('layer-civs').click();
    await page.getByTestId('layer-rivers').click();
    await page.getByTestId('layer-biome').click();

    await page.getByTestId('cursor-3x3').click();
    await page.getByTestId('cursor-2x2').click();

    await page.getByTestId('site-finder-toggle').click();
    await page.getByTestId('filter-river').check();
    await expect(page.getByTestId('site-finder-matches')).toContainText('matching site(s) found');

    // 6. Tap/drag on 2D World Canvas updates Site Preview Card
    const box = await worldCanvas.boundingBox();
    expect(box).not.toBeNull();
    await page.mouse.click(box!.x + box!.width * 0.5, box!.y + box!.height * 0.5);
    await expect(page.getByTestId('site-preview-card')).toContainText('Biomes:');

    // Check corner (0.03, 0.03) which is typically Ocean on 33x33 island/continent maps
    await page.mouse.click(box!.x + box!.width * 0.03, box!.y + box!.height * 0.03);
    const rejectBanner = page.getByTestId('embark-rejected-banner');
    if (await rejectBanner.isVisible()) {
      await expect(page.getByTestId('embark-quick')).toBeDisabled();
      // Move back to a valid river site via filter
      await page.getByTestId('filter-river').uncheck();
      await page.getByTestId('filter-river').check();
    }

    // 7. Quick Embark closes modal and enters playable 96x96x40 fortress
    await expect(page.getByTestId('embark-quick')).toBeEnabled();
    await page.getByTestId('embark-quick').click();
    await expect(modal).not.toHaveClass(/open/, { timeout: 5000 });
    await expect(page.getByTestId('fortress-canvas')).toBeVisible();
    await expect(page.locator('.top-bar')).toContainText('Pop 7');

    // 8. Re-open WorldGenModal and test Custom 1,500-pt Crew Embark
    await page.getByTestId('docs-btn').click();
    await page.getByTestId('open-worldgen-btn').click();
    await expect(modal).toHaveClass(/open/);
    await page.getByTestId('embark-custom').click();

    const customizer = page.getByTestId('crew-customizer');
    await expect(customizer).toBeVisible();
    await page.getByTestId('settlement-name-input').fill('Stonecrest');
    await expect(page.getByTestId('crew-points-remaining')).toContainText('711 pts');

    // Increment Mining skill on settler 0 -> deducts 10 pts
    await page.getByTestId('skill-plus-0-0').click();
    await expect(page.getByTestId('crew-points-remaining')).toContainText('701 pts');

    // Customize provisions (+2 -> 32, -4 pts) and brewed_drink (+3 -> 63, -6 pts)
    await page.getByTestId('supply-plus-provisions').click();
    await page.getByTestId('supply-plus-provisions').click();
    await page.getByTestId('supply-plus-brewed_drink').click();
    await page.getByTestId('supply-plus-brewed_drink').click();
    await page.getByTestId('supply-plus-brewed_drink').click();
    await expect(page.getByTestId('crew-points-remaining')).toContainText('691 pts');

    // Back button returns to picker, then forward again and Embark
    await page.getByTestId('crew-back').click();
    await expect(customizer).not.toBeVisible();
    await page.getByTestId('embark-custom').click();
    await expect(customizer).toBeVisible();
    await page.getByTestId('embark-confirm').click();

    await expect(modal).not.toHaveClass(/open/, { timeout: 5000 });
    await expect(page.getByTestId('fortress-canvas')).toBeVisible();
    await expect(page.locator('.top-bar')).toContainText('F:32');
    await expect(page.locator('.top-bar')).toContainText('D:63');

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });
});
