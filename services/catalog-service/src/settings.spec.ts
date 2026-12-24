import { afterEach, expect, test, vi } from 'vitest';
import { readSyncSettings, readTokens } from './settings.ts';

afterEach(() => vi.unstubAllEnvs());

test('AC-08 DF-02: a change is picked up well within two minutes by default', () => {
  vi.stubEnv('CATALOG_SYNC_SECONDS', '');
  vi.stubEnv('CATALOG_SYNC_RETRY_SECONDS', '');
  expect(readSyncSettings()).toEqual({ everySeconds: 60, retrySeconds: 5 });
});

test.each(['0', '-1', '1.5', 'soon', '3601'])('refuses an interval of %s', (value) => {
  vi.stubEnv('CATALOG_SYNC_SECONDS', value);
  expect(() => readSyncSettings()).toThrow('CATALOG_SYNC_SECONDS');
});

test('AC-NFR-02: the two callers cannot share one token', () => {
  vi.stubEnv('CATALOG_GATEWAY_TOKEN', 'first');
  vi.stubEnv('CATALOG_IDENTITY_TOKEN', 'first');
  expect(() => readTokens()).toThrow('must differ');
  vi.stubEnv('CATALOG_IDENTITY_TOKEN', 'second');
  expect(readTokens()).toEqual({ gateway: 'first', identity: 'second' });
});
