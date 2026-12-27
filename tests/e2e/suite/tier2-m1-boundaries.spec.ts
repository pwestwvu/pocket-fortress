import { expect, test } from '@playwright/test';
import {
  LANDSCAPE_VIEWPORT,
  PORTRAIT_VIEWPORT,
  attachErrorGuards,
  dragOnCanvas,
  gotoFortress,
  waitForServiceWorkerReady,
} from './helpers';

test.describe('Tier 2 — F06 Boundaries: Sim Loop & Speed/Pause Corner Cases', () => {
  test('UI remains interactive while simulation is paused at 0x', async ({ page }) => {
    const guards = attachErrorGuards(page);
    await gotoFortress(page);

    await page.getByTestId('pause-btn').click();
    await expect(page.getByTestId('speed-btn')).toHaveText('0×');

    await page.getByTestId('z-down').click();
    await expect(page.getByTestId('z-label')).toHaveText('Z -1');
    await page.getByTestId('mode-dig').click();
    await expect(page.getByTestId('mode-dig')).toHaveAttribute('aria-pressed', 'true');

    guards.assertNoErrors();
  });

  test('cycling speed while paused never produces invalid or NaN speed labels', async ({
    page,
  }) => {
    const guards = attachErrorGuards(page);
    await gotoFortress(page);

    await page.getByTestId('pause-btn').click();
    await page.getByTestId('speed-btn').click();

    const text = await page.getByTestId('speed-btn').textContent();
    expect(['0×', '1×', '2×', '4×']).toContain(text?.trim());

    guards.assertNoErrors();
  });

  test('rapidly toggling pause/play 6 times keeps HUD synchronized', async ({ page }) => {
    const guards = attachErrorGuards(page);
    await gotoFortress(page);

    const pauseBtn = page.getByTestId('pause-btn');
    for (let i = 0; i < 6; i += 1) {
      await pauseBtn.click();
    }

    await expect(pauseBtn).toHaveText('⏸');
    await expect(page.getByTestId('speed-btn')).toHaveText('1×');

    guards.assertNoErrors();
  });

  test('rapidly cycling speed 6 times wraps cleanly back to 1x', async ({ page }) => {
    const guards = attachErrorGuards(page);
    await gotoFortress(page);

    const speedBtn = page.getByTestId('speed-btn');
    for (let i = 0; i < 6; i += 1) {
      await speedBtn.click();
    }

    await expect(speedBtn).toHaveText('1×');
    guards.assertNoErrors();
  });

  test('full page reload re-initializes worker cleanly with zero console errors', async ({
    page,
  }) => {
    const guards = attachErrorGuards(page);
    await gotoFortress(page);

    await page.getByTestId('speed-btn').click();
    await page.reload({ waitUntil: 'networkidle' });
    const quickStartBtn = page.getByTestId('home-quick-start-btn');
    if (await quickStartBtn.isVisible().catch(() => false)) {
      await quickStartBtn.click();
    }
    await expect(page.getByTestId('fortress-canvas')).toBeVisible();
    await expect(page.getByTestId('speed-btn')).toHaveText('1×');

    guards.assertNoErrors();
  });
});

