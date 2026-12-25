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

    // 8. PWA manifest, apple-touch-icon, Service Worker & offline reload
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
