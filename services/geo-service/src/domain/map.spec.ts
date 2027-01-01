import { expect, test } from 'vitest';
import { isPublished } from './map.ts';

const city = { id: 'a', name: { uk: 'Бета', en: 'Beta' }, timezone: 'Europe/Kyiv' };

test('stage3-disabled-city AC-03 (the rule only) ADM-01 O-1: a city without a map is enabled and not published', () => {
  const published = (enabled: boolean, hasMap: boolean) =>
    isPublished({ ...city, enabled, hasMap });
  expect(published(true, true)).toBe(true);
  expect(published(true, false)).toBe(false);
  expect(published(false, true)).toBe(false);
  expect(published(false, false)).toBe(false);
});