test.describe('Tier 2 — F07 Boundaries: Renderer Z-Bounds, Resize & Clamping', () => {
  test('repeated Z-down and Z-up stepping clamps cleanly without crashing', async ({ page }) => {
    const guards = attachErrorGuards(page);
    await gotoFortress(page);

    const zDown = page.getByTestId('z-down');
    const zUp = page.getByTestId('z-up');
    const zLabel = page.getByTestId('z-label');

    for (let i = 0; i < 12; i += 1) {
      await zDown.click();
    }
    const minText = await zLabel.textContent();
    expect(minText).toMatch(/^Z -?\d+$/);

    for (let i = 0; i < 16; i += 1) {
      await zUp.click();
    }
    const maxText = await zLabel.textContent();
    expect(maxText).toMatch(/^Z \+?-?\d+$/);

    await page.getByTestId('z-surface').click();
    await expect(zLabel).toHaveText('Z 0');

    guards.assertNoErrors();
  });

  test('live portrait <-> landscape resize preserves canvas, active mode, and Z-level', async ({
    page,
  }) => {
    const guards = attachErrorGuards(page);
    const canvas = await gotoFortress(page);

    await page.getByTestId('mode-dig').click();
    await page.getByTestId('z-down').click();
    await expect(page.getByTestId('z-label')).toHaveText('Z -1');

    await page.setViewportSize(LANDSCAPE_VIEWPORT);
    await expect(canvas).toBeVisible();
    await expect(page.getByTestId('mode-dig')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('z-label')).toHaveText('Z -1');

    await page.setViewportSize(PORTRAIT_VIEWPORT);
    await expect(canvas).toBeVisible();
    await expect(page.getByTestId('mode-dig')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('z-label')).toHaveText('Z -1');

    guards.assertNoErrors();
  });

  test('large camera pan beyond map bounds recovers cleanly without errors', async ({ page }) => {
    const guards = attachErrorGuards(page);
    const canvas = await gotoFortress(page);
    const box = (await canvas.boundingBox())!;

    await page.getByTestId('mode-look').click();
    const cx = box.x + box.width * 0.5;
    const cy = box.y + box.height * 0.5;
    await dragOnCanvas(page, cx, cy, cx + 220, cy + 220, 10);
    await dragOnCanvas(page, cx, cy, cx - 220, cy - 220, 10);

    await expect(canvas).toBeVisible();
    guards.assertNoErrors();
  });

  test('sequential opposite-direction pans keep canvas responsive for subsequent tap', async ({
    page,
  }) => {
    const guards = attachErrorGuards(page);
    const canvas = await gotoFortress(page);
    const box = (await canvas.boundingBox())!;

    await page.getByTestId('mode-look').click();
    const cx = box.x + box.width * 0.5;
    const cy = box.y + box.height * 0.5;

    await dragOnCanvas(page, cx, cy, cx - 60, cy, 5);
    await dragOnCanvas(page, cx, cy, cx + 60, cy, 5);
    await page.mouse.click(cx, cy);

    await expect(page.getByTestId('inspect-sheet')).toHaveClass(/open/);
    guards.assertNoErrors();
  });

  test('canvas prevents text selection and callout via CSS guards', async ({ page }) => {
    const guards = attachErrorGuards(page);
    const canvas = await gotoFortress(page);

    const styles = await canvas.evaluate((el) => {
      const cs = getComputedStyle(el);
      return {
        touchAction: cs.touchAction,
        userSelect: cs.userSelect || cs.webkitUserSelect,
      };
    });
    expect(styles.touchAction).toBe('none');
    expect(styles.userSelect).toBe('none');

    guards.assertNoErrors();
  });
});

test.describe('Tier 2 — F08 Boundaries: Gesture Thresholds, Mode Switch & Clean-Room Docs', () => {
  test('switching from Dig to Look discards open Confirm Bar', async ({ page }) => {
    const guards = attachErrorGuards(page);
    const canvas = await gotoFortress(page);
    const box = (await canvas.boundingBox())!;

    await page.getByTestId('mode-dig').click();
    const cx = box.x + box.width * 0.45;
    const cy = box.y + box.height * 0.45;
    await dragOnCanvas(page, cx, cy, cx + 48, cy + 48, 6);

    const confirmBar = page.getByTestId('confirm-bar');
    await expect(confirmBar).toHaveClass(/open/);

    await page.getByTestId('mode-look').click();
    await expect(confirmBar).not.toHaveClass(/open/);

    guards.assertNoErrors();
  });

  test('Confirm Bar Resize button keeps interaction clean without stuck state', async ({ page }) => {
    const guards = attachErrorGuards(page);
    const canvas = await gotoFortress(page);
    const box = (await canvas.boundingBox())!;

    await page.getByTestId('mode-dig').click();
    const cx = box.x + box.width * 0.45;
    const cy = box.y + box.height * 0.45;
    await dragOnCanvas(page, cx, cy, cx + 48, cy + 48, 6);

    await expect(page.getByTestId('confirm-bar')).toHaveClass(/open/);
    await page.getByTestId('confirm-resize').click();

    await page.getByTestId('mode-look').click();
    await expect(page.getByTestId('mode-look')).toHaveAttribute('aria-pressed', 'true');

    guards.assertNoErrors();
  });

  test('micro-movement under 8px in Look mode resolves as tap inspect rather than pan', async ({
    page,
  }) => {
    const guards = attachErrorGuards(page);
    const canvas = await gotoFortress(page);
    const box = (await canvas.boundingBox())!;

    await page.getByTestId('mode-look').click();
    const cx = box.x + box.width * 0.5;
    const cy = box.y + box.height * 0.5;
    await dragOnCanvas(page, cx, cy, cx + 3, cy + 3, 2);

    await expect(page.getByTestId('inspect-sheet')).toHaveClass(/open/);
    guards.assertNoErrors();
  });

  test('long-press (>=450ms) on canvas in Look mode completes without stuck pointer state', async ({
    page,
  }) => {
    const guards = attachErrorGuards(page);
    const canvas = await gotoFortress(page);
    const box = (await canvas.boundingBox())!;

    await page.getByTestId('mode-look').click();
    const cx = box.x + box.width * 0.5;
    const cy = box.y + box.height * 0.5;
    await page.mouse.move(cx, cy);
    await page.mouse.down();
    await page.waitForTimeout(500);
    await page.mouse.up();

    // Verify HUD remains responsive after long press
    await page.getByTestId('mode-dig').click();
    await expect(page.getByTestId('mode-dig')).toHaveAttribute('aria-pressed', 'true');

    guards.assertNoErrors();
  });

  test('Docs drawer opens/closes cleanly and enforces clean-room IP naming', async ({ page }) => {
    const guards = attachErrorGuards(page);
    await gotoFortress(page);

    await page.getByTestId('docs-btn').click();
    const drawer = page.getByTestId('docs-drawer');
    await expect(drawer).toHaveClass(/open/);

    const drawerText = await drawer.innerText();
    expect(drawerText).not.toMatch(/dwarf\s*fortress/i);

    await page.getByTestId('docs-close').click();
    await expect(drawer).not.toHaveClass(/open/);

    guards.assertNoErrors();
  });
});

