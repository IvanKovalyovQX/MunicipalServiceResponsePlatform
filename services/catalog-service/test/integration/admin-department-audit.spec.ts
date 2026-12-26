import { afterAll, beforeAll, expect, test } from 'vitest';
import { Admin, ago, expectRefused, GREEN, logged, text, unitsIn } from './admin-support.ts';
import { A, EAST, Harness, WEST, type Instance } from './harness.ts';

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

const PARKS = text('Служба парків', 'Parks service');

test('stage1-admin-departments AC-11 ADM-10 D-18: one record for each saved change, with both values', async () => {
  const [created, updated, deleted] = [ago(3_000), ago(2_000), ago(1_000)];
  h.clock.set(created);
  const { id } = await pl.addedDepartment();
  h.clock.set(updated);
  expect((await pl.putDepartment(id, { name: PARKS, version: 1 })).status).toBe(200);
  // None of these leaves a record.
  expect((await pl.putDepartment(id, { name: PARKS, version: 2 })).status).toBe(200);
  expect((await pl.putDepartment(id, { name: GREEN, version: 1 })).status).toBe(409);
  expect((await pl.postDepartment({ name: PARKS })).status).toBe(409);
  h.clock.set(deleted);
  expect((await pl.deleteDepartment(id, 2)).status).toBe(204);
  h.clock.set(null);

  const byPlace = await unitsIn(h, id);
  const units = [
    { districtId: WEST, unitId: byPlace['West District'] },
    { districtId: EAST, unitId: byPlace['East District'] },
  ];
  const wanted = [
    ['created', null, { name: GREEN, units }, created],
    ['updated', { name: GREEN }, { name: PARKS }, updated],
    ['deleted', { name: PARKS, units }, null, deleted],
  ];
  expect(await h.rows('SELECT * FROM catalog_audit_log ORDER BY created_at')).toEqual(
    wanted.map(([action, old_value, new_value, created_at]) => ({
      ...{ id: expect.any(String) as string, actor_id: pl.actor.accountId, city_id: A },
      ...{ entity_type: 'DEPARTMENT', entity_id: id, action, old_value, new_value, created_at },
    })),
  );
});

test('stage1-admin-departments AC-11 invariant 7: without its record nothing is saved', async () => {
  const [one, two] = [await pl.addedDepartment(), await pl.addedDepartment(PARKS)];
  await h.rows(`CREATE FUNCTION fail() RETURNS trigger LANGUAGE plpgsql AS
    $$ BEGIN RAISE EXCEPTION 'no record'; END $$`);
  await h.rows(`CREATE TRIGGER fail BEFORE INSERT ON catalog_audit_log
    FOR EACH ROW EXECUTE FUNCTION fail()`);
  const sends = [
    () => pl.postDepartment({ name: text('Нова служба', 'New service') }),
    () => pl.putDepartment(one.id, { name: text('Інша служба', 'Other service'), version: 1 }),
    () => pl.deleteDepartment(two.id, 1),
  ];
  for (const send of sends) {
    await logged(() => expectRefused(h, send, [503, 'SERVICE_UNAVAILABLE']));
  }
  await h.rows('DROP TRIGGER fail ON catalog_audit_log');
  const statuses = [];
  for (const send of sends) statuses.push((await send()).status);
  expect(statuses).toEqual([201, 200, 204]);
});

test('stage1-admin-departments AC-11 invariant 7: a record cannot be changed or removed', async () => {
  const before = await h.rows('SELECT * FROM catalog_audit_log ORDER BY id');
  expect(before.length).toBeGreaterThan(0);
  for (const statement of [
    `UPDATE catalog_audit_log SET action = 'x' WHERE entity_type = 'DEPARTMENT'`,
    `DELETE FROM catalog_audit_log WHERE entity_type = 'DEPARTMENT'`,
    'TRUNCATE catalog_audit_log',
  ]) {
    await expect(h.rows(statement), statement).rejects.toThrow('append-only');
  }
  expect(await h.rows('SELECT * FROM catalog_audit_log ORDER BY id')).toEqual(before);
});
