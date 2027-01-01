import { generateKeyPairSync } from 'node:crypto';
import { afterEach, expect, test, vi } from 'vitest';
import { MOST_CONNECTIONS, openPool } from './infrastructure/database.ts';
import { readSettings, readSources } from './settings.ts';

const NAMES = [
  ...['ANALYTICS_DATABASE_URL', 'COMPLAINT_SERVICE_URL', 'COMPLAINT_ANALYTICS_TOKEN'],
  ...['RABBITMQ_URL', 'GEO_SERVICE_URL', 'ANALYTICS_GATEWAY_TOKEN'],
  ...['CATALOG_SERVICE_URL', 'CATALOG_ANALYTICS_TOKEN', 'GEO_ANALYTICS_TOKEN'],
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
    geoToken: 'GEO_ANALYTICS_TOKEN',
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

test('stage2-facts D-19 stage2-threshold-state D-14: the service opens at most seven connections', () => {
  expect(MOST_CONNECTIONS).toBe(7);
});

test('stage2-threshold-state AC-NFR-01 (the setting only) NFR-04: statements run without parallel workers', async () => {
  const pool = openPool('postgres://localhost/none');
  expect(pool.options).toMatchObject({
    ...{ max: 7, options: '-c max_parallel_workers_per_gather=0' },
  });
  await pool.end();
});

test('stage2-threshold-state AC-07 (the setting) D-01 invariant 9: the pause between two checks', () => {
  all();
  expect(readSettings().thresholdSeconds).toBe(60);
  for (const [value, seconds] of [
    ...([['', 60] as const, ['1', 1] as const, ['5', 5] as const] as const),
    ['86400', 86_400] as const,
  ]) {
    vi.stubEnv('ANALYTICS_THRESHOLD_SECONDS', value);
    expect(readSettings().thresholdSeconds, value).toBe(seconds);
  }
  for (const value of ['0', '1.5', '86401', '-5', 'often']) {
    vi.stubEnv('ANALYTICS_THRESHOLD_SECONDS', value);
    expect(() => readSettings(), value).toThrow(
      'ANALYTICS_THRESHOLD_SECONDS must be a whole number from 1 to 86400',
    );
    // The rebuild does not read it.
    expect(readSources().databaseUrl).toBe('x');
  }
});

test('stage2-statistics-breakdown AC-07 S-3 stage3-disabled-city AC-NFR-01 (settings only): four different credentials, three of them only for figures', () => {
  expect(TOKENS).toHaveLength(4);
  for (const one of TOKENS) {
    for (const two of TOKENS.filter((name) => name !== one)) {
      all();
      vi.stubEnv(one, two);
      expect(() => readSettings(), `${one} ${two}`).toThrow('must differ');
    }
  }
  all();
  vi.stubEnv('CATALOG_SERVICE_URL', '');
  vi.stubEnv('CATALOG_ANALYTICS_TOKEN', '');
  vi.stubEnv('GEO_ANALYTICS_TOKEN', '');
  expect(readSources().complaintToken).toBe('COMPLAINT_ANALYTICS_TOKEN');
  expect(() => readSettings()).toThrow('CATALOG_');
});
