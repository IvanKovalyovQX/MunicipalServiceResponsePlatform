import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { DOWNLOAD_LIMITS, downloadForUpdate } from './download.ts';
import { ATTEMPTS } from './overpass.ts';
import { checkSource, MAX_DISTRICTS, UpdateFailure } from './source-check.ts';
import type { OsmElement } from './domain/osm.ts';

const URL_OF_SOURCE = 'http://overpass.invalid/api/interpreter';
const CITY = { osmRelationId: 10, districtAdminLevel: 7 };
let folder: string;
beforeAll(async () => {
  folder = await mkdtemp(`${tmpdir()}/msrp-download-`);
});
afterAll(() => rm(folder, { recursive: true, force: true }));

const district = (id: number) => ({ type: 'relation', id, tags: { name: 'Район' }, members: [] });
const answer = (elements: unknown[], date?: string) =>
  JSON.stringify({ osm3s: { ...(date && { timestamp_osm_base: date }) }, elements });

/** Answers the name of the boundary, then the layers in their order: districts, streets, areas, then buildings of each district. */
async function download(
  answers: readonly (() => Response | Promise<Response>)[],
  limits?: { layerBytes: number; totalBytes: number },
) {
  let asked = 0;
  const fetch = vi.fn<(url: unknown, init?: RequestInit) => Promise<Response>>(() => {
    const next = answers[Math.min(asked++, answers.length - 1)]!;
    return Promise.resolve().then(next);
  });
  const wait = vi.fn<(ms: number) => Promise<void>>(() => Promise.resolve());
  const result = await downloadForUpdate(CITY, {
    ...{ url: URL_OF_SOURCE, folder, fetch, wait },
    ...(limits && { limits }),
  }).catch((error: unknown) => {
    if (error instanceof UpdateFailure) return error.code;
    throw error;
  });
  return { result, fetch, wait };
}
const ok = (text: string) => () => new Response(text);
const TAGS = { name: 'Місто', 'name:en': 'City' };
const named = (tags: unknown = TAGS, id = CITY.osmRelationId) =>
  ok(answer([{ type: 'relation', id, tags }]));
const asked = (init?: RequestInit) =>
  new URLSearchParams(init?.body as string | URLSearchParams).get('data') ?? '';

test('stage3-map-prepare AC-05 AC-04 (the download only) ADM-01: a whole city, with the oldest date', async () => {
  const { result, fetch } = await download([
    named(),
    ok(answer([district(5)], '2027-01-01T06:00:00Z')),
    ok(answer([], '2027-01-01T05:00:00Z')),
    ok(answer([], '2027-01-01T07:00:00Z')),
    ok(answer([{ type: 'node', id: 6, lat: 1, lon: 2 }], '2027-01-01T08:00:00Z')),
  ]);
  expect(result).toMatchObject({
    ...{ elements: [{ id: 5 }, { id: 6 }], dataDate: new Date('2027-01-01T05:00:00Z') },
  });
  expect(fetch).toHaveBeenCalledTimes(5);
  for (const [url, init] of fetch.mock.calls) {
    expect(url).toBe(URL_OF_SOURCE);
    expect(init).toMatchObject({ method: 'POST', redirect: 'manual' });
  }
  const files = ['areas.json', 'buildings-5.json', 'districts.json', 'streets.json'];
  expect((await readdir(folder)).sort()).toEqual(files);
  const undated = await download([
    named(),
    ok(answer([district(5)])),
    ok(answer([], '2027-01-01T05:00:00Z')),
  ]);
  expect(undated.result).toMatchObject({ dataDate: null });
});

