import { generateKeyPairSync } from 'node:crypto';
import { afterEach, expect, test, vi } from 'vitest';
import { MOST_CONNECTIONS } from './infrastructure/database.ts';
import { readSettings, readSources } from './settings.ts';

const NAMES = [
  ...['ANALYTICS_DATABASE_URL', 'COMPLAINT_SERVICE_URL', 'COMPLAINT_ANALYTICS_TOKEN'],
  ...['RABBITMQ_URL', 'GEO_SERVICE_URL', 'ANALYTICS_GATEWAY_TOKEN'],
];
const publicKey = generateKeyPairSync('ed25519').publicKey.export({ format: 'der', type: 'spki' });
const all = () => {
  for (const name of NAMES) vi.stubEnv(name, 'x');
  vi.stubEnv('ANALYTICS_SERVICE_PORT', '3008');
  vi.stubEnv('ASSERTION_PUBLIC_KEY', publicKey.toString('base64'));
};
afterEach(() => vi.unstubAllEnvs());

test('stage2-facts spec 5: a setting that is missing stops the start', () => {
  all();
  expect(readSettings()).toMatchObject({ port: 3008, complaintToken: 'x', rabbitUrl: 'x' });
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
