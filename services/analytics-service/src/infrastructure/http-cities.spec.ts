import { afterEach, expect, test, vi } from 'vitest';
import { HttpCities } from './http-cities.ts';

const city = (id: string, timezone = 'Europe/Kyiv') => ({ id, timezone, name: { uk: 'Місто' } });
const stubFetch = (answer: (url: URL) => Response) =>
  vi.stubGlobal(
    'fetch',
    vi.fn((url: URL) => Promise.resolve(answer(url))),
  );
const zones = async () => Object.fromEntries(await new HttpCities('http://geo.test').timeZones());
afterEach(() => vi.unstubAllGlobals());

test('stage2-city-statistics spec 4.7: cities of every page are read', async () => {
  stubFetch((url) =>
    url.searchParams.get('cursor') === 'next'
      ? Response.json({ items: [city('b', 'Europe/London')], nextCursor: null })
      : Response.json({ items: [city('a')], nextCursor: 'next' }),
  );
  expect(await zones()).toEqual({ a: 'Europe/Kyiv', b: 'Europe/London' });
});

test('stage2-city-statistics AC-05 (reading only): an answer that is not a list is no answer', async () => {
  const wrong = [
    ...[{}, null, { items: [], nextCursor: undefined }, { items: [{ id: 'a' }], nextCursor: null }],
    // The same page for ever.
    { items: [city('a')], nextCursor: 'again' },
  ];
  for (const body of wrong) {
    stubFetch(() => Response.json(body));
    await expect(zones(), JSON.stringify(body)).rejects.toThrow('CITIES_NOT_VALID');
  }
  stubFetch(() => new Response('', { status: 503 }));
  await expect(zones()).rejects.toThrow('CITIES_503');
});
