import { expect, test } from 'vitest';
import { regionZones, TIME_ZONES } from './time-zones.ts';

test('stage3-cities AC-04 (the list only) ADM-01 D-09: the zones are region names that every date can use', () => {
  expect(TIME_ZONES.length).toBeGreaterThan(300);
  expect(TIME_ZONES).toContain('Europe/Kyiv');
  expect(TIME_ZONES).toContain('Asia/Tokyo');
  expect(TIME_ZONES).not.toContain('Europe/Kiev');
  expect(TIME_ZONES).toEqual([...new Set(TIME_ZONES)].toSorted());
  for (const timeZone of TIME_ZONES) {
    expect(timeZone).toMatch(/^[A-Z][A-Za-z]+\/\S+$/);
    expect(timeZone).not.toMatch(/^Etc\//);
    expect(() => new Intl.DateTimeFormat('en', { timeZone }), timeZone).not.toThrow();
  }
});

test.each([
  ['the old name only', ['Europe/Kiev', 'Asia/Tokyo']],
  ['the new name only', ['Europe/Kyiv', 'Asia/Tokyo']],
  ['both names', ['Europe/Kiev', 'Europe/Kyiv', 'Asia/Tokyo']],
  ['names of offsets', ['UTC', 'EST', 'Etc/GMT+2', 'Asia/Tokyo', 'Europe/Kyiv']],
])('stage3-cities AC-04 (the list only) ADM-01: an engine with %s', (_which, known) => {
  expect(regionZones(known)).toEqual(['Asia/Tokyo', 'Europe/Kyiv']);
});