test('stage3-map-prepare AC-05 (the download only) ADM-01: which source gives which code', async () => {
  const refused = async (response: () => Response | Promise<Response>, calls: number) => {
    // The name and then the first layer: both are asked under the same rules.
    const name = await download([response]);
    expect(name.fetch).toHaveBeenCalledTimes(calls);
    expect(name.wait).toHaveBeenCalledTimes(calls - 1);
    const { result, fetch, wait } = await download([named(), response]);
    expect(fetch).toHaveBeenCalledTimes(1 + calls);
    expect(wait).toHaveBeenCalledTimes(calls - 1);
    expect(name.result).toBe(result);
    return result;
  };
  expect(await refused(() => new Response('x', { status: 500 }), 1)).toBe('SOURCE_UNAVAILABLE');
  const moved = { status: 302, headers: { location: 'http://elsewhere.invalid/' } };
  expect(await refused(() => new Response(null, moved), 1)).toBe('SOURCE_UNAVAILABLE');
  for (const again of [
    () => new Response('busy', { status: 429 }),
    () => Promise.reject(new TypeError('not reached')),
    ok('{"elements": ['),
    ok('{"elements": [], "remark": "runtime error"}'),
  ]) {
    expect(await refused(again, ATTEMPTS)).toBe('SOURCE_UNAVAILABLE');
  }

  const many = (count: number) => Array.from({ length: count }, (_, index) => district(index + 1));
  const over = await download([named(), ok(answer(many(MAX_DISTRICTS + 1)))]);
  expect(over.result).toBe('SOURCE_INVALID');
  expect(over.fetch).toHaveBeenCalledTimes(2);
  const most = await download([named(), ok(answer(many(MAX_DISTRICTS))), ok(answer([]))]);
  expect(most.fetch).toHaveBeenCalledTimes(4 + MAX_DISTRICTS);

  const empty = answer([]);
  const limits = { layerBytes: 100, totalBytes: 1_000 };
  const large = await download([ok(empty.padEnd(100)), ok(empty.padEnd(101))], limits);
  expect(large.result).toBe('SOURCE_TOO_LARGE');
  expect(large.fetch).toHaveBeenCalledTimes(2);
  const all = { layerBytes: 100, totalBytes: 250 };
  const total = await download([ok(empty.padEnd(100))], all);
  expect(total.result).toBe('SOURCE_TOO_LARGE');
  expect(total.fetch).toHaveBeenCalledTimes(3);
  expect(DOWNLOAD_LIMITS).toEqual({ layerBytes: 67_108_864, totalBytes: 268_435_456 });
  expect(MAX_DISTRICTS).toBe(100);
});

test('stage3-map-prepare AC-05 (values only) ADM-01: one wrong value refuses the data', () => {
  const node = { type: 'node', id: 1, lat: 50, lon: 30 };
  const way = { type: 'way', id: 1, nodes: [1, 2], geometry: [node, node] };
  const relation = { type: 'relation', id: 1, members: [{ type: 'way', role: 'outer' }] };
  const isRight = (element: object) => {
    try {
      checkSource([element as OsmElement]);
      return true;
    } catch (error) {
      expect(error).toMatchObject({ code: 'SOURCE_INVALID', message: 'SOURCE_INVALID' });
      return false;
    }
  };
  for (const right of [
    ...[node, way, relation, { ...node, tags: { name: 'x'.repeat(255) } }],
    ...[
      { ...node, tags: { name: '🏠'.repeat(255) } },
      { ...node, lat: -90, lon: 180 },
    ],
    { ...relation, members: [{ type: 'way', role: 'outer', geometry: [node] }] },
  ]) {
    expect(isRight(right)).toBe(true);
  }
  for (const wrong of [
    ...['1', 0, -1, 1.5, 2 ** 53, null].map((id) => ({ ...node, id })),
    ...[{ name: 'x'.repeat(256) }, { ['k'.repeat(256)]: 'x' }, { name: 5 }, null, 'text'].map(
      (tags) => ({ ...node, tags }),
    ),
    ...[90.1, '50', null, Number.NaN].map((lat) => ({ ...node, lat })),
    ...[
      { ...node, lon: -180.1 },
      { ...way, nodes: [1, 'two'] },
      { ...way, geometry: [node, null] },
    ],
    ...[null, { geometry: [{ lat: 1 }] }, { geometry: 'line' }].map((member) => ({
      ...relation,
      members: [member],
    })),
  ]) {
    expect(isRight(wrong), JSON.stringify(wrong)).toBe(false);
  }
});

test('stage3-new-city AC-06 (the name request only) ADM-01 D-03: the name of the boundary is asked first and once', async () => {
  const layers = [ok(answer([district(5)], '2027-01-01T06:00:00Z')), ok(answer([]))];
  const { result, fetch } = await download([named(), ...layers]);
  expect(result).toMatchObject({ sourceName: { uk: 'Місто', en: 'City' } });
  const questions = fetch.mock.calls.map(([, init]) => asked(init));
  expect(questions[0]).toContain('rel(10);out tags;');
  expect(questions.filter((it) => it.includes('out tags;'))).toHaveLength(1);
  // It is not one of the files that the next step reads.
  const files = await readdir(folder);
  expect(files.filter((it) => !/^(areas|streets|districts|buildings-\d+)\.json$/.test(it))).toEqual(
    [],
  );

  for (const nameless of [named({}), named(TAGS, 11), ok(answer([]))]) {
    expect((await download([nameless, ...layers])).result).toMatchObject({ sourceName: null });
  }
  for (const wrong of [{ name: 'x'.repeat(256) }, { name: 5 }, 'text']) {
    const { result, fetch } = await download([named(wrong), ...layers]);
    expect(result).toBe('SOURCE_INVALID');
    expect(fetch).toHaveBeenCalledOnce();
  }
  const limits = { layerBytes: 100, totalBytes: 1_000 };
  const long = await download([ok(answer([]).padEnd(101)), ...layers], limits);
  expect(long.result).toBe('SOURCE_TOO_LARGE');
  expect(long.fetch).toHaveBeenCalledOnce();
});
