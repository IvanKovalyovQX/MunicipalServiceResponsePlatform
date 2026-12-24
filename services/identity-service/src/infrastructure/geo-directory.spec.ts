import { afterEach, expect, test, vi } from 'vitest';
import { HttpGeoDirectory } from './geo-directory.ts';

const ID = 'aaaaaaaa-0000-4000-8000-000000000001';
const city = { id: ID, name: { uk: 'Місто', en: 'City' } };
const district = { id: 'bbbbbbbb-0000-4000-8000-000000000001', name: { uk: 'Р', en: 'D' } };
const page = (items: object[]) => Response.json({ items, nextCursor: null });
const answer = (url: string) => {
  if (url.includes('/cities?')) return page([city]);
  return url.includes(ID) ? page([district]) : new Response('{}', { status: 404 });
};
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

test('names stay available from memory while geo-service is down', async () => {
  vi.useFakeTimers({ toFake: ['performance'] });
  const fetch = vi.fn((url: string) => Promise.resolve(answer(url)));
  vi.stubGlobal('fetch', fetch);
  const geo = new HttpGeoDirectory('http://geo.test');
  const known = await geo.cityUnitsForDisplay(ID);
  expect(known?.units).toHaveLength(5);
  await geo.cityUnitsForDisplay(ID);
  expect(fetch).toHaveBeenCalledTimes(2);

  fetch.mockRejectedValue(new Error('down'));
  vi.advanceTimersByTime(6 * 60_000);
  expect(await geo.cityUnitsForDisplay(ID)).toEqual(known);
  // Decisions need current data, so they fail instead.
  await expect(geo.cityUnits(ID)).rejects.toMatchObject({ code: 'UPSTREAM_UNAVAILABLE' });
});

test('unknown cities are not remembered', async () => {
  const fetch = vi.fn((url: string) => Promise.resolve(answer(url)));
  vi.stubGlobal('fetch', fetch);
  const geo = new HttpGeoDirectory('http://geo.test');
  const unknown = 'cccccccc-0000-4000-8000-000000000001';
  expect(await geo.cityUnitsForDisplay(unknown)).toBeNull();
  expect(await geo.cityUnitsForDisplay(unknown)).toBeNull();
  expect(fetch).toHaveBeenCalledTimes(4);
});
