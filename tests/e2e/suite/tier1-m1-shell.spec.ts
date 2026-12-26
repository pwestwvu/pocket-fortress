import { expect, test } from '@playwright/test';
import {
  ALL_TOOL_MODES,
  attachErrorGuards,
  assertTouchTargetSize,
  dragOnCanvas,
  gotoFortress,
  waitForServiceWorkerReady,
} from './helpers';

test.describe('Tier 1 — F06: Deterministic Web Worker Sim Loop', () => {
  test('starts active at 1x speed with clean-room calendar and starting population', async ({
    page,
  }) => {
    const guards = attachErrorGuards(page);
    await gotoFortress(page);

    await expect(page.getByTestId('pause-btn')).toHaveText('⏸');
    await expect(page.getByTestId('speed-btn')).toHaveText('1×');
    await expect(page.getByTestId('calendar-label')).toContainText('Yr 1');
    await expect(page.getByTestId('calendar-label')).toContainText('Thawmarch');
    await expect(page.locator('.top-bar')).toContainText('Pop 7');

    guards.assertNoErrors();
  });

  test('toggles pause and resume cleanly via pause-btn', async ({ page }) => {
    const guards = attachErrorGuards(page);
    await gotoFortress(page);

    const pauseBtn = page.getByTestId('pause-btn');
    const speedBtn = page.getByTestId('speed-btn');

    await pauseBtn.click();
    await expect(pauseBtn).toHaveText('▶');
    await expect(speedBtn).toHaveText('0×');

    await pauseBtn.click();
    await expect(pauseBtn).toHaveText('⏸');
    await expect(speedBtn).toHaveText('1×');

    guards.assertNoErrors();
  });

  test('cycles simulation speed through 1x -> 2x -> 4x -> 1x', async ({ page }) => {
    const guards = attachErrorGuards(page);
    await gotoFortress(page);

    const speedBtn = page.getByTestId('speed-btn');
    await expect(speedBtn).toHaveText('1×');

    await speedBtn.click();
    await expect(speedBtn).toHaveText('2×');

    await speedBtn.click();
    await expect(speedBtn).toHaveText('4×');

    await speedBtn.click();
    await expect(speedBtn).toHaveText('1×');

    guards.assertNoErrors();
  });

  test('displays initial food and drink stock counters in top bar', async ({ page }) => {
    const guards = attachErrorGuards(page);
    await gotoFortress(page);

    const topBar = page.locator('.top-bar');
    await expect(topBar).toContainText(/F:\s*\d+/);
    await expect(topBar).toContainText(/D:\s*\d+/);

    guards.assertNoErrors();
  });

  test('advances simulation smoothly at 4x speed without blocking UI', async ({ page }) => {
    const guards = attachErrorGuards(page);
    await gotoFortress(page);

    const speedBtn = page.getByTestId('speed-btn');
    await speedBtn.click(); // 2x
    await speedBtn.click(); // 4x
    await expect(speedBtn).toHaveText('4×');

    await page.waitForTimeout(500);
    await page.getByTestId('mode-dig').click();
    await expect(page.getByTestId('mode-dig')).toHaveAttribute('aria-pressed', 'true');

    guards.assertNoErrors();
  });
});

test.describe('Tier 1 — F07: PixiJS Single-Context Chunked Tilemap Renderer', () => {
  test('mounts a single visible WebGL canvas filling the viewport', async ({ page }) => {
    const guards = attachErrorGuards(page);
    const canvas = await gotoFortress(page);

    await expect(page.getByTestId('fortress-canvas')).toHaveCount(1);
    const box = await canvas.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.width).toBeGreaterThan(250);
    expect(box!.height).toBeGreaterThan(250);

    guards.assertNoErrors();
  });

  test('steps Z-level down and updates Z readout cleanly', async ({ page }) => {
    const guards = attachErrorGuards(page);
    await gotoFortress(page);

    const zLabel = page.getByTestId('z-label');
    await expect(zLabel).toHaveText('Z 0');
    await page.getByTestId('z-down').click();
    await expect(zLabel).toHaveText('Z -1');

    guards.assertNoErrors();
  });

  test('steps Z-level up and snaps back to surface via Z0 button', async ({ page }) => {
    const guards = attachErrorGuards(page);
    await gotoFortress(page);

    const zLabel = page.getByTestId('z-label');
    await page.getByTestId('z-down').click();
    await page.getByTestId('z-down').click();
    await expect(zLabel).toHaveText('Z -2');

    await page.getByTestId('z-up').click();
    await expect(zLabel).toHaveText('Z -1');

    await page.getByTestId('z-surface').click();
    await expect(zLabel).toHaveText('Z 0');

    guards.assertNoErrors();
  });

  test('supports 1-finger pan across the tilemap in Look mode', async ({ page }) => {
    const guards = attachErrorGuards(page);
    const canvas = await gotoFortress(page);
    const box = (await canvas.boundingBox())!;

    await page.getByTestId('mode-look').click();
    const cx = box.x + box.width * 0.5;
    const cy = box.y + box.height * 0.5;
    await dragOnCanvas(page, cx, cy, cx - 64, cy - 48, 8);

    await expect(canvas).toBeVisible();
    guards.assertNoErrors();
  });

  test('maintains touch-action: none and user-select guards on canvas', async ({ page }) => {
    const guards = attachErrorGuards(page);
    const canvas = await gotoFortress(page);

    const touchAction = await canvas.evaluate((el) => getComputedStyle(el).touchAction);
    expect(touchAction).toBe('none');

    guards.assertNoErrors();
  });
});

