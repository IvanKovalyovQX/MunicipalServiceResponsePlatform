import { expect, test } from 'vitest';
import { boundaryName, isDistrictLevel, relationOf } from './map-source.ts';

test.each([
  ...[
    ['421866', 421866],
    [' 421866\n', 421866],
    ['1', 1],
    ['999999999', 999_999_999],
  ],
  ...[
    'openstreetmap.org/relation/5',
    'http://openstreetmap.org/relation/5',
    'https://www.openstreetmap.org/relation/5',
    'HTTPS://WWW.OpenStreetMap.ORG/relation/5',
    'https://www.openstreetmap.org/relation/5/',
    'https://www.openstreetmap.org/relation/5?xhr=1',
    'openstreetmap.org/relation/5#map=11/50/30',
  ].map((text) => [text, 5]),
] as [string, number][])(
  'stage3-new-city AC-03 (reading only) ADM-01 D-03: the boundary %j is %d',
  (text, relation) => {
    expect(relationOf(text)).toBe(relation);
  },
);

test.each([
  ...['0', '000', '-1', '1e3', '1.5', '1234567890', 'abc', '٤٢', '5 6'],
  'https://www.openstreetmap.org/way/5',
  'https://www.openstreetmap.org/node/5',
  'https://www.openstreetmap.org/relation/',
  'https://www.openstreetmap.org/relation/0',
  'https://www.openstreetmap.org/relation/5abc',
  'https://www.openstreetmap.org/relation/1234567890',
  'https://evil.example/relation/5',
  'https://openstreetmap.org.evil.example/relation/5',
  'https://evilopenstreetmap.org/relation/5',
  'https://evil.openstreetmap.org/relation/5',
  'https://evil.example/openstreetmap.org/relation/5',
  'https://evilopenstreetmap.org/relation/5',
  'https://openstreetmap.org@evil.example/relation/5',
  'https://evil.example/?https://openstreetmap.org/relation/5',
  'ftp://openstreetmap.org/relation/5',
  'https://openstreetmap.org:8080/relation/5',
  `openstreetmap.org/relation/5#${'x'.repeat(200)}`,
])('stage3-new-city AC-03 (reading only) ADM-01 D-03: the boundary %j is refused', (text) => {
  expect(relationOf(text)).toBe('INVALID');
});

test('stage3-new-city AC-03 (reading only) ADM-01 D-03: an empty boundary, and the levels', () => {
  for (const text of ['', '  ', '\n']) expect(relationOf(text)).toBe('REQUIRED');
  for (const level of [1, 10, 11]) expect(isDistrictLevel(level)).toBe(true);
  for (const level of [0, 12, -1, 10.5, 1e12, Number.NaN, '10', null, undefined]) {
    expect(isDistrictLevel(level)).toBe(false);
  }
});

test('stage3-new-city AC-06 (the name only) ADM-01 D-03: the name of a boundary in both languages', () => {
  const all = { name: 'Kyiv', 'name:uk': 'Київ', 'name:en': 'Kiev City' };
  expect(boundaryName(all)).toEqual({ uk: 'Київ', en: 'Kiev City' });
  expect(boundaryName({ name: 'Київ' })).toEqual({ uk: 'Київ', en: 'Київ' });
  expect(boundaryName({ name: 'Київ', 'name:en': 'Kyiv' })).toEqual({ uk: 'Київ', en: 'Kyiv' });
  expect(boundaryName({ 'name:en': 'Kyiv' })).toEqual({ uk: 'Kyiv', en: 'Kyiv' });
  expect(boundaryName({ 'name:uk': 'Київ' })).toEqual({ uk: 'Київ', en: 'Київ' });
  const nameless: Record<string, string>[] = [
    {},
    { boundary: 'administrative' },
    { name: ' \u200b' },
    { name: 'a\u0007b' },
  ];
  for (const none of nameless) {
    expect(boundaryName(none)).toBeNull();
  }
  // Cleaned as the name of a city is: nothing invisible can turn the text around.
  expect(boundaryName({ name: ' \u202eКи\u200bїв  місто ' })?.uk).toBe('Київ місто');
  expect(boundaryName({ name: 'a\u0007b', 'name:uk': 'Київ' })).toEqual({ uk: 'Київ', en: 'Київ' });
});
