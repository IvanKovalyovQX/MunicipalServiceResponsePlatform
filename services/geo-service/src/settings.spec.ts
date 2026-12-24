import { afterEach, expect, test, vi } from 'vitest';
import { readSettings } from './settings.ts';

afterEach(() => vi.unstubAllEnvs());

test('spec 5.8: defaults', () => {
  expect(readSettings()).toEqual({
    searchTimeoutMs: 2_000,
    searchLimits: { minChars: 3, maxChars: 150, maxWords: 20 },
    nearbyRadiusMetres: 100,
    nearbyLimit: 20,
  });
});

test.each([
  ['SEARCH_TIMEOUT_MS', '5000'],
  ['SEARCH_TIMEOUT_MS', '0'],
  ['NEARBY_LIMIT', '21'],
  ['SEARCH_MIN_CHARS', 'three'],
])('%s=%s is refused at the start', (name, value) => {
  vi.stubEnv(name, value);
  expect(readSettings).toThrow(name);
});
