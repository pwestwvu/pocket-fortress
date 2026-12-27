import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:4173/pocket-fortress/',
    serviceWorkers: 'allow',
    trace: 'on-first-retry',
  },
  projects: [
    {
      name: 'iphone-13-portrait',
      use: {
        ...devices['iPhone 13'],
        browserName: 'webkit',
        viewport: { width: 390, height: 844 },
      },
    },
    {
      name: 'iphone-13-landscape',
      use: {
        ...devices['iPhone 13 landscape'],
        browserName: 'webkit',
        viewport: { width: 844, height: 390 },
      },
    },
    {
      name: 'iphone-15-portrait',
      use: {
        ...devices['iPhone 13'],
        browserName: 'webkit',
        viewport: { width: 393, height: 852 },
        deviceScaleFactor: 3,
        hasTouch: true,
        isMobile: true,
      },
    },
    {
      name: 'iphone-15-landscape',
      use: {
        ...devices['iPhone 13 landscape'],
        browserName: 'webkit',
        viewport: { width: 852, height: 393 },
        deviceScaleFactor: 3,
        hasTouch: true,
        isMobile: true,
      },
    },
  ],
  webServer: {
    command: 'pnpm preview --port 4173',
    url: 'http://localhost:4173/pocket-fortress/',
    reuseExistingServer: !process.env.CI,
    timeout: 30_000,
  },
});
