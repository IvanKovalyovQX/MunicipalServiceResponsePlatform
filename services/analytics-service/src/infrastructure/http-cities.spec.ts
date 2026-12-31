import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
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

test('stage2-statistics-breakdown AC-06 (c) (geo-service only): a list that never comes is given up after 2 s', async () => {
  let asked = 0;
  // It takes the request and never answers.
  const server = createServer(() => void asked++).listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const { port } = server.address() as AddressInfo;
  try {
    const started = performance.now();
    const cities = new HttpCities(`http://127.0.0.1:${port}`);
    await expect(cities.timeZones()).rejects.toThrow('CITIES_UNAVAILABLE');
    expect(asked).toBe(1);
    expect(performance.now() - started).toBeGreaterThan(1_900);
    expect(performance.now() - started).toBeLessThan(3_000);
  } finally {
    server.closeAllConnections();
    server.close();
  }
});