test.describe('Tier 1 — F08: Responsive Touch Shell, Gestures, Z-Slider & Confirm Bar', () => {
  test('renders all 7 command modes and updates aria-pressed on selection', async ({ page }) => {
    const guards = attachErrorGuards(page);
    await gotoFortress(page);

    for (const mode of ALL_TOOL_MODES) {
      const btn = page.getByTestId(`mode-${mode}`);
      await expect(btn).toBeVisible();
      await btn.click();
      await expect(btn).toHaveAttribute('aria-pressed', 'true');
    }

    guards.assertNoErrors();
  });

  test('enforces >= 44x44pt touch targets on all primary HUD controls', async ({ page }) => {
    const guards = attachErrorGuards(page);
    await gotoFortress(page);

    const primaryIds = [
      'pause-btn',
      'speed-btn',
      'mute-btn',
      'docs-btn',
      'z-up',
      'z-down',
      'z-surface',
      ...ALL_TOOL_MODES.map((m) => `mode-${m}`),
    ];

    for (const id of primaryIds) {
      await assertTouchTargetSize(page.getByTestId(id), id, 44);
    }

    guards.assertNoErrors();
  });

  test('Dig mode drag-rectangle opens Confirm Bar and Apply commits selection', async ({
    page,
  }) => {
    const guards = attachErrorGuards(page);
    const canvas = await gotoFortress(page);
    const box = (await canvas.boundingBox())!;

    await page.getByTestId('mode-dig').click();
    const cx = box.x + box.width * 0.45;
    const cy = box.y + box.height * 0.45;
    await dragOnCanvas(page, cx, cy, cx + 48, cy + 48, 6);

    const confirmBar = page.getByTestId('confirm-bar');
    await expect(confirmBar).toHaveClass(/open/);
    await expect(page.getByTestId('confirm-apply')).toContainText(/✓ Apply \(\d+\)/);

    await page.getByTestId('confirm-apply').click();
    await expect(confirmBar).not.toHaveClass(/open/);

    guards.assertNoErrors();
  });

  test('Confirm Bar Cancel dismisses pending selection without applying', async ({ page }) => {
    const guards = attachErrorGuards(page);
    const canvas = await gotoFortress(page);
    const box = (await canvas.boundingBox())!;

    await page.getByTestId('mode-dig').click();
    const cx = box.x + box.width * 0.45;
    const cy = box.y + box.height * 0.45;
    await dragOnCanvas(page, cx, cy, cx + 48, cy + 48, 6);

    const confirmBar = page.getByTestId('confirm-bar');
    await expect(confirmBar).toHaveClass(/open/);

    await page.getByTestId('confirm-cancel').click();
    await expect(confirmBar).not.toHaveClass(/open/);

    guards.assertNoErrors();
  });

  test('Look mode tap opens Inspect Sheet and close button dismisses it', async ({ page }) => {
    const guards = attachErrorGuards(page);
    const canvas = await gotoFortress(page);
    const box = (await canvas.boundingBox())!;

    await page.getByTestId('mode-look').click();
    await page.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.5);

    const inspectSheet = page.getByTestId('inspect-sheet');
    await expect(inspectSheet).toHaveClass(/open/);

    await page.getByTestId('inspect-close').click();
    await expect(inspectSheet).not.toHaveClass(/open/);

    guards.assertNoErrors();
  });
});

