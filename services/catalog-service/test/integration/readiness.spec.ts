import { afterEach, beforeEach, expect, test } from 'vitest';
import { A, Harness, B, type Instance } from './harness.ts';
import { FAULTS } from './geo-stand-in.ts';

let h: Harness;
let service: Instance;
beforeEach(async () => {
  h = await Harness.create();
  service = await h.instance();
});
afterEach(() => h.close());

const statuses = async (instance: Instance) => ({
  live: (await instance.get('/health/live', null)).status,
  ready: (await instance.get('/health/ready', null)).status,
  units: (await instance.units()).status,
  categories: (await instance.categories()).status,
  internal: (await instance.allUnits()).status,
});

test('AC-13 DF-03: without a first synchronisation nothing is claimed', async () => {
  await h.geo.stop();
  expect((await h.sync(service)).outcome).toBe('FAILED');
  expect(await statuses(service)).toEqual({
    live: 200,
    ready: 503,
    units: 503,
    categories: 503,
    internal: 503,
  });
  expect((await service.units()).body.code).toBe('SERVICE_UNAVAILABLE');
  await h.geo.start();
  await h.sync(service);
  expect(await statuses(service)).toEqual({
    live: 200,
    ready: 200,
    units: 200,
    categories: 200,
    internal: 200,
  });
});

test('AC-14 AC-29 DF-03: a restart while geo-service is down still answers', async () => {
  await h.sync(service);
  const before = [await service.units(), await service.categories()];
  await h.geo.stop();
  const restarted = await h.instance();
  expect((await h.sync(restarted)).outcome).toBe('FAILED');
  expect((await restarted.get('/health/ready', null)).status).toBe(200);
  expect([await restarted.units(), await restarted.categories()]).toEqual(before);
});

test('AC-13 DF-03: a city whose districts were never read answers 503, not an empty list', async () => {
  h.geo.faults.set(`/cities/${B}/districts#1`, FAULTS.status500);
  await h.sync(service);
  expect((await service.units(A)).status).toBe(200);
  expect((await service.units(B)).status).toBe(503);
  expect((await service.categories(B)).status).toBe(503);
  expect((await service.allUnits(B)).status).toBe(503);
});
