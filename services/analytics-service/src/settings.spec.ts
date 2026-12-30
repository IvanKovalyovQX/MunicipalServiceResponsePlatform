import { afterEach, expect, test, vi } from 'vitest';
import { MOST_CONNECTIONS } from './infrastructure/database.ts';
import { readSettings, readSources } from './settings.ts';

const NAMES = [
  ...['ANALYTICS_DATABASE_URL', 'COMPLAINT_SERVICE_URL', 'COMPLAINT_ANALYTICS_TOKEN'],
  'RABBITMQ_URL',
];
const all = () => {
  for (const name of NAMES) vi.stubEnv(name, 'x');
  vi.stubEnv('ANALYTICS_SERVICE_PORT', '3008');
};
afterEach(() => vi.unstubAllEnvs());

test('stage2-facts spec 5: a setting that is missing stops the start', () => {
  all();
  expect(readSettings()).toMatchObject({ port: 3008, complaintToken: 'x', rabbitUrl: 'x' });
  for (const name of [...NAMES, 'ANALYTICS_SERVICE_PORT']) {
    all();
    vi.stubEnv(name, '');
    expect(() => readSettings(), name).toThrow(name);
  }
});

test('stage2-facts D-09: the rebuild needs neither a port nor the broker', () => {
  all();
  vi.stubEnv('RABBITMQ_URL', '');
  vi.stubEnv('ANALYTICS_SERVICE_PORT', '');
  expect(readSources().databaseUrl).toBe('x');
});

test('stage2-facts D-19: the service opens at most five connections', () => {
  expect(MOST_CONNECTIONS).toBe(5);
});
