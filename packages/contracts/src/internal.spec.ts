import { expect, test } from 'vitest';
import { isCities } from './internal.ts';

const city = {
  ...{ id: 'a', name: { uk: 'Місто', en: 'City' }, timezone: 'Europe/Kyiv' },
  ...{ enabled: false, published: false },
};

test('stage3-disabled-city AC-NFR-02 (reading only): only a whole list of cities is an answer', () => {
  expect(isCities({ items: [city] })).toBe(true);
  expect(isCities({ items: [] })).toBe(true);
  const broken = Object.keys(city).map((field) => ({ items: [city, { ...city, [field]: null }] }));
  for (const wrong of [
    ...[null, undefined, '', [], {}, { items: null }, { items: [null] }, ...broken],
    { items: [{ ...city, name: { uk: 'Місто' } }] },
  ]) {
    expect(isCities(wrong), JSON.stringify(wrong)).toBe(false);
  }
});
