import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',
  testIgnore: process.env.MEASURE ? [] : ["**/performance.spec.ts"],
  timeout: 30_000,
  expect: {
    timeout: 8_000,
  },
  use: {
    baseURL: 'http://127.0.0.1:4175',
    trace: 'on-first-retry',
    ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE ? {
      launchOptions: { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE },
    } : {}),
  },
  webServer: {
    command: 'npm run build && npm start',
    url: 'http://127.0.0.1:4175',
    reuseExistingServer: false,
    env: {
      PORT: '4175',
      APP_ENV: 'test',
      APP_URL: 'http://127.0.0.1:4175',
      PUBLIC_APP_URL: 'http://127.0.0.1:4175',
      PERSISTENCE_DRIVER: 'file',
      PRECOMPUTE_ON_STARTUP: 'false',
      MENTORFIT_DATA_ROOT: '.cache/playwright',
      MENTORFIT_API_TEST_MODE: 'true',
      MENTORFIT_API_ONLY: 'false',
      GOOGLE_CLIENT_ID: '', GOOGLE_CLIENT_SECRET: '',
      STRIPE_SECRET_KEY: '', STRIPE_WEBHOOK_SECRET: '', STRIPE_PRICE_ID: '',
    },
    timeout: 120_000,
  },
  workers: 4,
  fullyParallel: true,
  projects: (['light', 'dark'] as const).map(theme => ({
    name: theme,
    use: {
      ...devices['Desktop Chrome'], viewport: { width: 1440, height: 1200 },
      colorScheme: theme,
      storageState: {
        cookies: [],
        origins: [{ origin: 'http://127.0.0.1:4175', localStorage: [{ name: 'mentorfit.theme', value: theme }] }],
      },
    },
  })),
});
