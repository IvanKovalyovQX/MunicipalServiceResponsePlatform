import { afterEach, expect, test, vi } from 'vitest';
import { readSessionWarning, readTokens } from './start.ts';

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
