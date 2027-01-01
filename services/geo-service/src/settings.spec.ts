import { readFileSync } from 'node:fs';
import { afterEach, expect, test, vi } from 'vitest';
import { readSettings, readTokens } from './settings.ts';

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

test('stage3-disabled-city AC-NFR-01, stage3-new-city-catalog AC-01 (settings only) E-09 D-01: credentials that are missing or equal stop the start', () => {
  const names = ['GATEWAY', 'ANALYTICS', 'IDENTITY', 'COMPLAINT', 'CATALOG'].map(
    (name) => `GEO_${name}_TOKEN`,
  );
  const all = () => names.forEach((name) => vi.stubEnv(name, name));
  all();
  expect(readTokens()).toEqual({
    gatewayToken: 'GEO_GATEWAY_TOKEN',
    callerTokens: {
      analytics: 'GEO_ANALYTICS_TOKEN',
      identity: 'GEO_IDENTITY_TOKEN',
      complaint: 'GEO_COMPLAINT_TOKEN',
      catalog: 'GEO_CATALOG_TOKEN',
    },
  });
  for (const name of names) {
    all();
    vi.stubEnv(name, '');
    expect(readTokens, name).toThrow(name);
    for (const other of names.filter((one) => one !== name)) {
      all();
      vi.stubEnv(name, other);
      expect(readTokens, `${name} ${other}`).toThrow('must differ');
    }
  }
});

test('stage3-new-city-catalog AC-01 (settings only) D-01: the message names the variables and no value, and a new installation gets its own value', () => {
  for (const name of ['GATEWAY', 'ANALYTICS', 'IDENTITY', 'COMPLAINT', 'CATALOG']) {
    vi.stubEnv(`GEO_${name}_TOKEN`, 'the-same-value');
  }
  const names = /GEO_GATEWAY_TOKEN, .+ and GEO_CATALOG_TOKEN must differ/;
  expect(readTokens).toThrow(names);
  expect(readTokens).not.toThrow('the-same-value');
  const example = readFileSync(new URL('../../../.env.example', import.meta.url), 'utf8');
  expect(example.split('\n')).toContain('GEO_CATALOG_TOKEN=<generate>');
});
