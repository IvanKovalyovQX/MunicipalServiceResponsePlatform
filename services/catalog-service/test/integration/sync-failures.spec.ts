import { afterAll, afterEach, beforeAll, expect, test, vi } from 'vitest';
import { SyncLoop } from '../../src/infrastructure/sync-loop.ts';
import { HttpPublishedCities } from '../../src/infrastructure/http-published-cities.ts';
import { FAULTS, type Fault } from './geo-stand-in.ts';
import { A, B, cities, Harness, north, NOW, west, type Instance } from './harness.ts';

let h: Harness;
let service: Instance;
beforeAll(async () => {
  h = await Harness.create();
  // Pages of one row, so that every list has a second page that can fail.
  h.geo.pageSize = 1;
  service = await h.instance();
  await h.sync(service);
});
afterEach(() => {
  h.geo.faults.clear();
  h.geo.cities = cities();
});
afterAll(() => h.close());

const DISTRICTS = `/cities/${A}/districts`;
/** What a wrong conclusion would change: one district is renamed, one gone and one is new. */
const news = () => {
  const renamed = { ...west(), name: { uk: 'Інший район', en: 'Other District' } };
  h.geo.cities = [{ id: A, districts: [renamed, north()] }];
};

test.each<[string, Fault, object]>([
  ['an error', FAULTS.status500, { reason: 'STATUS', status: 500 }],
  ['a text that is not JSON', FAULTS.notJson, { reason: 'INVALID' }],
  ['another shape', FAULTS.wrongShape, { reason: 'INVALID' }],
  ['no cursor field', FAULTS.noCursor, { reason: 'INVALID' }],
  ['404', FAULTS.notFound, { reason: 'NOT_FOUND', status: 404 }],
  ['a broken connection', FAULTS.breaks, { reason: 'UNREACHABLE' }],
  ['a redirect to nowhere', FAULTS.redirect, { reason: 'UNREACHABLE' }],
])('AC-12 D-02: %s on any page of districts changes nothing', async (_label, fault, failure) => {
  const before = await h.snapshot();
  for (const page of [1, 2]) {
    news();
    h.geo.faults.set(`${DISTRICTS}#${page}`, fault);
    // City B is not listed any more, which was read completely, so it is left out here.
    h.geo.cities.push(...cities().slice(1));
    const outcome = await h.sync(service);
    expect(outcome).toEqual({
      outcome: 'APPLIED',
      cities: 2,
      applied: 1,
      failures: [{ cityId: A, ...failure }],
    });
    expect(await h.snapshot()).toEqual(before);
    h.geo.faults.clear();
  }
});

test('AC-12 D-02: an incomplete city list changes nothing at all', async () => {
  const before = await h.snapshot();
  for (const page of [1, 2]) {
    news();
    h.geo.cities.push({ id: 'cccccccc-0000-4000-8000-000000000003', districts: [] });
    h.geo.faults.set(`/cities#${page}`, FAULTS.status500);
    expect(await h.sync(service)).toEqual({
      outcome: 'FAILED',
      cities: 0,
      applied: 0,
      failures: [{ reason: 'STATUS', status: 500 }],
    });
    expect(await h.snapshot()).toEqual(before);
    h.geo.faults.clear();
  }
});

test('AC-12 D-02: an answer that takes longer than 3 s changes nothing', async () => {
  const before = await h.snapshot();
  h.geo.faults.set('/cities#2', FAULTS.hangs);
  const startedAt = performance.now();
  expect(await h.sync(service)).toMatchObject({ failures: [{ reason: 'TIMEOUT' }] });
  expect(performance.now() - startedAt).toBeLessThan(4_000);
  expect(await h.snapshot()).toEqual(before);
});

test('AC-12 D-02: while geo-service is stopped, units stay available', async () => {
  const [before, units] = [await h.snapshot(), await service.units()];
  await h.geo.stop();
  expect(await h.sync(service)).toMatchObject({ failures: [{ reason: 'UNREACHABLE' }] });
  expect(await h.snapshot()).toEqual(before);
  expect(await service.units()).toEqual(units);
  await h.geo.start();
});

test('AC-12 D-02: a failing city does not hold back another one', async () => {
  h.geo.faults.set(`${DISTRICTS}#1`, FAULTS.status500);
  h.geo.cities = cities().map((city) =>
    city.id === B ? { ...city, districts: [...city.districts, north()] } : city,
  );
  expect(await h.sync(service)).toMatchObject({ outcome: 'APPLIED', applied: 1 });
  expect((await service.units(B)).body.items).toHaveLength(10);
  expect((await service.units(A)).body.items).toHaveLength(10);
});

test('AC-13 DF-03: failed runs are repeated soon, successful ones after the long wait', async () => {
  const fresh = await Harness.create();
  const outcomes: string[] = [];
  let loop: SyncLoop | undefined;
  try {
    const { lock, reader } = await fresh.instance();
    await fresh.geo.stop();
    loop = new SyncLoop({
      published: new HttpPublishedCities(fresh.geo.url, 'test'),
      lock,
      reader,
      clock: { now: () => NOW },
      everySeconds: 3_600,
      retrySeconds: 0.2,
      write: (line) => outcomes.push((JSON.parse(line) as { outcome: string }).outcome),
    });
    loop.start();
    await vi.waitUntil(() => outcomes.length >= 2, { timeout: 5_000 });
    expect(new Set(outcomes)).toEqual(new Set(['FAILED']));
    await fresh.geo.start();
    await vi.waitUntil(() => outcomes.at(-1) === 'APPLIED', { timeout: 5_000 });
    const runs = outcomes.length;
    await new Promise((resolve) => setTimeout(resolve, 1_000));
    expect(outcomes).toHaveLength(runs);
  } finally {
    loop?.stop();
    await fresh.close();
  }
});

test('AC-NFR-03: each run writes one line without the answer or the address', async () => {
  const lines: string[] = [];
  h.geo.faults.set('/cities#1', FAULTS.status500);
  const loop = new SyncLoop({
    published: new HttpPublishedCities(h.geo.url, 'test'),
    lock: service.lock,
    reader: service.reader,
    clock: { now: () => NOW },
    everySeconds: 3_600,
    retrySeconds: 3_600,
    write: (line) => lines.push(line),
  });
  loop.start();
  await vi.waitUntil(() => lines.length > 0);
  loop.stop();
  expect(lines.map((line) => JSON.parse(line) as unknown)).toEqual([
    {
      service: 'catalog-service',
      event: 'synchronisation',
      outcome: 'FAILED',
      cities: 0,
      applied: 0,
      failures: [{ reason: 'STATUS', status: 500 }],
    },
  ]);
});
