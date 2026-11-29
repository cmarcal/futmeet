import { fileURLToPath } from 'node:url';
import { defineConfig, devices } from '@playwright/test';
import { buildApiServer, buildWebServer, readSettings } from './support/config';

const settings = readSettings(process.env);
const apiDir = fileURLToPath(new URL('../../apps/api', import.meta.url));
const webDir = fileURLToPath(new URL('../../apps/web', import.meta.url));
const api = buildApiServer(settings, apiDir);
const web = buildWebServer(settings, webDir);

// Locally E2E_CHROME_PATH points at a system Chrome; CI uses the browser from `playwright install`.
const launchOptions = settings.chromePath ? { executablePath: settings.chromePath } : {};

export default defineConfig({
  testDir: 'tests',
  outputDir: 'test-results',
  // One shared local database and a single worker keep the run deterministic and cheap.
  workers: 1,
  fullyParallel: false,
  forbidOnly: !!process.env['CI'],
  retries: process.env['CI'] ? 1 : 0,
  timeout: 90_000,
  expect: { timeout: 10_000 },
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: settings.webOrigin,
    trace: 'retain-on-failure',
    launchOptions,
  },
  projects: [
    {
      name: 'mobile',
      testIgnore: /second-device\.spec\.ts/,
      use: {
        ...devices['iPhone 13'],
        browserName: 'chromium',
        viewport: { width: 390, height: 844 },
      },
    },
    {
      name: 'second-device',
      testMatch: /second-device\.spec\.ts/,
      use: { ...devices['Pixel 7'], browserName: 'chromium' },
    },
  ],
  webServer: [
    { ...api, reuseExistingServer: false, timeout: 120_000, stdout: 'ignore', stderr: 'pipe' },
    { ...web, reuseExistingServer: false, timeout: 120_000, stdout: 'ignore', stderr: 'pipe' },
  ],
});
