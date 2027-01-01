import { afterEach, expect, test, vi } from 'vitest';
import { readOutgoingTokens, readSessionWarning, readTokens } from './start.ts';

afterEach(() => void vi.unstubAllEnvs());

test('DF-33: the warning time is shorter than the idle limit', () => {
  vi.stubEnv('STAFF_SESSION_WARNING_SECONDS', '1799');
  expect(readSessionWarning()).toBe(1799);
  for (const value of ['1800', '0', 'soon']) {
    vi.stubEnv('STAFF_SESSION_WARNING_SECONDS', value);
    expect(readSessionWarning, value).toThrow('STAFF_SESSION_WARNING_SECONDS');
  }
});

test('stage1-queue spec 5.4: credentials that are missing or equal stop the start', () => {
  const names = ['GATEWAY', 'NOTIFICATION', 'COMPLAINT'].map((name) => `IDENTITY_${name}_TOKEN`);
  const set = (...values: string[]) =>
    names.forEach((name, index) => vi.stubEnv(name, values[index] ?? ''));
  set('a', 'b', 'c');
  expect(readTokens()).toEqual({ gatewayToken: 'a', notificationToken: 'b', complaintToken: 'c' });
  for (const equal of [
    ['a', 'a', 'c'],
    ['a', 'b', 'a'],
    ['a', 'b', 'b'],
  ]) {
    set(...equal);
    expect(readTokens).toThrow('must differ');
  }
  set('a', 'b');
  expect(readTokens).toThrow('IDENTITY_COMPLAINT_TOKEN');
});

test('stage3-disabled-city AC-NFR-01 (settings only) E-09: the credential for the cities is required and its own', () => {
  const own = { gatewayToken: 'a', notificationToken: 'b', complaintToken: 'c' };
  vi.stubEnv('CATALOG_IDENTITY_TOKEN', 'd');
  vi.stubEnv('GEO_IDENTITY_TOKEN', 'e');
  expect(readOutgoingTokens(own)).toEqual({ geoToken: 'e', catalogToken: 'd' });
  for (const taken of ['a', 'b', 'c', 'd']) {
    vi.stubEnv('GEO_IDENTITY_TOKEN', taken);
    expect(() => readOutgoingTokens(own), taken).toThrow('GEO_IDENTITY_TOKEN must differ');
  }
  vi.stubEnv('GEO_IDENTITY_TOKEN', '');
  expect(() => readOutgoingTokens(own)).toThrow('GEO_IDENTITY_TOKEN');
});
