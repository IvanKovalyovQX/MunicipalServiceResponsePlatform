import { afterAll, beforeAll, expect, test } from 'vitest';
import {
  CITY_A,
  CITY_B,
  controller,
  DISTRICT,
  Harness,
  K,
  KE,
  OTHER_DISTRICT,
  staff,
  UNIT,
  UNIT_2,
  UNIT_E,
  type Instance,
} from '../../harness.ts';
import { Prepared } from '../../prepared.ts';

let h: Harness;
let service: Instance;
let given: Prepared;
beforeAll(async () => {
  h = await Harness.create();
  service = await h.instance();
  given = new Prepared(h, service);
});
afterAll(() => h.end());

const unitOf = async (id: string) => (await h.trace(id)).complaint.unit_id;

test('AC-23 D-15: a unit that is inactive gets its complaint back, and can work on it', async () => {
  const { pa, ex1 } = given;
  const [taken, moved] = [await given.c(), await given.c()];
  const unit = h.catalog.units.get(UNIT);
  if (!unit) throw new Error('No unit');
  h.catalog.units.set(UNIT, { ...unit, active: false });
  h.catalog.route(K, DISTRICT, null);
  for (const { id, author } of [taken, moved]) {
    await h.reopened(service, author, id);
    expect(await unitOf(id)).toBe(UNIT);
    for (const reader of [pa, controller(), ex1]) {
      const { body } = await service.card(reader, id);
      expect(body.unit).toMatchObject({ id: UNIT, active: false });
    }
  }
  const unrouted = (await service.staffList(pa, '?unrouted=true')).body.items;
  expect(unrouted).toEqual([]);
  await h.done(service, ex1, taken.id, 'take');
  const move = { categoryId: K, districtId: OTHER_DISTRICT, comment: 'x' };
  await h.done(service, pa, moved.id, 'transfer', move);
  expect(await unitOf(moved.id)).toBe(UNIT_2);
  h.catalog.units.set(UNIT, unit);
  h.catalog.route(K, DISTRICT, UNIT);
});

test('AC-23 B-16: a category that was disabled does not matter', async () => {
  const { id, author } = await given.c();
  h.catalog.change(K, { enabled: false });
  await h.reopened(service, author, id);
  h.catalog.change(K, { enabled: true });
  expect(await unitOf(id)).toBe(UNIT);
});

test('AC-23 LIF-09: a transferred complaint returns to the unit that closed it', async () => {
  const { id, author } = await given.w();
  const ex3 = staff({ unitIds: [UNIT_E] });
  const move = { categoryId: KE, districtId: DISTRICT, comment: 'x' };
  await h.done(service, given.pa, id, 'transfer', move);
  await h.closed(service, ex3, id);
  await h.reopened(service, author, id);
  expect(await unitOf(id)).toBe(UNIT_E);
  expect((await service.staffList(ex3)).body.items.map((it) => it.id)).toEqual([id]);
});

test('AC-23 B-21: a city that was switched off does not matter', async () => {
  const { id, author } = await given.c();
  h.geo.publish(CITY_B);
  h.catalog.offCities.add(CITY_A);
  await service.service.syncCities();
  expect((await service.page(id)).status).toBe(404);
  await h.reopened(service, author, id);
  expect(await unitOf(id)).toBe(UNIT);
  await h.done(service, given.ex1, id, 'take');
  h.geo.publish(CITY_A, CITY_B);
  h.catalog.offCities.delete(CITY_A);
  await service.service.syncCities();
});
