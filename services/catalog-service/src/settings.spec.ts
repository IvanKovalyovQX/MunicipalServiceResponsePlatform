import { afterEach, expect, test, vi } from 'vitest';
import { readAdminSettings, readGeoSettings, readSyncSettings, readTokens } from './settings.ts';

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

const CALLERS = ['gateway', 'identity', 'media', 'complaint', 'analytics', 'notification'];
const variable = (caller: string) => `CATALOG_${caller.toUpperCase()}_TOKEN`;
const PAIRS = CALLERS.flatMap((one, index) => CALLERS.slice(index + 1).map((two) => [one, two]));

test.each(PAIRS)('AC-NFR-02 AC-55: %s and %s cannot share one token', (one = '', two = '') => {
  for (const caller of CALLERS) vi.stubEnv(variable(caller), caller);
  vi.stubEnv(variable(two), one);
  expect(() => readTokens()).toThrow('must differ');
});

test.each(CALLERS)('AC-NFR-02: the token of %s is required', (missing) => {
  for (const caller of CALLERS) vi.stubEnv(variable(caller), caller);
  vi.stubEnv(variable(missing), '');
  expect(() => readTokens()).toThrow(variable(missing));
});

test('AC-NFR-02, stage2-statistics-breakdown AC-07 (catalog only): six different tokens are accepted, stage2-threshold-email AC-10', () => {
  for (const caller of CALLERS) vi.stubEnv(variable(caller), caller);
  expect(PAIRS).toHaveLength(15);
  expect(readTokens()).toEqual(Object.fromEntries(CALLERS.map((caller) => [caller, caller])));
});

test('stage2-threshold-email AC-10 D-02: the message names every credential', () => {
  for (const caller of CALLERS) vi.stubEnv(variable(caller), 'same');
  expect(() => readTokens()).toThrow(
    new Error(
      'CATALOG_GATEWAY_TOKEN, CATALOG_IDENTITY_TOKEN, CATALOG_MEDIA_TOKEN, CATALOG_COMPLAINT_TOKEN, CATALOG_ANALYTICS_TOKEN and CATALOG_NOTIFICATION_TOKEN must differ',
    ),
  );
});

test.each(['COMPLAINT_SERVICE_URL', 'COMPLAINT_CATALOG_TOKEN', 'ASSERTION_PUBLIC_KEY'])(
  'stage1-admin-categories spec 5.5: the service does not start without %s',
  (missing) => {
    const names = ['COMPLAINT_SERVICE_URL', 'COMPLAINT_CATALOG_TOKEN', 'ASSERTION_PUBLIC_KEY'];
    for (const name of names) vi.stubEnv(name, name);
    expect(readAdminSettings().usageToken).toBe('COMPLAINT_CATALOG_TOKEN');
    vi.stubEnv(missing, '');
    expect(() => readAdminSettings()).toThrow(missing);
  },
);

test('stage3-new-city-catalog AC-01 (settings only) D-01: the credential for geo-service is required and equal to no other', () => {
  const others = [...CALLERS.map(variable), 'COMPLAINT_CATALOG_TOKEN'];
  const all = () => {
    for (const name of others) vi.stubEnv(name, `value of ${name}`);
    vi.stubEnv('GEO_SERVICE_URL', 'http://geo.test');
    vi.stubEnv('GEO_CATALOG_TOKEN', 'own');
  };
  all();
  expect(readGeoSettings()).toEqual({ url: 'http://geo.test', token: 'own' });
  vi.stubEnv('GEO_CATALOG_TOKEN', '');
  expect(readGeoSettings).toThrow('GEO_CATALOG_TOKEN');
  expect(others).toHaveLength(7);
  for (const other of others) {
    all();
    vi.stubEnv('GEO_CATALOG_TOKEN', `value of ${other}`);
    // The names of the variables, and no value.
    expect(readGeoSettings, other).toThrow(
      new Error(
        'GEO_CATALOG_TOKEN must differ from COMPLAINT_CATALOG_TOKEN and every CATALOG_*_TOKEN',
      ),
    );
  }
});
