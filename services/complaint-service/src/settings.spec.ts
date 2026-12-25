import { afterEach, expect, test, vi } from 'vitest';
import { readTimes } from './settings.ts';

afterEach(() => vi.unstubAllEnvs());

test('spec 5.6: the times have the agreed defaults', () => {
  for (const name of ['RECOVERY_SECONDS', 'RECOVERY_AFTER_SECONDS', 'CITY_SYNC_SECONDS']) {
    vi.stubEnv(`COMPLAINT_${name}`, '');
  }
  expect(readTimes()).toEqual({
    recoverySeconds: 30,
    recoveryAfterSeconds: 120,
    citySyncSeconds: 60,
  });
});

test('CMP-09: recovery cannot be set to take an attempt that may still be running', () => {
  vi.stubEnv('COMPLAINT_RECOVERY_AFTER_SECONDS', '6');
  expect(() => readTimes()).toThrow('at least 7');
});

test.each(['0', '-1', '1.5', 'soon', '86401'])('a time of "%s" is refused', (value) => {
  vi.stubEnv('COMPLAINT_CITY_SYNC_SECONDS', value);
  expect(() => readTimes()).toThrow('COMPLAINT_CITY_SYNC_SECONDS must be a whole number');
});
