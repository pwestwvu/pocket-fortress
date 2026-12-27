import { expect, test } from '@playwright/test';

test.describe('Pocket Fortress M0.2 Mobile WebKit Shell', () => {
  test('renders multi-z diorama, handles touch HUD, Z-levels, Dig confirm, Inspect, Mute & PWA SW', async ({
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

    // 1. Canvas renders with non-zero bounding box
    const canvas = page.getByTestId('fortress-canvas');
    await expect(canvas).toBeVisible();
    const canvasBox = await canvas.boundingBox();
    expect(canvasBox).not.toBeNull();
    expect(canvasBox!.width).toBeGreaterThan(200);
    expect(canvasBox!.height).toBeGreaterThan(200);

    // 2. Verify >= 44x44 touch targets on primary buttons
    for (const testId of ['pause-btn', 'speed-btn', 'mute-btn', 'z-up', 'z-down', 'mode-look', 'mode-dig']) {
      const box = await page.getByTestId(testId).boundingBox();
      expect(box).not.toBeNull();
      expect(box!.width).toBeGreaterThanOrEqual(44);
      expect(box!.height).toBeGreaterThanOrEqual(44);
    }

    // 3. Z-Level stepping & surface snap
    const zLabel = page.getByTestId('z-label');
    await expect(zLabel).toHaveText('Z 0');
    await page.getByTestId('z-down').click();
    await expect(zLabel).toHaveText('Z -1');
    await page.getByTestId('z-surface').click();
    await expect(zLabel).toHaveText('Z 0');

    // 4. Dig mode drag-rect -> Confirm Bar -> Apply
    await page.getByTestId('mode-dig').click();
    const cx = canvasBox!.x + canvasBox!.width * 0.45;
    const cy = canvasBox!.y + canvasBox!.height * 0.45;
    await page.mouse.move(cx, cy);
    await page.mouse.down();
    await page.mouse.move(cx + 48, cy + 48, { steps: 5 });
    await page.mouse.up();

    const confirmBar = page.getByTestId('confirm-bar');
    await expect(confirmBar).toHaveClass(/open/);
    await page.getByTestId('confirm-apply').click();
    await expect(confirmBar).not.toHaveClass(/open/);

    // 5. Look mode tap inspect -> Inspect Sheet open & close
    await page.getByTestId('mode-look').click();
    await page.mouse.click(cx, cy);
    const inspectSheet = page.getByTestId('inspect-sheet');
    await expect(inspectSheet).toHaveClass(/open/);
    await page.getByTestId('inspect-close').click();
    await expect(inspectSheet).not.toHaveClass(/open/);

    // 6. Mute toggle
    const muteBtn = page.getByTestId('mute-btn');
    await muteBtn.click();
    await expect(muteBtn).toHaveAttribute('aria-pressed', 'true');

    // 7. Docs drawer open & close
    await page.getByTestId('docs-btn').click();
    await expect(page.getByTestId('docs-drawer')).toHaveClass(/open/);
    await page.getByTestId('docs-close').click();
    await expect(page.getByTestId('docs-drawer')).not.toHaveClass(/open/);

    // 8. M3: Dig sub-tools + dig-priority-btn + Channel confirm
    await page.getByTestId('mode-dig').click();
    await expect(page.getByTestId('subtool-flyout')).toHaveClass(/open/);
    const prioBtn = page.getByTestId('dig-priority-btn');
    await expect(prioBtn).toBeVisible();
    await expect(prioBtn).toHaveText('P4');
    const prioBox = await prioBtn.boundingBox();
    expect(prioBox).not.toBeNull();
    expect(prioBox!.width).toBeGreaterThanOrEqual(44);
    expect(prioBox!.height).toBeGreaterThanOrEqual(44);
    await prioBtn.click();
    await expect(prioBtn).toHaveText('P5');

    await expect(page.getByTestId('subtool-channel')).toBeVisible();
    await expect(page.getByTestId('subtool-ramp')).toBeVisible();
    await expect(page.getByTestId('subtool-chop')).toBeVisible();
    await page.getByTestId('subtool-channel').click();
    await page.mouse.move(cx - 24, cy - 24);
    await page.mouse.down();
    await page.mouse.move(cx + 24, cy + 24, { steps: 4 });
    await page.mouse.up();
    await expect(confirmBar).toHaveClass(/open/);
    await page.getByTestId('confirm-apply').click();
    await expect(confirmBar).not.toHaveClass(/open/);

    // 9. M3: Stockpile sub-tools + placement
    await page.getByTestId('mode-stockpile').click();
    await expect(page.getByTestId('subtool-food')).toBeVisible();
    await expect(page.getByTestId('subtool-custom')).toBeVisible();
    await expect(page.getByTestId('subtool-delete')).toBeVisible();
    await page.getByTestId('subtool-food').click();
    await page.mouse.move(cx, cy);
    await page.mouse.down();
    await page.mouse.move(cx + 32, cy + 32, { steps: 4 });
    await page.mouse.up();
    await expect(confirmBar).toHaveClass(/open/);
    await page.getByTestId('confirm-apply').click();
    await expect(confirmBar).not.toHaveClass(/open/);

    // 10. M3: Orders -> Labors Modal -> Auto toggle & cell cycle (• -> ✓ -> ✕)
    await page.getByTestId('mode-orders').click();
    await page.getByTestId('subtool-labors').click();
    const laborModal = page.getByTestId('labor-modal');
    await expect(laborModal).toHaveClass(/open/);

    for (const testId of ['auto-labor-toggle', 'labor-close-btn']) {
      const box = await page.getByTestId(testId).boundingBox();
      expect(box).not.toBeNull();
      expect(box!.width).toBeGreaterThanOrEqual(44);
      expect(box!.height).toBeGreaterThanOrEqual(44);
    }

    const laborCells = page.locator('[data-testid^="labor-cell-"]');
    const cellCount = await laborCells.count();
    if (cellCount > 0) {
      const firstCell = laborCells.first();
      const cellBox = await firstCell.boundingBox();
      expect(cellBox).not.toBeNull();
      expect(cellBox!.width).toBeGreaterThanOrEqual(44);
      expect(cellBox!.height).toBeGreaterThanOrEqual(44);

      const glyph = firstCell.locator('.labor-cell-glyph');
      const initial = (await glyph.textContent())?.trim();
      await firstCell.click();
      const after1 = (await glyph.textContent())?.trim();
      await firstCell.click();
      const after2 = (await glyph.textContent())?.trim();
      await firstCell.click();
      const after3 = (await glyph.textContent())?.trim();
      expect(new Set([initial, after1, after2])).toEqual(new Set(['•', '✓', '✕']));
      expect(after3).toBe(initial);
    }

    await page.getByTestId('labor-close-btn').click();
    await expect(laborModal).not.toHaveClass(/open/);

    // 11. PWA manifest, apple-touch-icon, Service Worker & offline reload
    const iconResp = await page.request.get('icons/apple-touch-icon-180-v1.png');
    expect(iconResp.status()).toBe(200);

    const manifestResp = await page.request.get('manifest.webmanifest');
    expect(manifestResp.status()).toBe(200);
    const manifest = await manifestResp.json();
    expect(manifest.start_url).toBe('/pocket-fortress/');

    const swInfo = await page.evaluate(async () => {
      if (!('serviceWorker' in navigator)) return null;
      const reg = await navigator.serviceWorker.ready;
      if (!navigator.serviceWorker.controller) {
        await new Promise<void>((resolve) => {
          navigator.serviceWorker.addEventListener('controllerchange', () => resolve(), {
            once: true,
          });
        });
      }
      return {
        state: reg.active?.state ?? null,
        hasController: Boolean(navigator.serviceWorker.controller),
        scope: reg.scope,
      };
    });
    expect(swInfo).not.toBeNull();
    expect(swInfo!.state).toBe('activated');
    expect(swInfo!.hasController).toBe(true);

    const swResp = await page.request.get('sw.js');
    expect(swResp.status()).toBe(200);
    const swBody = await swResp.text();
    expect(swBody).toContain('precacheAndRoute');
    expect(swBody).toContain('index.html');
    expect(swBody).toContain('atlas.png');

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });
});
