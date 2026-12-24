import { afterEach, expect, test, vi } from 'vitest';
import { HttpCatalogDirectory } from './catalog-directory.ts';

const CITY = 'aaaaaaaa-0000-4000-8000-000000000001';
const unit = (active: boolean) => ({
  id: 'u1',
  districtId: 'd1',
  name: { uk: 'С', en: 'S' },
  active,
});
const answer = (active: boolean) => Response.json({ items: [unit(active)] });
const stubFetch = () => {
  const fetch = vi.fn<(url: string, init: RequestInit) => Promise<Response>>();
  vi.stubGlobal('fetch', fetch);
  return fetch;
};
const create = () => new HttpCatalogDirectory('http://catalog.test', 'secret');
afterEach(() => vi.unstubAllGlobals());

test('AC-26 DF-09: screens ask first, and fall back to the last answer', async () => {
  const fetch = stubFetch();
  const catalog = create();
  fetch.mockResolvedValueOnce(answer(true));
  expect(await catalog.unitsForDisplay(CITY)).toEqual({ units: [unit(true)], isCurrent: true });
  // A change is seen at once: an answer is remembered only for an outage.
  fetch.mockResolvedValueOnce(answer(false));
  expect(await catalog.unitsForDisplay(CITY)).toEqual({ units: [unit(false)], isCurrent: true });
  fetch.mockRejectedValue(new Error('down'));
  expect(await catalog.unitsForDisplay(CITY)).toEqual({ units: [unit(false)], isCurrent: false });
  expect(await create().unitsForDisplay(CITY)).toEqual({ units: [], isCurrent: false });
  await expect(catalog.units(CITY)).rejects.toMatchObject({ code: 'UPSTREAM_UNAVAILABLE' });
});

test.each([
  ['503', () => new Response('{}', { status: 503 })],
  ['401', () => new Response('{}', { status: 401 })],
  ['another shape', () => Response.json({ units: [] })],
  ['no JSON', () => new Response('<html>')],
])('AC-26 DF-09: %s is not an answer', async (_label, bad) => {
  stubFetch().mockImplementation(() => Promise.resolve(bad()));
  await expect(create().units(CITY)).rejects.toMatchObject({ code: 'UPSTREAM_UNAVAILABLE' });
  expect(await create().unitsForDisplay(CITY)).toEqual({ units: [], isCurrent: false });
});

test('AC-25: a city that the catalog does not know has no units, and is not remembered', async () => {
  const fetch = stubFetch();
  const catalog = create();
  fetch.mockResolvedValueOnce(answer(true));
  await catalog.units(CITY);
  fetch.mockResolvedValueOnce(new Response('{}', { status: 404 }));
  expect(await catalog.unitsForDisplay(CITY)).toEqual({ units: [], isCurrent: true });
  fetch.mockRejectedValue(new Error('down'));
  expect(await catalog.unitsForDisplay(CITY)).toEqual({ units: [], isCurrent: false });
});

test('sends its own credential to the internal address', async () => {
  const fetch = stubFetch();
  fetch.mockResolvedValue(answer(true));
  await create().units(CITY);
  expect(fetch.mock.calls[0]?.[0]).toBe(`http://catalog.test/internal/cities/${CITY}/units`);
  expect(fetch.mock.calls[0]?.[1].headers).toEqual({ 'x-msrp-service-token': 'secret' });
});
