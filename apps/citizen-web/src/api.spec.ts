import { afterEach, expect, test, vi } from 'vitest';
import { ApiClient } from './api.ts';

afterEach(() => vi.unstubAllGlobals());

test('follows cursors until the last page', async () => {
  const fetchMock = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ items: [{ id: 'a' }], nextCursor: 'x/y' }))
    .mockResolvedValueOnce(Response.json({ items: [{ id: 'b' }], nextCursor: null }));
  vi.stubGlobal('fetch', fetchMock);

  expect(await new ApiClient().listDistricts('c')).toEqual([{ id: 'a' }, { id: 'b' }]);
  expect(fetchMock.mock.calls.map(([url]: unknown[]) => url)).toEqual([
    '/api/v1/cities/c/districts',
    '/api/v1/cities/c/districts?cursor=x%2Fy',
  ]);
});

test('reports the problem code', async () => {
  const response = Response.json({ code: 'NOT_FOUND' }, { status: 404 });
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response));
  await expect(new ApiClient().listCities()).rejects.toMatchObject({
    status: 404,
    code: 'NOT_FOUND',
  });
});

test('reports an error that is not JSON', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('<html>', { status: 502 })));
  await expect(new ApiClient().listCities()).rejects.toMatchObject({ status: 502 });
});