test.describe('Tier 2 — F09 Boundaries: Offline Reload, Safe Insets & PointerCancel', () => {
  test('activates Service Worker controller with precache entries for offline shell', async ({
    page,
  }) => {
    const guards = attachErrorGuards(page);
    await gotoFortress(page);
    const sw = await waitForServiceWorkerReady(page);
    expect(sw?.state).toBe('activated');
    expect(sw?.hasController).toBe(true);

    const swResp = await page.request.get('sw.js');
    expect(swResp.status()).toBe(200);
    const swText = await swResp.text();
    expect(swText).toContain('precacheAndRoute');
    expect(swText).toContain('index.html');
    expect(swText).toContain('manifest.webmanifest');

    guards.assertNoErrors();
  });

  test('HUD controls remain interactive with precached atlas asset', async ({ page }) => {
    const guards = attachErrorGuards(page);
    await gotoFortress(page);
    const sw = await waitForServiceWorkerReady(page);
    expect(sw?.hasController).toBe(true);

    const atlasResp = await page.request.get('assets/tiles/atlas.png');
    expect(atlasResp.status()).toBe(200);

    await page.getByTestId('z-down').click();
    await expect(page.getByTestId('z-label')).toHaveText('Z -1');

    guards.assertNoErrors();
  });

  test('recovers cleanly after offline state toggle', async ({ page, context }) => {
    const guards = attachErrorGuards(page);
    await gotoFortress(page);
    await waitForServiceWorkerReady(page);

    await context.setOffline(true);
    await context.setOffline(false);
    const onlineOk = await page.evaluate(async () => (await fetch('manifest.webmanifest')).ok);
    expect(onlineOk).toBe(true);

    await expect(page.getByTestId('fortress-canvas')).toBeVisible();
    guards.assertNoErrors();
  });

  test('fits within viewport width without horizontal overflow in both orientations', async ({
    page,
  }) => {
    const guards = attachErrorGuards(page);
    await gotoFortress(page);

    const initialVp = page.viewportSize() ?? PORTRAIT_VIEWPORT;
    const portraitVp =
      initialVp.width < initialVp.height
        ? initialVp
        : { width: initialVp.height, height: initialVp.width };
    const landscapeVp =
      initialVp.width >= initialVp.height
        ? initialVp
        : { width: initialVp.height, height: initialVp.width };

    for (const vp of [portraitVp, landscapeVp]) {
      await page.setViewportSize(vp);
      const activeVp = page.viewportSize() ?? vp;
      const dims = await page.evaluate(() => ({
        clientWidth: document.documentElement.clientWidth,
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
      }));
      expect(dims.innerWidth).toBeLessThanOrEqual(activeVp.width + 1);
      const appShellBox = await page.locator('.app-shell').boundingBox();
      expect(appShellBox).not.toBeNull();
      expect(appShellBox!.x + appShellBox!.width).toBeLessThanOrEqual(activeVp.width + 1);
      // On Playwright WebKit with isMobile: true, setViewportSize(...)
      // shrinks window.innerWidth and .app-shell while documentElement.clientWidth
      // and scrollWidth may remain at the initial viewport width.
      if (dims.clientWidth <= dims.innerWidth + 1) {
        expect(dims.scrollWidth).toBeLessThanOrEqual(activeVp.width + 1);
      }
    }

    guards.assertNoErrors();
  });

  test('pointercancel during canvas drag clears active gesture without stuck overlays', async ({
    page,
  }) => {
    const guards = attachErrorGuards(page);
    const canvas = await gotoFortress(page);
    const box = (await canvas.boundingBox())!;

    await page.getByTestId('mode-dig').click();
    await canvas.dispatchEvent('pointerdown', {
      pointerId: 1,
      pointerType: 'touch',
      clientX: box.x + 100,
      clientY: box.y + 100,
    });
    await canvas.dispatchEvent('pointermove', {
      pointerId: 1,
      pointerType: 'touch',
      clientX: box.x + 140,
      clientY: box.y + 140,
    });
    await canvas.dispatchEvent('pointercancel', {
      pointerId: 1,
      pointerType: 'touch',
    });

    await expect(page.getByTestId('confirm-bar')).not.toHaveClass(/open/);
    guards.assertNoErrors();
  });
});

