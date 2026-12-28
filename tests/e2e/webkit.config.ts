import { devices, type PlaywrightTestConfig } from '@playwright/test';
import usual from './playwright.config.ts';

/** The journeys of `playwright.config.ts` in WebKit. Started by `pnpm test:webkit` only. */
const config: PlaywrightTestConfig = {
  ...usual,
  testDir: 'src',
  outputDir: 'test-results/webkit',
  // A journey that needs a second try has not passed.
  retries: 0,
  // `PLAYWRIGHT_JSON_OUTPUT_FILE` says where the report goes.
  reporter: [['list'], ['json']],
  projects: [
    { name: 'setup', testMatch: 'root.setup.ts', use: { ignoreHTTPSErrors: true } },
    {
      name: 'webkit',
      dependencies: ['setup'],
      testMatch: '*.spec.ts',
      use: {
        ...devices['Desktop Safari'],
        // The limits for the width of the map are written for one pixel per point.
        deviceScaleFactor: 1,
        // The certificate of the run. The computer does not trust it, and is not asked to.
        ignoreHTTPSErrors: true,
      },
    },
  ],
};
export default config;
