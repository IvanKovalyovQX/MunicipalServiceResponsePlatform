import { afterEach, expect, test, vi } from 'vitest';
import { HttpGeoDirectory } from './geo-directory.ts';

const ID = 'aaaaaaaa-0000-4000-8000-000000000001';
const OTHER = 'bbbbbbbb-0000-4000-8000-000000000001';
const UNKNOWN = 'cccccccc-0000-4000-8000-000000000001';
const city = { id: ID, name: { uk: 'Місто', en: 'City' } };
const other = { ...city, id: OTHER };
/** As the internal list shows it. */
const state = (id: string, enabled = true, published = enabled) => ({
  ...{ id, name: city.name, timezone: 'Europe/Kyiv', enabled, published },
});
const shown = (id: string, enabled = true) => ({
  ...{ id, name: city.name, timezone: 'Europe/Kyiv', enabled },
});
const page = (items: object[], nextCursor: string | null = null) =>
  Response.json({ items, nextCursor });
type Call = [url: string, init?: { headers?: Record<string, string> }];
const stubFetch = (answer: (url: string) => Response) => {
  const fetch = vi.fn((...[url]: Call) => Promise.resolve(answer(url)));
  vi.stubGlobal('fetch', fetch);
  return fetch;
};
/** Both lists of geo-service: the internal one of every city, and the public one. */
const geoWith = (cities: ReturnType<typeof state>[]) => (url: string) =>
  url.includes('/internal/')
    ? Response.json({ items: cities })
    : page(cities.filter(({ published }) => published));
const directory = () => new HttpGeoDirectory('http://geo.test', 'geo-token');
const useClock = () => vi.useFakeTimers({ toFake: ['performance'] });
const minutes = (count: number) => vi.advanceTimersByTime(count * 60_000);
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

test('names stay available from memory while geo-service is down', async () => {
  useClock();
  const fetch = stubFetch(geoWith([state(ID)]));
  const geo = directory();
  const known = await geo.cityForDisplay(ID);
  expect(known).toEqual(shown(ID));
  await geo.cityForDisplay(ID);
  expect(fetch).toHaveBeenCalledTimes(1);

  fetch.mockRejectedValue(new Error('down'));
  minutes(6);
  expect(await geo.cityForDisplay(ID)).toEqual(known);
  // Decisions need current data, so they fail instead.
  await expect(geo.city(ID)).rejects.toMatchObject({ code: 'UPSTREAM_UNAVAILABLE' });
});

test('unknown cities are not remembered', async () => {
  const fetch = stubFetch(geoWith([state(ID)]));
  const geo = directory();
  expect(await geo.cityForDisplay(UNKNOWN)).toBeNull();
  expect(await geo.cityForDisplay(UNKNOWN)).toBeNull();
  expect(fetch).toHaveBeenCalledTimes(2);
});

test('a city on a later page is found', async () => {
  stubFetch((url) => (url.includes('cursor=next') ? page([city]) : page([other], 'next')));
  expect(await directory().city(ID)).toEqual(city);
});

test('stage3-disabled-city AC-03 (reading only) ADM-01 E-01: a service that knows nothing yet names a disabled city', async () => {
  const fetch = stubFetch(geoWith([state(ID, false), state(OTHER, true, false)]));
  const geo = directory();
  expect(await geo.cityForDisplay(ID)).toEqual(shown(ID, false));
  // O-1: a city without a map is not a disabled one. The same answer named it too.
  expect(await geo.cityForDisplay(OTHER)).toEqual(shown(OTHER));
  expect(fetch).toHaveBeenCalledOnce();
  const [url, init] = fetch.mock.calls[0] ?? [];
  expect(url).toBe('http://geo.test/internal/cities');
  expect(init?.headers).toEqual({ 'x-msrp-service-token': 'geo-token' });
});

test('stage3-disabled-city AC-03 (reading only) O-2: a refused decision keeps the name and brings the mark at once', async () => {
  useClock();
  const cities = [state(ID)];
  const fetch = stubFetch((url) => geoWith(cities)(url));
  const geo = directory();
  expect(await geo.cityForDisplay(ID)).toEqual(shown(ID));
  expect(await geo.city(ID)).toEqual(city);

  cities[0] = state(ID, false);
  // The name on a screen is still fresh, and a decision does not trust it.
  expect(await geo.cityForDisplay(ID)).toEqual(shown(ID));
  expect(await geo.city(ID)).toBeNull();
  // Now geo-service cannot be asked: the name is still there.
  fetch.mockRejectedValueOnce(new Error('down'));
  expect(await geo.cityForDisplay(ID)).toEqual(shown(ID));
  expect(await geo.cityForDisplay(ID)).toEqual(shown(ID, false));
  expect(await geo.city(ID)).toBeNull();
});

test('stage3-disabled-city AC-03 (reading only): a change is shown after at most five minutes', async () => {
  useClock();
  const cities = [state(ID)];
  stubFetch((url) => geoWith(cities)(url));
  const geo = directory();
  await geo.cityForDisplay(ID);
  cities[0] = state(ID, false);
  minutes(4);
  expect(await geo.cityForDisplay(ID)).toEqual(shown(ID));
  minutes(1);
  expect(await geo.cityForDisplay(ID)).toEqual(shown(ID, false));
});

test('stage3-disabled-city AC-03 (reading only): people of several cities cost one question', async () => {
  const fetch = stubFetch(geoWith([state(ID), state(OTHER)]));
  const geo = directory();
  const names = await Promise.all([ID, OTHER, UNKNOWN].map((id) => geo.cityForDisplay(id)));
  expect(names).toEqual([shown(ID), shown(OTHER), null]);
  expect(fetch).toHaveBeenCalledOnce();
});

test.each<[string, () => Response | Promise<Response>]>([
  ['404', () => new Response('', { status: 404 })],
  ['500', () => new Response('', { status: 500 })],
  ['another body', () => Response.json({ items: [{ id: ID }] })],
  ['no answer', () => Promise.reject(new DOMException('late', 'TimeoutError'))],
])(
  'stage3-disabled-city AC-NFR-02 (identity-service only) E-07: %s is never "no such city"',
  async (_what, answer) => {
    useClock();
    const fetch = stubFetch(geoWith([state(ID, false)]));
    const geo = directory();
    expect(await geo.cityForDisplay(ID)).toEqual(shown(ID, false));
    fetch.mockImplementation(() => Promise.resolve(answer()));
    minutes(6);
    expect(await geo.cityForDisplay(ID)).toEqual(shown(ID, false));
    // With nothing known there is no name, and still no answer that the city does not exist.
    const started = directory().cityForDisplay(ID);
    await expect(started).rejects.toMatchObject({ code: 'UPSTREAM_UNAVAILABLE' });
  },
);
