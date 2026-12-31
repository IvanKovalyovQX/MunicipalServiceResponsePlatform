import { generateKeyPairSync } from 'node:crypto';
import { afterEach, expect, test, vi } from 'vitest';
import { MOST_CONNECTIONS } from './infrastructure/database.ts';
import { readSettings, readSources } from './settings.ts';

const NAMES = [
  ...['ANALYTICS_DATABASE_URL', 'COMPLAINT_SERVICE_URL', 'COMPLAINT_ANALYTICS_TOKEN'],
  ...['RABBITMQ_URL', 'GEO_SERVICE_URL', 'ANALYTICS_GATEWAY_TOKEN'],
  ...['CATALOG_SERVICE_URL', 'CATALOG_ANALYTICS_TOKEN'],
];
const TOKENS = NAMES.filter((name) => name.endsWith('_TOKEN'));
const publicKey = generateKeyPairSync('ed25519').publicKey.export({ format: 'der', type: 'spki' });
const all = () => {
  for (const name of NAMES) vi.stubEnv(name, TOKENS.includes(name) ? name : 'x');
  vi.stubEnv('ANALYTICS_SERVICE_PORT', '3008');
  vi.stubEnv('ASSERTION_PUBLIC_KEY', publicKey.toString('base64'));
};
afterEach(() => vi.unstubAllEnvs());

test('stage2-facts spec 5: a setting that is missing stops the start', () => {
  all();
  expect(readSettings()).toMatchObject({ port: 3008, rabbitUrl: 'x' });
  expect(readSettings()).toMatchObject({
    ...{ complaintToken: 'COMPLAINT_ANALYTICS_TOKEN', gatewayToken: 'ANALYTICS_GATEWAY_TOKEN' },
    ...{ catalogToken: 'CATALOG_ANALYTICS_TOKEN', catalogUrl: 'x' },
  });
  for (const name of [...NAMES, 'ANALYTICS_SERVICE_PORT', 'ASSERTION_PUBLIC_KEY']) {
    all();
    vi.stubEnv(name, '');
    expect(() => readSettings(), name).toThrow(name);
  }
});

test('stage2-facts D-09: the rebuild needs neither a port nor the broker', () => {
  all();
  vi.stubEnv('RABBITMQ_URL', '');
  vi.stubEnv('ANALYTICS_SERVICE_PORT', '');
  // stage2-city-statistics spec 5.1: nor anything that only the figures need.
  for (const name of ['GEO_SERVICE_URL', 'ANALYTICS_GATEWAY_TOKEN', 'ASSERTION_PUBLIC_KEY']) {
    vi.stubEnv(name, '');
  }
  expect(readSources().databaseUrl).toBe('x');
});

test('stage2-facts D-19: the service opens at most five connections', () => {
  expect(MOST_CONNECTIONS).toBe(5);
});

test('stage2-statistics-breakdown AC-07 S-3 (settings only): three different credentials, two of them only for figures', () => {
  expect(TOKENS).toHaveLength(3);
  for (const [one = '', two = ''] of [
    [0, 1],
    [0, 2],
    [1, 2],
  ].map((at) => at.map((i) => TOKENS[i]))) {
    all();
    vi.stubEnv(one, two);
    expect(() => readSettings(), `${one} ${two}`).toThrow('must differ');
  }
  all();
  vi.stubEnv('CATALOG_SERVICE_URL', '');
  vi.stubEnv('CATALOG_ANALYTICS_TOKEN', '');
  expect(readSources().complaintToken).toBe('COMPLAINT_ANALYTICS_TOKEN');
  expect(() => readSettings()).toThrow('CATALOG_');
});
