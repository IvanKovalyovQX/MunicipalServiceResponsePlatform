import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest';
import { padJpeg, photo } from './files.ts';
import {
  CITY_A,
  CITY_B,
  executor,
  Harness,
  LIMITS,
  problem,
  resident,
  send,
  type Instance,
} from './harness.ts';

let h: Harness;
let service: Instance;
beforeAll(async () => {
  h = await Harness.create();
  service = await h.instance();
});
afterAll(() => h.close());
beforeEach(() => {
  h.catalog.cities.set(CITY_A, { ...LIMITS });
  h.catalog.cities.set(CITY_B, { ...LIMITS });
});
const setA = (change: object) => h.catalog.cities.set(CITY_A, { ...LIMITS, ...change });
const count = async (ownerId: string) =>
  (await h.rows('SELECT 1 FROM media WHERE owner_id = $1', [ownerId])).length;

test.each([
  ['a resident', () => resident()],
  ['an executor', () => executor()],
])('AC-02 CMP-03 DF-03: the exact limits for %s', async (_name, make) => {
  const actor = make();
  expect((await service.request(actor, 'PHOTO', 10_485_760)).status).toBe(201);
  expect((await service.request(actor, 'VIDEO', 104_857_600)).status).toBe(201);
  for (const [kind, size] of [
    ['PHOTO', 10_485_761],
    ['VIDEO', 104_857_601],
  ] as const) {
    const answer = await service.request(actor, kind, size);
    expect(answer.status).toBe(422);
    expect(problem(answer)).toMatchObject({
      code: 'MEDIA_LIMIT_EXCEEDED',
      errors: [{ field: 'size' }],
    });
  }
  expect(await count(actor.accountId)).toBe(2);
});

test('AC-06 ADM-08 invariant 9: the limit is the one of the city at the time of the request', async () => {
  const actor = resident();
  const earlier = padJpeg(await photo('jpg', 64, 48), 2000);
  const ticketed = await service.ticket(actor, 'PHOTO', earlier.length);

  setA({ maxPhotoBytes: 1000 });
  expect((await service.request(actor, 'PHOTO', 1000)).status).toBe(201);
  expect((await service.request(actor, 'PHOTO', 1001)).status).toBe(422);
  expect((await service.request(actor, 'PHOTO', 1001, CITY_B)).status).toBe(201);
  expect((await service.request(executor(), 'PHOTO', 1001)).status).toBe(422);
  expect((await send(ticketed, earlier)).status).toBe(204);
  expect((await service.complete(actor, ticketed.id)).status).toBe(200);
  await service.work('PHOTO');
  expect((await service.get(actor, ticketed.id)).body.status).toBe('READY');

  setA({ maxPhotoBytes: 0 });
  expect((await service.request(actor, 'PHOTO', 1)).status).toBe(422);
  h.catalog.mode = 'fails';
  const missing = await service.request(actor, 'PHOTO', 1);
  h.catalog.mode = 'answers';
  expect([missing.status, problem(missing).code]).toEqual([502, 'UPSTREAM_UNAVAILABLE']);
  expect(await count(actor.accountId)).toBe(3);
});

test('AC-07 OI-04: a city that is switched off takes files only from its executors', async () => {
  h.catalog.cities.set(CITY_B, { ...LIMITS, published: false });
  const refused = await service.request(resident(), 'PHOTO', 1000, CITY_B);
  expect(refused.status).toBe(400);
  expect(problem(refused).errors).toMatchObject([{ field: 'cityId' }]);
  expect((await service.request(executor(CITY_B), 'PHOTO', 1000)).status).toBe(201);
});

test('AC-08 OI-03: no city can allow more than the scanner reads', async () => {
  setA({ maxVideoBytes: 1_000_000_000 });
  const actor = resident();
  expect((await service.request(actor, 'VIDEO', 268_435_456)).status).toBe(201);
  expect((await service.request(actor, 'VIDEO', 268_435_457)).status).toBe(422);
});

test('DF-13: the catalog is asked with the own credential of this service', () => {
  expect(new Set(h.catalog.tokens)).toEqual(new Set(['catalog-token']));
});