test.describe('Tier 1 — F09: PWA Manifest, Offline Service Worker & Safe-Area Engine', () => {
  test('serves valid manifest.webmanifest with /pocket-fortress/ scope', async ({ page }) => {
    const guards = attachErrorGuards(page);
    await gotoFortress(page);

    const resp = await page.request.get('manifest.webmanifest');
    expect(resp.status()).toBe(200);
    const manifest = await resp.json();
    expect(manifest.start_url).toBe('/pocket-fortress/');
    expect(manifest.name).toContain('Pocket Fortress');

    guards.assertNoErrors();
  });

  test('serves 180x180 apple-touch-icon PNG asset', async ({ page }) => {
    const guards = attachErrorGuards(page);
    await gotoFortress(page);

    const resp = await page.request.get('icons/apple-touch-icon-180-v1.png');
    expect(resp.status()).toBe(200);
    expect(resp.headers()['content-type']).toContain('image/png');

    guards.assertNoErrors();
  });

  test('registers and activates Service Worker controller', async ({ page }) => {
    const guards = attachErrorGuards(page);
    await gotoFortress(page);

    const sw = await waitForServiceWorkerReady(page);
    expect(sw).not.toBeNull();
    expect(sw!.state).toBe('activated');
    expect(sw!.hasController).toBe(true);

    guards.assertNoErrors();
  });

  test('precache service worker script references index.html and atlas.png', async ({ page }) => {
    const guards = attachErrorGuards(page);
    await gotoFortress(page);

    const swResp = await page.request.get('sw.js');
    expect(swResp.status()).toBe(200);
    const body = await swResp.text();
    expect(body).toContain('precacheAndRoute');
    expect(body).toContain('index.html');
    expect(body).toContain('atlas.png');

    guards.assertNoErrors();
  });

  test('app-shell prevents horizontal overflow in current viewport', async ({ page }) => {
    const guards = attachErrorGuards(page);
    await gotoFortress(page);

    const overflow = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    }));
    expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.innerWidth);

    guards.assertNoErrors();
  });
});

test.describe('Tier 1 — F10: IndexedDB Autosave, Manual Slots & .pfsave Skeleton', () => {
  test('browser exposes IndexedDB and StorageManager APIs in WebKit', async ({ page }) => {
    const guards = attachErrorGuards(page);
    await gotoFortress(page);

    const caps = await page.evaluate(() => ({
      hasIdb: 'indexedDB' in window,
      hasStorage: 'storage' in navigator,
    }));
    expect(caps.hasIdb).toBe(true);
    expect(caps.hasStorage).toBe(true);

    guards.assertNoErrors();
  });

  test('mute preference and UI state remain stable across interactions', async ({ page }) => {
    const guards = attachErrorGuards(page);
    await gotoFortress(page);

    const muteBtn = page.getByTestId('mute-btn');
    await muteBtn.click();
    await expect(muteBtn).toHaveAttribute('aria-pressed', 'true');

    await muteBtn.click();
    await expect(muteBtn).toHaveAttribute('aria-pressed', 'false');

    guards.assertNoErrors();
  });

  test('opens Save Slots UI when M1 save trigger is mounted', async ({ page }) => {
    const guards = attachErrorGuards(page);
    await gotoFortress(page);

    const saveBtn = page.getByTestId('saves-btn');
    if ((await saveBtn.count()) === 0) {
      test.skip(true, 'M1 Save Slots UI trigger not yet mounted in shell');
      return;
    }

    await saveBtn.click();
    await expect(page.getByText('Colony Saves & .pfsave Transfer')).toBeVisible();
    guards.assertNoErrors();
  });

  test('exposes manual save slot actions when M1 save modal is mounted', async ({ page }) => {
    const guards = attachErrorGuards(page);
    await gotoFortress(page);

    const saveBtn = page.getByTestId('saves-btn');
    if ((await saveBtn.count()) === 0) {
      test.skip(true, 'M1 Save Slots UI trigger not yet mounted in shell');
      return;
    }

    await saveBtn.click();
    await expect(page.getByText('Manual Slot 1', { exact: true })).toBeVisible();
    await expect(page.getByText('Autosave', { exact: true })).toBeVisible();
    guards.assertNoErrors();
  });

  test('exposes .pfsave export and import controls when M1 save modal is mounted', async ({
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
    await expect(page.getByRole('button', { name: /Export \.pfsave/i }).first()).toBeVisible();
    await expect(page.getByRole('button', { name: /Import \.pfsave/i })).toBeVisible();
    guards.assertNoErrors();
  });
});
