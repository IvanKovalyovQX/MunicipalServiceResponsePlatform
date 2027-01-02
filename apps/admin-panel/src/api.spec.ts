import { afterEach, expect, test, vi } from 'vitest';
import { AdminApi } from './api.ts';
import { countMissing, onlyMissing } from './route-state.ts';

afterEach(() => vi.unstubAllGlobals());

const NAME = { uk: 'Назва', en: 'Name' };
const routing = (id: string, active: boolean) => ({
  ...{ id, name: NAME, enabled: true, departmentId: 'd' },
  rules: [
    {
      district: { id: 'west', name: NAME, active: true },
      unit: {
        ...{ id: 'u', departmentId: 'd', departmentName: NAME, active },
        ...{ districtId: 'west', districtName: NAME },
      },
    },
  ],
});

test('stage1-admin-routes AC-02 AC-06 R-3: a gap on the second page is counted and found', async () => {
  const pages: Record<string, object> = {
    '/routing-rules': { items: [routing('first', true)], nextCursor: 'next' },
    '/routing-rules?cursor=next': { items: [routing('second', false)], nextCursor: null },
    '/units': { items: [{ id: 'u1' }], nextCursor: 'more' },
    '/units?cursor=more': { items: [{ id: 'u2' }], nextCursor: null },
  };
  vi.stubGlobal('fetch', (url: string) =>
    Promise.resolve(Response.json(pages[url.replace('/api/v1/admin/cities/a', '')])),
  );
  const api = new AdminApi('');
  const all = await api.listRouting('a');
  expect(all.map(({ id }) => id)).toEqual(['first', 'second']);
  expect(countMissing(all)).toBe(1);
  expect(onlyMissing(all).map(({ id }) => id)).toEqual(['second']);
  expect((await api.listUnits('a')).map(({ id }) => id)).toEqual(['u1', 'u2']);
});

test('stage1-admin-reasons AC-02: reasons on the second page are in the list', async () => {
  const pages: Record<string, object> = {
    '/rejection-reasons': { items: [{ id: 'first' }], nextCursor: 'next' },
    '/rejection-reasons?cursor=next': { items: [{ id: 'second' }], nextCursor: null },
  };
  vi.stubGlobal('fetch', (url: string) =>
    Promise.resolve(Response.json(pages[url.replace('/api/v1/admin/cities/a', '')])),
  );
  const all = await new AdminApi('').listReasons('a');
  expect(all.map(({ id }) => id)).toEqual(['first', 'second']);
});

test('stage3-boundary-page AC-07 (the request only) ADM-11 G-2: a discard is one request with what the admin saw, and is never sent again', async () => {
  const fetched = vi.fn<typeof fetch>(() =>
    Promise.resolve(Response.json({ code: 'SERVICE_UNAVAILABLE' }, { status: 503 })),
  );
  vi.stubGlobal('fetch', fetched);
  const outline = { type: 'MultiPolygon' as const, coordinates: [] };
  const seen = {
    ...{ cityId: 'a', version: 7, base: 'b'.repeat(64), state: 'CURRENT' as const, districts: [] },
    draft: {
      ...{ savedAt: '2027-01-01T10:00:00.000Z', savedByMe: true },
      districts: [{ districtId: 'west', name: NAME, outline }],
    },
  };
  await expect(new AdminApi('').discardBoundaryDraft('a', seen)).rejects.toMatchObject({
    status: 503,
  });
  expect(fetched).toHaveBeenCalledTimes(1);
  const [url, init] = fetched.mock.calls[0]!;
  expect([url, init?.method]).toEqual(['/api/v1/admin/cities/a/boundary-draft', 'PUT']);
  expect(JSON.parse(init?.body as string)).toEqual({ version: 7, base: seen.base, districts: [] });
});

test('stage3-boundary-move AC-06 AC-07 (the request only) ADM-11 G-4: a save is one request with the whole draft, and is never sent again', async () => {
  const outline = {
    type: 'MultiPolygon' as const,
    coordinates: [[[[30, 50] as [number, number]]]],
  };
  const body = { version: 7, base: 'b'.repeat(64), districts: [{ districtId: 'west', outline }] };
  const ended = vi.fn();
  const answers: [answer: () => Promise<Response>, what: object, isEnded: boolean][] = [
    [() => Promise.reject(new TypeError('no network')), { message: 'no network' }, false],
    ...(
      [
        [503, 'SERVICE_UNAVAILABLE'],
        [401, 'UNAUTHENTICATED'],
      ] as const
    ).map(([status, code]): (typeof answers)[number] => [
      () => Promise.resolve(Response.json({ code }, { status })),
      ...([{ status }, status === 401] as const),
    ]),
  ];
  for (const [answer, what, isEnded] of answers) {
    const fetched = vi.fn<typeof fetch>(answer);
    vi.stubGlobal('fetch', fetched);
    ended.mockClear();
    await expect(new AdminApi('', ended).saveBoundaryDraft('a', body)).rejects.toMatchObject(what);
    expect(fetched).toHaveBeenCalledTimes(1);
    const [url, init] = fetched.mock.calls[0]!;
    expect([url, init?.method]).toEqual(['/api/v1/admin/cities/a/boundary-draft', 'PUT']);
    expect(JSON.parse(init?.body as string)).toEqual(body);
    expect(ended).toHaveBeenCalledTimes(isEnded ? 1 : 0);
  }
});