test.describe('Tier 2 — F10 Boundaries: Storage Persistence, Clean-Room & Save Guards', () => {
  test('never exposes prohibited third-party product name anywhere in initial DOM', async ({
    page,
  }) => {
    const guards = attachErrorGuards(page);
    await gotoFortress(page);

    const bodyText = await page.evaluate(() => document.body.innerText);
    expect(bodyText).not.toMatch(/dwarf\s*fortress/i);

    guards.assertNoErrors();
  });

  test('IndexedDB database open/close cycle succeeds in WebKit iPhone 13 context', async ({
    page,
  }) => {
    const guards = attachErrorGuards(page);
    await gotoFortress(page);

    const ok = await page.evaluate(
      () =>
        new Promise<boolean>((resolve) => {
          const req = indexedDB.open('pf_e2e_probe_db', 1);
          req.onupgradeneeded = () => {
            req.result.createObjectStore('probe');
          };
          req.onsuccess = () => {
            req.result.close();
            indexedDB.deleteDatabase('pf_e2e_probe_db');
            resolve(true);
          };
          req.onerror = () => resolve(false);
        }),
    );
    expect(ok).toBe(true);

    guards.assertNoErrors();
  });

  test('validates corrupt .pfsave import rejection when M1 save modal is mounted', async ({
    page,
  }) => {
    const guards = attachErrorGuards(page);
    await gotoFortress(page);

    const saveBtn = page.getByTestId('saves-btn');
    if ((await saveBtn.count()) === 0) {
      test.skip(true, 'M1 Save Slots UI trigger not yet mounted in shell');
      return;
    }

    await saveBtn.click();
    const fileInput = page.locator('input[type="file"]');
    await fileInput.setInputFiles({
      name: 'corrupt.pfsave',
      mimeType: 'application/octet-stream',
      buffer: Buffer.from('NOT_A_VALID_PFSAVE_PAYLOAD'),
    });
    await expect(page.getByText(/Import failed:/i)).toBeVisible();
    guards.assertNoErrors();
  });

  test('save slot input enforces >= 16px font-size to prevent iOS auto-zoom when mounted', async ({
    page,
  }) => {
    const guards = attachErrorGuards(page);
    await gotoFortress(page);

    const saveBtn = page.getByTestId('saves-btn');
    if ((await saveBtn.count()) === 0) {
      test.skip(true, 'M1 Save Slots UI trigger not yet mounted in shell');
      return;
    }

    await saveBtn.click();
    const inputs = page.locator('input:not([type="file"])');
    const count = await inputs.count();
    for (let i = 0; i < count; i += 1) {
      const fontSize = await inputs.nth(i).evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
      expect(fontSize).toBeGreaterThanOrEqual(16);
    }

    guards.assertNoErrors();
  });

  test('manual save slot modal displays Safari storage isolation guidance when mounted', async ({
    page,
  }) => {
    const guards = attachErrorGuards(page);
    await gotoFortress(page);

    const saveBtn = page.getByTestId('saves-btn');
    if ((await saveBtn.count()) === 0) {
      test.skip(true, 'M1 Save Slots UI trigger not yet mounted in shell');
      return;
    }

    await saveBtn.click();
    await expect(page.getByText(/Add to Home Screen to protect saves/i)).toBeVisible();
    guards.assertNoErrors();
  });
});
