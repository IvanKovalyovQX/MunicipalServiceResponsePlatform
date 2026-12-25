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

test.each([
  ['first', 'first', 'third'],
  ['first', 'second', 'first'],
  ['first', 'second', 'second'],
])('AC-NFR-02: no two callers can share one token (%s, %s, %s)', (gateway, identity, media) => {
  vi.stubEnv('CATALOG_GATEWAY_TOKEN', gateway);
  vi.stubEnv('CATALOG_IDENTITY_TOKEN', identity);
  vi.stubEnv('CATALOG_MEDIA_TOKEN', media);
  expect(() => readTokens()).toThrow('must differ');
});

test('AC-NFR-02: three different tokens are accepted', () => {
  vi.stubEnv('CATALOG_GATEWAY_TOKEN', 'first');
  vi.stubEnv('CATALOG_IDENTITY_TOKEN', 'second');
  vi.stubEnv('CATALOG_MEDIA_TOKEN', 'third');
  expect(readTokens()).toEqual({ gateway: 'first', identity: 'second', media: 'third' });
});
