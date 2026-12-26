import { afterAll, beforeAll, expect, test } from 'vitest';
import { Admin, refusalOf, routesOf, text } from './admin-support.ts';
import { A, cities, EAST, Harness, north, type Instance } from './harness.ts';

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
  h.geo.cities = [{ id: A, districts }, ...others];
  expect(first?.id).toBe(A);
  expect((await h.sync(service)).outcome).toBe('APPLIED');
};

test('AC-04 ADM-06 LIF-01: a new category is last and has a route in every district', async () => {
  const [west, east] = cities()[0]?.districts ?? [];
  if (!west || !east) throw new Error('No districts');
  await publish(west);
  expect(await h.rows('SELECT active FROM district WHERE id = $1', [EAST])).toEqual([
    { active: false },
  ]);

  const departmentId = await pl.department('Road service');
  const name = text('Вуличні меблі', 'Street furniture');
  const examples = text('Зламана лавка', 'Broken bench');
  const { status, body } = await pl.post({ name, examples, departmentId });
  expect(status).toBe(201);
  const id = body.id as string;
  expect(body).toEqual({ id, name, examples, departmentId, enabled: true, version: 1 });
  const { items = [] } = (await service.categories()).body;
  expect(items.at(-1)).toEqual({ id, name, examples, enabled: true });
  const routes = {
    'East District': 'Road service, East District',
    'West District': 'Road service, West District',
  };
  expect(await routesOf(h, id)).toEqual(routes);

  // The hidden district is back, and one more appears.
  await publish(west, east, north());
  expect(await routesOf(h, id)).toEqual({
    ...routes,
    'North District': 'Road service, North District',
  });
  const rules = await service.rules(id, EAST);
  expect(rules.body.unitId).toEqual(expect.any(String));
});

test('AC-04 spec 5.2: an addition for an unknown department is refused', async () => {
  const reply = await pl.post({
    ...{ name: text('Лавки', 'Benches'), examples: text('Лавка', 'Bench') },
    departmentId: '00000000-0000-4000-8000-000000000000',
  });
  expect(refusalOf(reply)).toEqual([400, 'VALIDATION_FAILED', 'departmentId INVALID']);
});
