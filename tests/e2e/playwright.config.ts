import { defineConfig, devices } from '@playwright/test';
import { services, webApps } from 'api-tests/services';

process.loadEnvFile(new URL('../../.env', import.meta.url));
const isCi = Boolean(process.env.CI);

/**
 * Only the five journeys of the test plans, two of them also on small screens. Everything else is
 * proved at a lower layer (test plan, section 3).
 */
export default defineConfig({
  testDir: 'src',
  outputDir: 'test-results/output',
  workers: 1,
  timeout: 90_000,
  forbidOnly: isCi,
  retries: isCi ? 1 : 0,
  reporter: isCi ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: { ...devices['Desktop Chrome'], trace: 'retain-on-failure' },
  projects: [
    { name: 'setup', testMatch: 'root.setup.ts' },
    { name: 'chromium', dependencies: ['setup'], testMatch: '*.spec.ts' },
  ],
  webServer: [...services(), ...webApps()],
});
