import { afterEach, expect, test, vi } from 'vitest';
import { HttpGeoDirectory } from './geo-directory.ts';

const ID = 'aaaaaaaa-0000-4000-8000-000000000001';
const city = { id: ID, name: { uk: 'Місто', en: 'City' } };
const other = { ...city, id: 'bbbbbbbb-0000-4000-8000-000000000001' };
const page = (items: object[], nextCursor: string | null = null) =>
  Response.json({ items, nextCursor });
const stubFetch = (answer: (url: string) => Response) => {
  const fetch = vi.fn((url: string) => Promise.resolve(answer(url)));
  vi.stubGlobal('fetch', fetch);
  return fetch;
};
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

test('names stay available from memory while geo-service is down', async () => {
  vi.useFakeTimers({ toFake: ['performance'] });
  const fetch = stubFetch(() => page([city]));
  const geo = new HttpGeoDirectory('http://geo.test');
  const known = await geo.cityForDisplay(ID);
  expect(known).toEqual(city);
  await geo.cityForDisplay(ID);
  expect(fetch).toHaveBeenCalledTimes(1);

  fetch.mockRejectedValue(new Error('down'));
  vi.advanceTimersByTime(6 * 60_000);
  expect(await geo.cityForDisplay(ID)).toEqual(known);
  // Decisions need current data, so they fail instead.
  await expect(geo.city(ID)).rejects.toMatchObject({ code: 'UPSTREAM_UNAVAILABLE' });
});

test('unknown cities are not remembered', async () => {
  const fetch = stubFetch(() => page([city]));
  const geo = new HttpGeoDirectory('http://geo.test');
  const unknown = 'cccccccc-0000-4000-8000-000000000001';
  expect(await geo.cityForDisplay(unknown)).toBeNull();
  expect(await geo.cityForDisplay(unknown)).toBeNull();
  expect(fetch).toHaveBeenCalledTimes(2);
});

test('a city on a later page is found', async () => {
  stubFetch((url) => (url.includes('cursor=next') ? page([city]) : page([other], 'next')));
  expect(await new HttpGeoDirectory('http://geo.test').city(ID)).toEqual(city);
});
