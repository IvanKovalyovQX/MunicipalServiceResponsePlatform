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
type Call = [url: string, init?: { headers?: Record<string, string>; redirect?: string }];
const stubFetch = (answer: (url: string) => Response) => {
  const fetch = vi.fn((...[url]: Call) => Promise.resolve(answer(url)));
  vi.stubGlobal('fetch', fetch);
  return fetch;
};
const PREPARED = 'http://geo.test/internal/prepared-cities';
/** The lists of geo-service: the two internal ones, and the public one. */
const geoWith =
  (cities: ReturnType<typeof state>[], waiting: readonly string[] = []) =>
  (url: string) => {
    if (url === PREPARED)
      return Response.json({ items: waiting.map((id) => ({ id, districts: [] })) });
    return url.includes('/internal/')
      ? Response.json({ items: cities })
      : page(cities.filter(({ published }) => published));
  };
const urlsOf = (fetch: ReturnType<typeof stubFetch>) => fetch.mock.calls.map(([url]) => url);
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
  // The second one asks whether the disabled city waits to be opened.
  expect(urlsOf(fetch)).toEqual(['http://geo.test/internal/cities', PREPARED]);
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

test('stage3-new-city-staff AC-01 AC-04 (reading only) D-04: a decision asks for waiting cities with the credential, and follows no redirect', async () => {
  const fetch = stubFetch(geoWith([state(ID, false), state(OTHER, false)], [ID]));
  const geo = directory();
  expect(await geo.isWaiting(ID)).toBe(true);
  // D-05: a city that was opened and disabled does not wait.
  expect(await geo.isWaiting(OTHER)).toBe(false);
  expect(urlsOf(fetch)).toEqual([PREPARED, PREPARED]);
  const headers = { 'x-msrp-service-token': 'geo-token' };
  expect(fetch.mock.calls[0]?.[1]).toMatchObject({ headers, redirect: 'error' });
});

test.each<[string, () => Response | Promise<Response>]>([
  ['401', () => new Response('', { status: 401 })],
  ['404', () => new Response('', { status: 404 })],
  ['another body', () => Response.json({ items: [{ id: ID }] })],
  ['no list', () => Response.json({})],
  ['a redirect', () => Promise.reject(new TypeError('unexpected redirect'))],
  ['no answer', () => Promise.reject(new DOMException('late', 'TimeoutError'))],
])(
  'stage3-new-city-staff AC-06 AC-08 (reading only) D-04: %s is neither a waiting city nor an unknown one, and only takes the mark from a screen',
  async (_what, answer) => {
    const good = geoWith([state(ID, false), state(OTHER)]);
    const fetch = stubFetch(good);
    fetch.mockImplementation((url) => Promise.resolve(url === PREPARED ? answer() : good(url)));
    const geo = directory();
    await expect(geo.isWaiting(ID)).rejects.toMatchObject({
      ...{ status: 502, code: 'UPSTREAM_UNAVAILABLE' },
    });
    expect(await geo.cityForDisplay(ID)).toEqual(shown(ID, false));
    // Decisions about an open city never ask.
    fetch.mockClear();
    expect(await geo.city(OTHER)).toEqual(other);
    expect(await geo.cityForDisplay(OTHER)).toEqual(shown(OTHER));
    expect(urlsOf(fetch)).not.toContain(PREPARED);
  },
);

test('stage3-new-city-staff AC-06 (reading only) D-04: all readings of one decision end at its limit', async () => {
  const fetch = vi.fn(
    (_url: string, { signal }: { signal: AbortSignal }) =>
      new Promise<Response>((_resolve, reject) => {
        const refuse = () => reject(signal.reason as Error);
        if (signal.aborted) refuse();
        else signal.addEventListener('abort', refuse);
      }),
  );
  vi.stubGlobal('fetch', fetch);
  const limit = new AbortController();
  const geo = directory();
  const readings = [geo.city(ID, limit.signal), geo.isWaiting(ID, limit.signal)];
  limit.abort(new Error('limit'));
  // At once, and not when the time of a single reading ends.
  expect(fetch.mock.calls.map(([, { signal }]) => signal.aborted)).toEqual([true, true]);
  for (const reading of readings) {
    await expect(reading).rejects.toMatchObject({ code: 'UPSTREAM_UNAVAILABLE' });
  }
  expect(fetch).toHaveBeenCalledTimes(2);
});

test('stage3-new-city-staff AC-08 (reading only) D-04: only a city that waits has the mark, for five minutes, and never looks disabled after its opening', async () => {
  useClock();
  const cities = [state(ID, false), state(OTHER, false)];
  const waiting = [ID];
  const fetch = stubFetch((url) => geoWith(cities, waiting)(url));
  const geo = directory();
  const marked = { ...shown(ID, false), awaitsOpening: true };
  expect(await geo.cityForDisplay(ID)).toEqual(marked);
  expect(await geo.cityForDisplay(OTHER)).toEqual(shown(OTHER, false));
  expect(fetch).toHaveBeenCalledTimes(2);

  cities[0] = state(ID);
  waiting.pop();
  minutes(4);
  expect(await geo.cityForDisplay(ID)).toEqual(marked);
  minutes(1);
  expect(await geo.cityForDisplay(ID)).toEqual(shown(ID));
});

test('stage3-new-city-staff AC-08 (reading only) D-04: a city that was opened while the mark could not be read is open', async () => {
  const cities = [state(ID, false)];
  const good = (url: string) => geoWith(cities, [ID])(url);
  const fetch = stubFetch(good);
  fetch.mockImplementation((url) =>
    Promise.resolve(url === PREPARED ? new Response('', { status: 503 }) : good(url)),
  );
  const geo = directory();
  expect(await geo.cityForDisplay(ID)).toEqual(shown(ID, false));
  cities[0] = state(ID);
  expect(await geo.cityForDisplay(ID)).toEqual(shown(ID));
});
