import { afterEach, beforeEach, expect, test } from 'vitest';
import { A, B, cities, Harness, ids, names, north, west, type Instance } from './harness.ts';

let h: Harness;
let service: Instance;
beforeEach(async () => {
  h = await Harness.create();
  service = await h.instance();
  await h.sync(service);
});
afterEach(() => h.close());

const routes = () => h.rows('SELECT * FROM routing_rule ORDER BY category_id, district_id');
const [cityA, cityB] = [0, 1].map((index) => () => {
  const city = cities()[index];
  if (!city) throw new Error('No such city');
  return city;
}) as [() => ReturnType<typeof cities>[number], () => ReturnType<typeof cities>[number]];

test('AC-08 D-03 LIF-01: a new district gets units and routes by itself', async () => {
  const before = ids(await service.units());
  h.geo.cities = [{ id: A, districts: [...cityA().districts, north()] }, cityB()];
  await h.sync(service);
  const units = await service.units();
  expect(ids(units)).toHaveLength(15);
  expect(ids(units)).toEqual(expect.arrayContaining(before));
  expect(names(units).filter((name) => name.endsWith(', Північний район'))).toHaveLength(5);
  const added = ids(units).filter((id) => !before.includes(id));
  const targets = (await routes()).map(({ unit_id }) => unit_id);
  expect(targets).toHaveLength(20);
  expect(targets).toEqual(expect.arrayContaining(added));
});

test('AC-09 ADM-04: a renamed district keeps its units', async () => {
  const before = await service.units();
  const known = await routes();
  const renamed = { ...west(), name: { uk: 'Лівий район', en: 'Left District' } };
  h.geo.cities = [{ id: A, districts: [renamed, ...cityA().districts.slice(1)] }, cityB()];
  await h.sync(service);
  const after = await service.units();
  expect(ids(after)).toEqual(ids(before));
  expect(after.body.items?.[2]?.name).toEqual({
    uk: 'Електрослужба, Лівий район',
    en: 'Electrical service, Left District',
  });
  expect(await routes()).toEqual(known);
});

test('AC-10 D-02 ADM-04: a hidden district keeps its rows and returns with the same IDs', async () => {
  const before = await service.units();
  const known = await routes();
  h.geo.cities = [{ id: A, districts: [west()] }, cityB()];
  await h.sync(service);
  expect(ids(await service.units())).toEqual(ids(before).slice(0, 5));
  const all = await service.allUnits();
  expect(ids(all)).toEqual(ids(before));
  expect(all.body.items?.map(({ active }) => active)).toEqual([
    ...Array<boolean>(5).fill(true),
    ...Array<boolean>(5).fill(false),
  ]);
  expect(await routes()).toEqual(known);

  h.geo.cities = cities();
  await h.sync(service);
  expect(await service.units()).toEqual(before);
  expect(await routes()).toEqual(known);
});

test('AC-06 ADM-07: a disabled city answers 404 and keeps its data', async () => {
  const before = [await service.units(B), await service.categories(B)];
  h.geo.cities = [cityA()];
  await h.sync(service);
  expect((await service.units(B)).status).toBe(404);
  expect((await service.categories(B)).status).toBe(404);
  // Staff still need to see what they hold there.
  const all = await service.allUnits(B);
  expect(all.status).toBe(200);
  expect(all.body.items?.map(({ active }) => active)).toEqual(Array(5).fill(false));
  h.geo.cities = cities();
  await h.sync(service);
  expect([await service.units(B), await service.categories(B)]).toEqual(before);
});

test('AC-11 D-02 DF-04: an empty list of cities or districts is applied and reversible', async () => {
  const before = await service.units();
  const known = await routes();
  h.geo.cities = [];
  expect((await h.sync(service)).outcome).toBe('APPLIED');
  expect((await service.units()).status).toBe(404);
  h.geo.cities = [{ id: A, districts: [] }];
  await h.sync(service);
  expect(await service.units()).toMatchObject({ status: 200, body: { items: [] } });
  expect(ids(await service.allUnits())).toEqual(ids(before));
  expect(await routes()).toEqual(known);
  h.geo.cities = cities();
  await h.sync(service);
  expect(await service.units()).toEqual(before);
  expect(await routes()).toEqual(known);
});

test('AC-31 DF-01: a run without news changes no row', async () => {
  const before = await h.snapshot();
  expect(await h.sync(service)).toEqual({ outcome: 'APPLIED', cities: 2, applied: 2 });
  expect(await h.snapshot()).toEqual(before);
});
