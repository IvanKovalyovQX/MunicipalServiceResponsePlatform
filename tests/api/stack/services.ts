import { innerUrl, OVERPASS, stackEnv, url } from './env.ts';

const start = (command: string, name: string, ready: string) => ({
  // The output goes to files, which `log-scan.spec.ts` searches for personal data and secrets.
  command: `${command} > tests/api/test-results/logs/${name}.log 2>&1`,
  url: ready,
  cwd: '../..',
  env: stackEnv(),
  // A server that is already there would not be the one prepared for this run.
  reuseExistingServer: false,
});
/** It has no address to wait for. The tests that need it ask geo-service whether it answers. */
const withoutAddress = (server: ReturnType<typeof start>) => ({ ...server, url: undefined });
const service = (name: string, script: string, ready: string) =>
  start(`pnpm --filter ${name} ${script}`, name, ready);
const web = (name: string, address: string) =>
  start(
    `pnpm --filter ${name} exec vite --port ${new URL(address).port} --strictPort`,
    name,
    address,
  );

export const services = () => [
  service('geo-service', 'start', `${url('geo')}/health/ready`),
  service('overpass-double', 'start', `${OVERPASS}/control/requests`),
  withoutAddress(start('pnpm --filter geo-service start:import', 'geo-import', '')),
  // Ready once it has read the cities, so no test meets an empty catalog.
  service('catalog-service', 'start', `${url('catalog')}/health/ready`),
  service('google-double', 'start', `${url('google')}/.well-known/openid-configuration`),
  service('identity-service', 'start:test', `${url('identity')}/health/ready`),
  service('notification-service', 'start:test', `${url('notification')}/health/ready`),
  service('media-service', 'start', `${url('media')}/health/ready`),
  service('complaint-service', 'start:test', `${url('complaint')}/health/ready`),
  service('analytics-service', 'start:test', `${url('analytics')}/health/ready`),
  service('api-gateway', 'start', `${url('gateway')}/health/ready`),
];
export const webApps = () => [
  web('citizen-web', innerUrl('citizenWeb')),
  web('service-portal', innerUrl('servicePortal')),
  web('admin-panel', innerUrl('adminPanel')),
];
