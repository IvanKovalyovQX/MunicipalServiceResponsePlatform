import { defineConfig } from '@playwright/test';
import { url } from './stack/env.ts';
import { services } from './stack/services.ts';

process.loadEnvFile(new URL('../../.env', import.meta.url));
const isCi = Boolean(process.env.CI);

export default defineConfig({
  testDir: 'src',
  outputDir: 'test-results/output',
  fullyParallel: true,
  forbidOnly: isCi,
  retries: isCi ? 1 : 0,
  reporter: isCi ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: { baseURL: url('gateway') },
  projects: [
    { name: 'setup', testMatch: 'root.setup.ts' },
    { name: 'api', dependencies: ['setup'], testIgnore: ['log-scan.spec.ts', 'root.setup.ts'] },
    { name: 'log-scan', dependencies: ['api'], testMatch: 'log-scan.spec.ts' },
  ],
  webServer: services(),
});
