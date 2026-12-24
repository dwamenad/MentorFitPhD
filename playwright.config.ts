import { defineConfig, devices } from '@playwright/test';

// Each theme gets a distinct account store and its own real rate-limit window.
const themes = ['light','dark'] as const;
const origin = (theme:typeof themes[number]) => 'http://127.0.0.1:' + (theme==='light'?4175:4176);

export default defineConfig({
  testDir: './tests/e2e',
  testIgnore: process.env.MEASURE ? [] : ["**/performance.spec.ts"],
  timeout: 30_000,
  expect: {
    timeout: 8_000,
  },
  use: {
    trace: 'on-first-retry',
    ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE ? {
      launchOptions: { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE },
    } : {}),
  },
  webServer: themes.map(theme=>({
    command: theme==='light'?'npm run build && npm start':'npm start',
    url: origin(theme),
    reuseExistingServer: false,
    env: {
      PORT: new URL(origin(theme)).port,
      APP_ENV: 'test',
      APP_URL: origin(theme),
      PUBLIC_APP_URL: origin(theme),
      PERSISTENCE_DRIVER: 'file',
      PRECOMPUTE_ON_STARTUP: 'false',
      MENTORFIT_DATA_ROOT: '.cache/playwright-'+theme,
      MENTORFIT_API_TEST_MODE: 'true',
      MENTORFIT_API_ONLY: 'false',
      GOOGLE_CLIENT_ID: '', GOOGLE_CLIENT_SECRET: '',
      STRIPE_SECRET_KEY: 'sk_test_local_fixture', STRIPE_WEBHOOK_SECRET: 'whsec_local_fixture', STRIPE_PRICE_ID: 'price_local_fixture',
    },
    timeout: 120_000,
  })),
  workers: 4,
  fullyParallel: true,
  projects: themes.map(theme => ({
    name: theme,
    use: {
      ...devices['Desktop Chrome'], viewport: { width: 1440, height: 1200 },
      baseURL: origin(theme), colorScheme: theme,
      storageState: {
        cookies: [],
        origins: [{ origin: origin(theme), localStorage: [{ name: 'mentorfit.theme', value: theme }] }],
      },
    },
  })),
});
