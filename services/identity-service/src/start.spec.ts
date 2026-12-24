import { afterEach, expect, test, vi } from 'vitest';
import { readSessionWarning } from './start.ts';

afterEach(() => void vi.unstubAllEnvs());

test('DF-33: the warning time is shorter than the idle limit', () => {
  vi.stubEnv('STAFF_SESSION_WARNING_SECONDS', '1799');
  expect(readSessionWarning()).toBe(1799);
  for (const value of ['1800', '0', 'soon']) {
    vi.stubEnv('STAFF_SESSION_WARNING_SECONDS', value);
    expect(readSessionWarning, value).toThrow('STAFF_SESSION_WARNING_SECONDS');
  }
});
