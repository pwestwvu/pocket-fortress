import { expect, test } from '@playwright/test';

test.describe('Pocket Fortress M1 Touch Shell, Saves & Offline PWA', () => {
  test('supports SubToolFlyout, Loupe, ConfirmBar, ContextMenu, SaveModal, Z-slider & Offline Reload', async ({
    page,
    context,
  }, testInfo) => {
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

    const canvas = page.getByTestId('fortress-canvas');
    await expect(canvas).toBeVisible();
    const canvasBox = await canvas.boundingBox();
    expect(canvasBox).not.toBeNull();

    // 1. Landscape rail scroll cue check (in landscape project)
    if (testInfo.project.name.includes('landscape')) {
      const railCue = page.getByTestId('rail-scroll-cue');
      await expect(railCue).toBeVisible();
      await railCue.click();
    }

    // 2. Z-Slider range & stepping
    const zInput = page.locator('.z-slider-input');
    await expect(zInput).toHaveAttribute('min', '0');
    const maxAttr = await zInput.getAttribute('max');
    expect(Number(maxAttr)).toBeGreaterThanOrEqual(4);
    const zLabel = page.getByTestId('z-label');
    await expect(zLabel).toHaveText('Z 0');
    await page.getByTestId('z-down').click();
    await expect(zLabel).toHaveText('Z -1');
    await page.getByTestId('z-surface').click();
    await expect(zLabel).toHaveText('Z 0');

    // 3. SubToolFlyout opens on Dig, toggles on re-tap, and selects subtool
    const digModeBtn = page.getByTestId('mode-dig');
    const flyout = page.getByTestId('subtool-flyout');
    await digModeBtn.click();
    await expect(flyout).toHaveClass(/open/);
    await expect(page.getByTestId('subtool-mine')).toBeVisible();
    await expect(page.getByTestId('subtool-channel')).toBeVisible();

    // Re-tap toggles flyout closed, tap again re-opens
    await digModeBtn.click();
    await expect(flyout).not.toHaveClass(/open/);
    await digModeBtn.click();
    await expect(flyout).toHaveClass(/open/);

    // 4. Drag-rect shows MagnifierLoupe + MarqueePill, then ConfirmBar on pointerup
    const cx = canvasBox!.x + canvasBox!.width * 0.45;
    const cy = canvasBox!.y + canvasBox!.height * 0.45;
    await page.mouse.move(cx, cy);
    await page.mouse.down();
    await page.mouse.move(cx + 48, cy + 48, { steps: 6 });

    await expect(page.getByTestId('magnifier-loupe')).toHaveClass(/open/);
    await expect(page.getByTestId('marquee-pill')).toHaveClass(/open/);

    await page.mouse.up();
    await expect(page.getByTestId('magnifier-loupe')).not.toHaveClass(/open/);
    await expect(page.getByTestId('confirm-bar')).toHaveClass(/open/);

    // Test Resize flow hides confirm bar, then Cancel or Apply
    await page.getByTestId('confirm-resize').click();
    await expect(page.getByTestId('confirm-bar')).not.toHaveClass(/open/);
    await page.mouse.move(cx, cy);
    await page.mouse.down();
    await page.mouse.move(cx + 32, cy + 32, { steps: 5 });
    await page.mouse.up();
    await expect(page.getByTestId('confirm-bar')).toHaveClass(/open/);
    await page.getByTestId('confirm-apply').click();
    await expect(page.getByTestId('confirm-bar')).not.toHaveClass(/open/);

    // 5. Look mode long-press opens ContextMenu with 5 actions (including Prioritize & Forbid)
    await page.getByTestId('mode-look').click();
    await expect(flyout).not.toHaveClass(/open/);
    await page.mouse.move(cx, cy);
    await page.mouse.down();
    await page.waitForTimeout(520);
    await page.mouse.up();

    const contextMenu = page.getByTestId('context-menu');
    await expect(contextMenu).toHaveClass(/open/);
    await expect(page.getByTestId('context-prioritize_job')).toBeVisible();
    await expect(page.getByTestId('context-forbid_toggle')).toBeVisible();
    await page.getByTestId('context-center_here').click();
    await expect(contextMenu).not.toHaveClass(/open/);

    // 6. Alerts popover opens & closes
    await page.getByTestId('alerts-btn').click();
    await expect(page.getByTestId('alerts-popover')).toHaveClass(/open/);
    await page.getByTestId('alerts-btn').click();
    await expect(page.getByTestId('alerts-popover')).not.toHaveClass(/open/);

    // 6b. Pause & Speed controls genuinely control simulation ticks
    const calendarEl = page.getByTestId('calendar-label');
    const getTick = async () => Number((await calendarEl.getAttribute('data-tick')) ?? '0');

    // Verify ticks are advancing at 1x
    const t0 = await getTick();
    await page.waitForTimeout(450);
    const t1 = await getTick();
    expect(t1).toBeGreaterThan(t0);

    // Pause -> ticks stop advancing
    await page.getByTestId('pause-btn').click();
    await expect(page.getByTestId('pause-btn')).toHaveText('▶');
    await expect(page.getByTestId('speed-btn')).toHaveText('0×');
    const tPaused0 = await getTick();
    await page.waitForTimeout(500);
    const tPaused1 = await getTick();
    expect(tPaused1).toBe(tPaused0);

    // Resume -> cycle speed to 2x and verify ticks advance faster
    await page.getByTestId('pause-btn').click();
    await expect(page.getByTestId('pause-btn')).toHaveText('⏸');
    await expect(page.getByTestId('speed-btn')).toHaveText('1×');
    await page.getByTestId('speed-btn').click();
    await expect(page.getByTestId('speed-btn')).toHaveText('2×');
    const t2x0 = await getTick();
    await page.waitForTimeout(500);
    const t2x1 = await getTick();
    expect(t2x1 - t2x0).toBeGreaterThanOrEqual(6);

    // 7. SaveModal: Safari isolation banner, Save to slot-1, Export .pfsave, Load slot-1
    await page.getByTestId('saves-btn').click();
    const saveModal = page.getByTestId('save-modal');
    await expect(saveModal).toHaveClass(/open/);
    await expect(page.getByTestId('safari-isolation-banner')).toBeVisible();

    await page.getByTestId('save-slot-slot-1').click();
    const loadSlot1 = page.getByTestId('load-slot-slot-1');
    await expect(loadSlot1).toBeEnabled({ timeout: 5000 });

    const downloadPromise = page.waitForEvent('download');
    await page.getByTestId('export-pfsave-slot-1').click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/^pocket-fortress-[a-z0-9-]+-\d{8}-\d{4}\.pfsave$/);

    await loadSlot1.click();
    await expect(saveModal).not.toHaveClass(/open/);

    // 8. Service Worker registration & Offline reload verification
    await page.evaluate(async () => {
      if (!('serviceWorker' in navigator)) return;
      await navigator.serviceWorker.ready;
      if (!navigator.serviceWorker.controller) {
        await new Promise<void>((resolve) => {
          navigator.serviceWorker.addEventListener('controllerchange', () => resolve(), {
            once: true,
          });
        });
      }
    });

    const swResp = await page.request.get('sw.js');
    expect(swResp.status()).toBe(200);
    const swBody = await swResp.text();
    expect(swBody).toContain('precacheAndRoute');
    expect(swBody).toContain('index.html');
    expect(swBody).toContain('atlas.png');

    await context.setOffline(true);
    expect(await page.evaluate(() => navigator.onLine)).toBe(false);
    await context.setOffline(false);
    expect(await page.evaluate(() => navigator.onLine)).toBe(true);

    await page.reload({ waitUntil: 'networkidle' });
    if (await quickStartBtn.isVisible()) {
      await quickStartBtn.click();
    }
    await expect(page.getByTestId('fortress-canvas')).toBeVisible();

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });
});
