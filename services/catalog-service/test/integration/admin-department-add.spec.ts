import { afterAll, beforeAll, expect, test } from 'vitest';
import { Admin, GREEN, routesOf, text, unitsIn } from './admin-support.ts';
import { cities, EAST, Harness, ids, north, west, east, WEST, type Instance } from './harness.ts';

let h: Harness;
let service: Instance;
let pl: Admin;
beforeAll(async () => {
  h = await Harness.create();
  service = await h.instance();
  await h.sync(service);
  pl = new Admin(h, service.url);
});
afterAll(() => h.close());

const publish = async (...districts: ReturnType<typeof north>[]) => {
  const [first, ...others] = cities();
  if (!first) throw new Error('No city');
  h.geo.cities = [{ ...first, districts }, ...others];
  expect((await h.sync(service)).outcome).toBe('APPLIED');
};

test('stage1-admin-departments AC-03 D-09 D-10: a new department is last and has a unit in every district, also a hidden one', async () => {
  await publish(west());
  const { status, body } = await pl.postDepartment({ name: GREEN });
  expect([status, body]).toEqual([
    201,
    { id: expect.any(String) as string, name: GREEN, enabled: true, version: 1 },
  ]);
  const id = body.id as string;
  const units = await unitsIn(h, id);
  expect(Object.keys(units)).toEqual(['East District', 'West District']);
  expect(
    await h.rows('SELECT 1 FROM routing_rule WHERE unit_id = ANY($1)', [Object.values(units)]),
  ).toEqual([]);
  const [row] = await h.rows('SELECT code, position FROM department WHERE id = $1', [id]);
  expect(row).toEqual({
    code: expect.stringMatching(/^added-[\da-f-]{36}$/) as string,
    position: 6,
  });
  // Offered at once where residents see the district, and not where they do not.
  expect(ids(await service.units())).toContain(units['West District']);
  expect(ids(await service.units())).not.toContain(units['East District']);

  // The hidden district is back: the unit is the one that was made at once.
  await publish(west(), east());
  expect(await unitsIn(h, id)).toEqual(units);
  expect(ids(await service.units())).toContain(units['East District']);
  const roads = await pl.see('Road surfacing');
  await pl.changed(roads, { departmentId: id });
  expect(await routesOf(h, roads.id)).toEqual({
    'East District': 'Green spaces service, East District',
    'West District': 'Green spaces service, West District',
  });
  expect((await service.rules(roads.id, WEST)).body.unitId).toBe(units['West District']);
  expect((await service.rules(roads.id, EAST)).body.unitId).toBe(units['East District']);

  await publish(west(), east(), north());
  const all = await unitsIn(h, id);
  expect(Object.keys(all)).toEqual(['East District', 'North District', 'West District']);
  expect(all).toMatchObject(units);
  expect(await routesOf(h, roads.id)).toMatchObject({
    'North District': 'Green spaces service, North District',
  });
});

test('stage1-admin-departments AC-03 D-09: the place of a deleted department is not used again', async () => {
  const [one, two] = [text('Перша', 'First'), text('Друга', 'Second')];
  const first = await pl.addedDepartment(one);
  expect((await pl.deleteDepartment(first.id, 1)).status).toBe(204);
  const second = await pl.addedDepartment(two);
  const places = await h.rows<{ position: number }>(
    'SELECT position FROM department WHERE id = ANY($1) ORDER BY position',
    [[first.id, second.id]],
  );
  expect(places).toEqual([{ position: 7 }, { position: 8 }]);
});
