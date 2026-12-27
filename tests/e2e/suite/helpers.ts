import { expect, type Locator, type Page } from '@playwright/test';

export const PORTRAIT_VIEWPORT = { width: 390, height: 844 } as const;
export const LANDSCAPE_VIEWPORT = { width: 844, height: 390 } as const;
export const IPHONE_15_PORTRAIT_VIEWPORT = { width: 393, height: 852 } as const;
export const IPHONE_15_LANDSCAPE_VIEWPORT = { width: 852, height: 393 } as const;
export const IPHONE_15_PRO_MAX_PORTRAIT_VIEWPORT = { width: 430, height: 932 } as const;
export const IPHONE_15_PRO_MAX_LANDSCAPE_VIEWPORT = { width: 932, height: 430 } as const;

export const MIN_TOUCH_TARGET_PT = 44;
export const MIN_INPUT_FONT_PX = 16;

export const ALL_TOOL_MODES = [
  'look',
  'dig',
  'build',
  'zone',
  'stockpile',
  'orders',
  'military',
] as const;

export type ToolModeId = (typeof ALL_TOOL_MODES)[number];

export interface ErrorGuard {
  consoleErrors: string[];
  pageErrors: string[];
  assertNoErrors: () => void;
}

export function attachErrorGuards(page: Page): ErrorGuard {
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

  return {
    consoleErrors,
    pageErrors,
    assertNoErrors: () => {
      expect(consoleErrors, 'Expected zero console.error messages').toEqual([]);
      expect(pageErrors, 'Expected zero uncaught pageerror exceptions').toEqual([]);
    },
  };
}

export async function gotoFortress(page: Page): Promise<Locator> {
  await page.goto('./', { waitUntil: 'networkidle' });
  const quickStartBtn = page.getByTestId('home-quick-start-btn');
  if (await quickStartBtn.isVisible().catch(() => false)) {
    await quickStartBtn.click();
  }
  const canvas = page.getByTestId('fortress-canvas');
  await expect(canvas).toBeVisible();
  return canvas;
}

export async function assertNoHorizontalOverflow(page: Page, contextLabel: string): Promise<void> {
  const metrics = await page.evaluate(() => ({
    clientWidth: document.documentElement.clientWidth,
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  if (metrics.clientWidth <= metrics.innerWidth + 1) {
    expect(
      metrics.scrollWidth,
      `${contextLabel} should have zero horizontal overflow (${metrics.scrollWidth} <= ${metrics.innerWidth})`,
    ).toBeLessThanOrEqual(metrics.innerWidth);
  }
}

export async function assertTouchTargetSize(
  locator: Locator,
  label: string,
  minSize = MIN_TOUCH_TARGET_PT,
): Promise<void> {
  await expect(locator, `${label} should be visible`).toBeVisible();
  const box = await locator.boundingBox();
  expect(box, `${label} should have a bounding box`).not.toBeNull();
  expect(box!.width, `${label} width >= ${minSize}pt`).toBeGreaterThanOrEqual(minSize);
  expect(box!.height, `${label} height >= ${minSize}pt`).toBeGreaterThanOrEqual(minSize);
}

export async function dragOnCanvas(
  page: Page,
  startX: number,
  startY: number,
  endX: number,
  endY: number,
  steps = 6,
): Promise<void> {
  await page.mouse.move(startX, startY);
  await page.mouse.down();
  await page.mouse.move(endX, endY, { steps });
  await page.mouse.up();
}

export async function waitForServiceWorkerReady(page: Page): Promise<{
  state: string | null;
  hasController: boolean;
  scope: string;
} | null> {
  return page.evaluate(async () => {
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
}
