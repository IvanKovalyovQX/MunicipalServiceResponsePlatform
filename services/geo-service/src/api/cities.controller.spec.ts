import { expect, test } from 'vitest';
import type { MapCatalog } from '../application/map-catalog.ts';
import type { City } from '../domain/map.ts';
import { CitiesController } from './cities.controller.ts';

const city = (id: string, defaultLanguage: City['defaultLanguage']): City => ({
  ...{ id, name: { uk: 'Місто', en: 'City' }, timezone: 'Europe/Kyiv', defaultLanguage },
  ...{ bbox: [0, 0, 1, 1], releaseId: 'release' },
});

test('stage3-city-language AC-06 (mapping only) ADM-01: the public list gives the language of each city', async () => {
  const items = [city('alpha', 'uk'), city('beta', 'en')];
  const catalog = { listCities: () => Promise.resolve({ items, nextAfterId: null }) };
  const controller = new CitiesController(catalog as unknown as MapCatalog, 'http://tiles');
  const page = await controller.listCities({});
  expect(page.items.map(({ id, defaultLanguage }) => [id, defaultLanguage])).toEqual([
    ['alpha', 'uk'],
    ['beta', 'en'],
  ]);
});
