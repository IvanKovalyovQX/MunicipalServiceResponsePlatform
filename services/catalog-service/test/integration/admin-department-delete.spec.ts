import { afterEach, beforeEach, expect, test } from 'vitest';
import { Admin, ago, expectRefused, GREEN, refusalOf, text, unitsIn } from './admin-support.ts';
import { A, cities, Harness, ids, north, WEST, type Instance } from './harness.ts';

let h: Harness;
let service: Instance;
let pl: Admin;
beforeEach(async () => {
  h = await Harness.create();
  service = await h.instance();
  await h.sync(service);
  pl = new Admin(h, service.url);
});
afterEach(() => h.close());

const USED_BY_CATEGORIES = [409, 'CONFLICT', 'categories INVALID'];
const USED_BY_ROUTES = [409, 'CONFLICT', 'routes INVALID'];
const withNorth = async () => {
  const [first, ...others] = cities();
  if (!first) throw new Error('No city');
  h.geo.cities = [{ ...first, districts: [...first.districts, north()] }, ...others];
  expect((await h.sync(service)).outcome).toBe('APPLIED');
};

test('stage1-admin-departments AC-07 D-11: refused while a category or a route uses it', async () => {
  const green = await pl.addedDepartment();
  const remove = () => pl.deleteDepartment(green.id, 1);
  const category = await pl.added(text('Дерева', 'Trees'), 'Green spaces service');
  await expectRefused(h, remove, USED_BY_CATEGORIES);
  const disabled = await pl.changed(category, { enabled: false });
  await expectRefused(h, remove, USED_BY_CATEGORIES);
  await pl.changed(disabled, { departmentId: await pl.department('Repair service') });

  const roads = await pl.see('Road surfacing');
  const route = (unitId: unknown) =>
    h.rows('UPDATE routing_rule SET unit_id = $3 WHERE category_id = $1 AND district_id = $2', [
      ...[roads.id, WEST, unitId],
    ]);
  const { 'West District': old } = await unitsIn(h, roads.departmentId);
  await route((await unitsIn(h, green.id))['West District']);
  await expectRefused(h, remove, USED_BY_ROUTES);
  await route(old);
  expect((await remove()).status).toBe(204);
});

test('stage1-admin-departments AC-08 D-01 D-12: closed at once, and its units stay as inactive ones', async () => {
  const road = await pl.seeDepartment('Road service');
  const roads = await pl.see('Road surfacing');
  await pl.changed(roads, { departmentId: await pl.department('Repair service') });
  const units = await unitsIn(h, road.id);
  const west = units['West District'] ?? '';
  const internal = async () => (await service.allUnits()).body.items?.find(({ id }) => id === west);
  const known = await internal();
  expect(known).toMatchObject({ active: true });
  const all = ids(await service.units()) as string[];
  const cursor = Buffer.from(west).toString('base64url');
  const following = ids(await service.units(A, `?cursor=${cursor}`));
  const at = ago(1_000);
  h.clock.set(at);
  expect((await pl.deleteDepartment(road.id, 1)).status).toBe(204);
  h.clock.set(null);

  expect(
    await h.rows('SELECT status, deleted_at, version, name FROM department WHERE id = $1', [
      road.id,
    ]),
  ).toEqual([{ status: 'DISABLED', deleted_at: at, version: 2, name: road.name }]);
  expect(await unitsIn(h, road.id)).toEqual(units);
  // The three places that decide what is active (spec 4.5).
  const gone = Object.values(units);
  expect(ids(await service.units())).toEqual(all.filter((id) => !gone.includes(id)));
  expect(await internal()).toEqual({ ...known, active: false });
  await h.rows('UPDATE routing_rule SET unit_id = $2 WHERE category_id = $1 AND district_id = $3', [
    ...[roads.id, west, WEST],
  ]);
  expect((await service.rules(roads.id, WEST)).body).toMatchObject({ unitId: null });
  // A closed unit still marks its place in the public list.
  expect(ids(await service.units(A, `?cursor=${cursor}`))).toEqual(
    following.filter((id) => !gone.includes(id as string)),
  );

  await expect(pl.seeDepartment('Road service')).rejects.toThrow('No department');
  const { id, ...content } = await pl.see('Repair works');
  const choice = [400, 'VALIDATION_FAILED', 'departmentId INVALID'];
  await expectRefused(h, () => pl.put(id, { ...content, departmentId: road.id }), choice);
  const added = { name: text('Нова', 'New'), examples: content.examples, departmentId: road.id };
  await expectRefused(h, () => pl.post(added), choice);
  await expectRefused(h, () => pl.deleteDepartment(road.id, 2), [404, 'NOT_FOUND']);
  const edit = { name: GREEN, version: 2 };
  await expectRefused(h, () => pl.putDepartment(road.id, edit), [404, 'NOT_FOUND']);
});

test('stage1-admin-departments AC-08 spec 5.7: one that was disabled by hand keeps its active units', async () => {
  const green = await pl.addedDepartment();
  await h.rows(`UPDATE department SET status = 'DISABLED' WHERE id = $1`, [green.id]);
  expect(await pl.seeDepartment('Green spaces service')).toMatchObject({ enabled: false });
  expect(ids(await service.units())).toContain((await unitsIn(h, green.id))['West District']);
});

test('stage1-admin-departments AC-09 D-14 D-21: it never comes back, and the same name is a new department', async () => {
  const green = await pl.addedDepartment();
  const old = await unitsIn(h, green.id);
  expect((await pl.deleteDepartment(green.id, 1)).status).toBe(204);
  await withNorth();
  expect(await unitsIn(h, green.id)).toEqual(old);
  const again = await pl.addedDepartment();
  expect(again.id).not.toBe(green.id);
  const fresh = await unitsIn(h, again.id);
  expect(Object.keys(fresh)).toEqual(['East District', 'North District', 'West District']);
  expect(Object.values(fresh).filter((id) => Object.values(old).includes(id))).toEqual([]);
  await h.sync(service);
  const { body } = await pl.departments();
  expect((body.items as { id: string }[]).map(({ id }) => id)).not.toContain(green.id);
});

test('stage1-admin-departments AC-09 D-14: the last department can go, and the next run restores none', async () => {
  const { items } = (await pl.list()).body as { items: { name: { en: string } }[] };
  h.clock.set(ago(10_500));
  const disabled = [];
  for (const { name } of items) {
    disabled.push(await pl.changed(await pl.see(name.en), { enabled: false }));
  }
  h.clock.set(null);
  for (const { id, version } of disabled) expect((await pl.delete(id, version)).status).toBe(204);
  const departments = (await pl.departments()).body.items as { id: string; version: number }[];
  expect(departments).toHaveLength(5);
  for (const { id, version } of departments) {
    expect(refusalOf(await pl.deleteDepartment(id, version))[0]).toBe(204);
  }
  await withNorth();
  expect((await pl.departments()).body.items).toEqual([]);
  expect(ids(await service.units())).toEqual([]);
  const units = await h.rows(
    'SELECT 1 FROM unit u JOIN district d ON d.id = u.district_id WHERE d.city_id = $1',
    [A],
  );
  expect(units).toHaveLength(10);
});
