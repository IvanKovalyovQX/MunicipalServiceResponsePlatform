import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: 'src',
  testMatch: 'look.pw.ts',
  outputDir: 'test-results',
  snapshotPathTemplate: 'pictures/{arg}{ext}',
  fullyParallel: true,
  workers: 4,
  reporter: 'list',
  use: { ...devices['Desktop Chrome'], baseURL: 'http://localhost', timezoneId: 'Europe/Kyiv' },
});
