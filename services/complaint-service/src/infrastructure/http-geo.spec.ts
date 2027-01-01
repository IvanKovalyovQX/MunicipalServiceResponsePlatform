import { afterEach, expect, test, vi } from 'vitest';
import { syncCities } from '../application/city-sync.ts';
import type { SavedCity } from '../application/complaint-store.ts';
import { HttpGeo } from './http-geo.ts';

const city = (id: string, enabled: boolean) => ({
  ...{ id, name: { uk: 'Бета', en: 'Beta' }, timezone: 'Pacific/Pago_Pago' },
  ...{ enabled, published: enabled },
});
const geo = new HttpGeo('http://geo.test', 'geo-token');
const saveCities = vi.fn<(cities: readonly SavedCity[]) => Promise<void>>(() => Promise.resolve());
type Call = [url: string, init?: { headers?: Record<string, string> }];
const stubFetch = (answer: () => Response | Promise<Response>) => {
  const fetch = vi.fn((...call: Call) => Promise.resolve(call).then(answer));
  vi.stubGlobal('fetch', fetch);
  return fetch;
};
afterEach(() => {
  vi.unstubAllGlobals();
  saveCities.mockClear();
});

test('stage3-disabled-city AC-06 (reading only) ADM-01 E-05: the sync takes every city with its own state', async () => {
  const fetch = stubFetch(() => Response.json({ items: [city('d', false), city('o', true)] }));
  await syncCities(geo, { saveCities });
  expect(saveCities.mock.calls).toMatchObject([
    [
      [
        { id: 'd', timezone: 'Pacific/Pago_Pago', published: false },
        { id: 'o', timezone: 'Pacific/Pago_Pago', published: true },
      ],
    ],
  ]);
  expect(fetch.mock.calls).toHaveLength(1);
  const [url, init] = fetch.mock.calls[0] ?? [];
  expect(url).toBe('http://geo.test/internal/cities');
  expect(init?.headers).toEqual({ 'x-msrp-service-token': 'geo-token' });
});

test.each<[string, () => Response | Promise<Response>]>([
  ['404', () => new Response('', { status: 404 })],
  ['500', () => new Response('', { status: 500 })],
  ['an empty body', () => new Response('')],
  ['another body', () => Response.json({ items: [{ id: 'd', timezone: 'Europe/Kyiv' }] })],
  ['no answer', () => Promise.reject(new DOMException('late', 'TimeoutError'))],
])(
  'stage3-disabled-city AC-NFR-02 (complaint-service only): after %s nothing is written',
  async (_what, answer) => {
    const fetch = stubFetch(answer);
    await expect(syncCities(geo, { saveCities })).rejects.toThrow('geo is unavailable');
    expect(fetch).toHaveBeenCalledOnce();
    expect(saveCities).not.toHaveBeenCalled();
  },
);
