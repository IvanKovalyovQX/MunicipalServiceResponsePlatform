import { afterAll, beforeAll, expect, test } from 'vitest';
import { Admin, text, unitsIn } from './admin-support.ts';
import { Harness, type Instance } from './harness.ts';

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

test('stage1-admin-departments AC-06 D-03: a new name is everywhere, and nothing else changes', async () => {
  const road = await pl.seeDepartment('Road service');
  const units = await unitsIn(h, road.id);
  const others = () => h.rows('SELECT * FROM department WHERE id <> $1 ORDER BY id', [road.id]);
  const rest = async () => {
    const changing = ['department', 'catalog_audit_log'];
    return Object.entries(await h.snapshot()).filter(([table]) => !changing.includes(table));
  };
  const before = [await others(), await rest()];
  const name = text('Служба доріг', 'Highways service');
  const { status, body } = await pl.putDepartment(road.id, { name, version: 1 });
  expect([status, body]).toEqual([200, { id: road.id, name, enabled: true, version: 2 }]);
  expect(await pl.seeDepartment('Highways service')).toEqual(body);
  // The same again saves nothing.
  const again = await pl.putDepartment(road.id, { name, version: 2 });
  expect([again.status, again.body]).toEqual([200, body]);

  expect(await unitsIn(h, road.id)).toEqual(units);
  expect([await others(), await rest()]).toEqual(before);
  const wanted = {
    id: units['West District'],
    name: text('Служба доріг, Західний район', 'Highways service, West District'),
  };
  for (const list of [await service.units(), await service.allUnits()]) {
    expect(list.body.items).toContainEqual(expect.objectContaining(wanted));
  }
  const roads = await pl.see('Road surfacing');
  expect([roads.departmentId, roads.version]).toEqual([road.id, 1]);
});
