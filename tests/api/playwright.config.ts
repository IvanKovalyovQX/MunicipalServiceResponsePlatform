import { defineConfig } from '@playwright/test';

process.loadEnvFile(new URL('../../.env', import.meta.url));
const gateway = `http://localhost:${process.env.API_GATEWAY_PORT}`;
const geo = `http://localhost:${process.env.GEO_SERVICE_PORT}`;
const isCi = Boolean(process.env.CI);

const service = (name: string, url: string) => ({
  command: `pnpm --filter ${name} start`,
  url: `${url}/health/ready`,
  cwd: '../..',
  reuseExistingServer: !isCi,
});

export default defineConfig({
  testDir: 'src',
  fullyParallel: true,
  forbidOnly: isCi,
  retries: isCi ? 1 : 0,
  reporter: isCi ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: { baseURL: gateway },
  webServer: [service('geo-service', geo), service('api-gateway', gateway)],
});
