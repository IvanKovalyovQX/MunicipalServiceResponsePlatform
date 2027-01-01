import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, expect, test, vi } from 'vitest';
import { HttpCities } from './http-cities.ts';

const city = (id: string, enabled = true) => ({
  ...{ id, name: { uk: 'Місто', en: 'City' }, timezone: 'Europe/Kyiv', enabled },
  published: enabled,
});
type Call = [url: URL, init?: { headers?: Record<string, string> }];
const stubFetch = (answer: () => Response | Promise<Response>) => {
  const fetch = vi.fn((...call: Call) => Promise.resolve(call).then(answer));
  vi.stubGlobal('fetch', fetch);
  return fetch;
};
const read = () => new HttpCities('http://geo.test', 'geo-token').timeZones();
afterEach(() => vi.unstubAllGlobals());

test('stage3-disabled-city AC-01 (reading only) ANL-01 E-07: the zones of every city, also of a disabled one', async () => {
  const fetch = stubFetch(() =>
    Response.json({ items: [city('a'), { ...city('b', false), timezone: 'Europe/London' }] }),
  );
  expect(Object.fromEntries(await read())).toEqual({ a: 'Europe/Kyiv', b: 'Europe/London' });
  const [url, init] = fetch.mock.calls[0] ?? [];
  expect(url?.href).toBe('http://geo.test/internal/cities');
  expect(init?.headers).toMatchObject({ 'x-msrp-service-token': 'geo-token' });
});

test('stage2-city-statistics AC-05 stage3-disabled-city AC-NFR-02 (reading only): an answer that is not a list is no answer', async () => {
  for (const body of [{}, null, { items: [{ id: 'a' }] }, { items: [city('a'), null] }]) {
    stubFetch(() => Response.json(body));
    await expect(read(), JSON.stringify(body)).rejects.toThrow('CITIES_NOT_VALID');
  }
  for (const status of [401, 404, 500, 503]) {
    stubFetch(() => new Response('', { status }));
    await expect(read()).rejects.toThrow(`CITIES_${status}`);
  }
});

test('stage2-statistics-breakdown AC-06 (c) (geo-service only): a list that never comes is given up after 2 s', async () => {
  let asked = 0;
  // It takes the request and never answers.
  const server = createServer(() => void asked++).listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const { port } = server.address() as AddressInfo;
  try {
    const started = performance.now();
    const cities = new HttpCities(`http://127.0.0.1:${port}`, 'geo-token');
    await expect(cities.timeZones()).rejects.toThrow('CITIES_UNAVAILABLE');
    expect(asked).toBe(1);
    expect(performance.now() - started).toBeGreaterThan(1_900);
    expect(performance.now() - started).toBeLessThan(3_000);
  } finally {
    server.closeAllConnections();
    server.close();
  }
});
