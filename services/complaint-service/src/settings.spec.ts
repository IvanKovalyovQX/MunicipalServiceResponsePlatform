import { afterEach, expect, test, vi } from 'vitest';
import { readTimes, readTokens, readGeoToken } from './settings.ts';

afterEach(() => vi.unstubAllEnvs());

test('spec 5.6: the times have the agreed defaults', () => {
  for (const name of [
    ...['RECOVERY_SECONDS', 'RECOVERY_AFTER_SECONDS', 'CITY_SYNC_SECONDS', 'OVERDUE_SECONDS'],
  ]) {
    vi.stubEnv(`COMPLAINT_${name}`, '');
  }
  expect(readTimes()).toEqual({
    recoverySeconds: 30,
    recoveryAfterSeconds: 120,
    citySyncSeconds: 60,
    overdueSeconds: 60,
  });
});

test('stage2-facts AC-08 stage1-deadline AC-NFR-01 SLA-02: overdue complaints never wait too long', () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  for (const [value, used] of [
    [undefined, 60],
    ['240', 240],
  ] as const) {
    vi.stubEnv('COMPLAINT_OVERDUE_SECONDS', value);
    expect(readTimes().overdueSeconds).toBe(used);
  }
  expect(warn).not.toHaveBeenCalled();
  // Older `.env` files hold 300. The service starts and says what it uses.
  for (const value of ['241', '300', '600']) {
    vi.stubEnv('COMPLAINT_OVERDUE_SECONDS', value);
    expect(readTimes().overdueSeconds).toBe(240);
    expect(warn).toHaveBeenCalledOnce();
    expect(warn.mock.lastCall?.[0]).toContain(`COMPLAINT_OVERDUE_SECONDS is ${value}, 240 is used`);
    warn.mockClear();
  }
  vi.stubEnv('COMPLAINT_OVERDUE_SECONDS', '601');
  expect(() => readTimes()).toThrow('COMPLAINT_OVERDUE_SECONDS must be at most 600');
  for (const value of ['0', '-1', '1.5', 'soon']) {
    vi.stubEnv('COMPLAINT_OVERDUE_SECONDS', value);
    expect(() => readTimes(), value).toThrow('COMPLAINT_OVERDUE_SECONDS must be a whole number');
  }
});

test('CMP-09: recovery cannot be set to take an attempt that may still be running', () => {
  vi.stubEnv('COMPLAINT_RECOVERY_AFTER_SECONDS', '6');
  expect(() => readTimes()).toThrow('at least 7');
});

test.each(['0', '-1', '1.5', 'soon', '86401'])('a time of "%s" is refused', (value) => {
  vi.stubEnv('COMPLAINT_CITY_SYNC_SECONDS', value);
  expect(() => readTimes()).toThrow('COMPLAINT_CITY_SYNC_SECONDS must be a whole number');
});

test('AC-NFR-02 D-01: the gateway and notification-service cannot share a credential', () => {
  vi.stubEnv('COMPLAINT_GATEWAY_TOKEN', 'first');
  vi.stubEnv('COMPLAINT_NOTIFICATION_TOKEN', 'second');
  vi.stubEnv('COMPLAINT_CATALOG_TOKEN', 'third');
  vi.stubEnv('COMPLAINT_ANALYTICS_TOKEN', 'fourth');
  vi.stubEnv('COMPLAINT_GEO_TOKEN', 'fifth');
  expect(readTokens()).toEqual({
    ...{ gatewayToken: 'first', notificationToken: 'second', categoryToken: 'third' },
    ...{ analyticsToken: 'fourth', mapToken: 'fifth' },
  });
  vi.stubEnv('COMPLAINT_NOTIFICATION_TOKEN', 'first');
  expect(() => readTokens()).toThrow('must differ');
  vi.stubEnv('COMPLAINT_NOTIFICATION_TOKEN', '');
  expect(() => readTokens()).toThrow('COMPLAINT_NOTIFICATION_TOKEN');
});

test('stage1-admin-categories AC-02: catalog-service has a credential of its own', () => {
  vi.stubEnv('COMPLAINT_ANALYTICS_TOKEN', 'fourth');
  vi.stubEnv('COMPLAINT_GATEWAY_TOKEN', 'first');
  vi.stubEnv('COMPLAINT_NOTIFICATION_TOKEN', 'second');
  vi.stubEnv('COMPLAINT_GEO_TOKEN', 'fifth');
  for (const shared of ['first', 'second']) {
    vi.stubEnv('COMPLAINT_CATALOG_TOKEN', shared);
    expect(() => readTokens(), shared).toThrow('must differ');
  }
  vi.stubEnv('COMPLAINT_CATALOG_TOKEN', '');
  expect(() => readTokens()).toThrow('COMPLAINT_CATALOG_TOKEN');
});

test('stage2-facts AC-07 (settings only): analytics-service has a credential of its own', () => {
  vi.stubEnv('COMPLAINT_GATEWAY_TOKEN', 'first');
  vi.stubEnv('COMPLAINT_NOTIFICATION_TOKEN', 'second');
  vi.stubEnv('COMPLAINT_CATALOG_TOKEN', 'third');
  vi.stubEnv('COMPLAINT_GEO_TOKEN', 'fifth');
  for (const shared of ['first', 'second', 'third']) {
    vi.stubEnv('COMPLAINT_ANALYTICS_TOKEN', shared);
    expect(() => readTokens(), shared).toThrow('must differ');
  }
  vi.stubEnv('COMPLAINT_ANALYTICS_TOKEN', '');
  expect(() => readTokens()).toThrow('COMPLAINT_ANALYTICS_TOKEN');
});

test('stage3-disabled-city AC-NFR-01 (settings only) E-09: the credential for the cities is required and its own', () => {
  const others = [
    ...['GATEWAY', 'NOTIFICATION', 'CATALOG', 'ANALYTICS', 'GEO'].map(
      (name) => `COMPLAINT_${name}_TOKEN`,
    ),
    ...['CATALOG', 'MEDIA', 'IDENTITY'].map((name) => `${name}_COMPLAINT_TOKEN`),
  ];
  for (const name of others) vi.stubEnv(name, name);
  vi.stubEnv('GEO_COMPLAINT_TOKEN', 'own');
  expect(readGeoToken()).toBe('own');
  for (const name of others) {
    vi.stubEnv('GEO_COMPLAINT_TOKEN', name);
    expect(() => readGeoToken(), name).toThrow('GEO_COMPLAINT_TOKEN must differ');
  }
  vi.stubEnv('GEO_COMPLAINT_TOKEN', '');
  expect(() => readGeoToken()).toThrow('GEO_COMPLAINT_TOKEN');
});

test('stage3-map-publish AC-01 (settings only) ROLE-02: geo-service has a credential of its own', () => {
  const others = ['GATEWAY', 'NOTIFICATION', 'CATALOG', 'ANALYTICS'];
  for (const name of others) vi.stubEnv(`COMPLAINT_${name}_TOKEN`, name);
  for (const shared of others) {
    vi.stubEnv('COMPLAINT_GEO_TOKEN', shared);
    expect(() => readTokens(), shared).toThrow('must differ');
  }
  vi.stubEnv('COMPLAINT_GEO_TOKEN', 'own');
  expect(readTokens().mapToken).toBe('own');
  vi.stubEnv('COMPLAINT_GEO_TOKEN', '');
  expect(() => readTokens()).toThrow('COMPLAINT_GEO_TOKEN');
});
