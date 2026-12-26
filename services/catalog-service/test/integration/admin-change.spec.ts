import { afterAll, beforeAll, expect, test } from 'vitest';
import { Admin, ago, routesOf, text } from './admin-support.ts';
import { cities, EAST, Harness, north, type Instance, WEST } from './harness.ts';

let h: Harness;
let service: Instance;
let pl: Admin;
beforeAll(async () => {
  h = await Harness.create();
  service = await h.instance();
  const [city, ...others] = cities();
  h.geo.cities = [{ id: city?.id ?? '', districts: [...(city?.districts ?? []), north()] }];
  h.geo.cities.push(...others);
  await h.sync(service);
  // Hidden again, so its units are inactive.
  h.geo.cities = cities();
  await h.sync(service);
  pl = new Admin(h, service.url);
});
afterAll(() => h.close());

test('AC-06 ADM-06 D-03: another department takes the routes, also of an inactive unit', async () => {
  const road = await pl.see('Road surfacing');
  // One district goes to a third department, set by hand.
  await h.rows(
    `UPDATE routing_rule SET unit_id = (SELECT u.id FROM unit u JOIN department p
       ON p.id = u.department_id WHERE p.code = 'plumbing' AND u.district_id = $2)
     WHERE category_id = $1 AND district_id = $2`,
    [road.id, EAST],
  );
  expect(await routesOf(h, road.id)).toEqual({
    'East District': 'Plumbing service, East District',
    'North District': 'Road service, North District',
    'West District': 'Road service, West District',
  });
  const others = await h.rows('SELECT * FROM routing_rule WHERE category_id <> $1', [road.id]);
  const name = text('Покриття доріг', 'Road pavement');
  const examples = text('Яма', 'Pothole');
  const departmentId = await pl.department('Repair service');
  const changed = await pl.changed(road, { name, examples, departmentId });
  expect(changed).toEqual({
    ...{ id: road.id, name, examples, departmentId, enabled: true, version: 2 },
  });
  expect(await pl.see('Road pavement')).toEqual(changed);
  expect(await routesOf(h, road.id)).toEqual({
    'East District': 'Plumbing service, East District',
    'North District': 'Repair service, North District',
    'West District': 'Repair service, West District',
  });
  const rows = await h.rows('SELECT * FROM routing_rule WHERE category_id <> $1', [road.id]);
  expect(rows).toEqual(others);
  const { body } = await service.rules(road.id, WEST);
  expect(body.category).toEqual({ id: road.id, name, enabled: true });
});

test('AC-07 ADM-07 D-04: a disabled category keeps its place and routes until enabled', async () => {
  const known = await pl.see('Repair works');
  const routes = await routesOf(h, known.id);
  const disabledAt = async () =>
    (await h.rows('SELECT disabled_at FROM category WHERE id = $1', [known.id]))[0]?.disabled_at;
  const time = ago(60_000);
  h.clock.set(time);
  const disabled = await pl.changed(known, { enabled: false });
  h.clock.set(null);
  expect(await disabledAt()).toEqual(time);
  expect((await service.rules(known.id, WEST)).body.category).toMatchObject({ enabled: false });
  const { items = [] } = (await service.categories()).body;
  expect(items.map((it) => it.enabled)).toEqual([true, true, true, true, false]);
  expect(await routesOf(h, known.id)).toEqual(routes);

  const edited = await pl.changed(disabled, { examples: text('Ліфт', 'Elevator') });
  expect(await disabledAt()).toEqual(time);
  const enabled = await pl.changed(edited, { enabled: true });
  expect(enabled).toMatchObject({ enabled: true, version: 4 });
  expect(await disabledAt()).toBeNull();
  expect(await routesOf(h, known.id)).toEqual(routes);
});
