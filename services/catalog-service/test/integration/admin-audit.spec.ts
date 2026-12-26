import type { AdminCategory } from '@msrp/contracts';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { Admin, ago, expectRefused, logged, text } from './admin-support.ts';
import { A, EAST, Harness, WEST } from './harness.ts';

let h: Harness;
let pl: Admin;
beforeAll(async () => {
  h = await Harness.create();
  const service = await h.instance();
  await h.sync(service);
  pl = new Admin(h, service.url);
});
afterAll(() => h.close());

const recordsOf = (id: string) =>
  h.rows('SELECT * FROM catalog_audit_log WHERE entity_id = $1 ORDER BY created_at, action', [id]);

test('AC-11 ADM-10 D-05: one record for each saved change, with both values', async () => {
  const [road, repair] = [
    await pl.department('Road service'),
    await pl.department('Repair service'),
  ];
  const start = ago(600_000).getTime();
  const at = (step: number) => new Date(start + step * 20_000);
  h.clock.set(at(0));
  const added = await pl.added(text('Лавки', 'Benches'));
  let now: AdminCategory = added;
  const steps = [
    { departmentId: repair },
    { enabled: false },
    { enabled: true },
    { enabled: false },
  ];
  for (const [index, over] of steps.entries()) {
    h.clock.set(at(index + 1));
    now = await pl.changed(now, over);
    // Neither of these leaves a record.
    expect(await pl.changed(now, {})).toEqual(now);
    expect((await pl.put(now.id, { ...added, id: undefined })).status).toBe(409);
  }
  const { name, examples } = added;
  const departmentId = road;
  expect((await pl.post({ name, examples, departmentId })).status).toBe(409);
  h.clock.set(at(5));
  expect((await pl.delete(now.id, now.version)).status).toBe(204);
  h.clock.set(null);

  const unitOf = async (department: string, district: string) =>
    (
      await h.rows<{ id: string }>(
        'SELECT id FROM unit WHERE department_id = $1 AND district_id = $2',
        [department, district],
      )
    )[0]?.id;
  const routesTo = async (department: string) => [
    { districtId: WEST, unitId: await unitOf(department, WEST) },
    { districtId: EAST, unitId: await unitOf(department, EAST) },
  ];
  const value = (departmentOf: string, enabled: boolean, routes?: unknown) => ({
    ...{ name, examples, departmentId: departmentOf, enabled },
    ...(routes !== undefined && { routes }),
  });
  const wanted = [
    ['created', null, value(road, true)],
    [
      'updated',
      value(road, true, await routesTo(road)),
      value(repair, true, await routesTo(repair)),
    ],
    ['disabled', value(repair, true), value(repair, false)],
    ['enabled', value(repair, false), value(repair, true)],
    ['disabled', value(repair, true), value(repair, false)],
    ['deleted', value(repair, false, await routesTo(repair)), null],
  ];
  expect(await recordsOf(added.id)).toEqual(
    wanted.map(([action, old_value, new_value], index) => ({
      ...{ id: expect.any(String) as string, actor_id: pl.actor.accountId, city_id: A },
      ...{ entity_type: 'CATEGORY', entity_id: added.id, action, old_value, new_value },
      created_at: at(index),
    })),
  );
  // The refused addition left nothing under another ID either.
  expect(await h.rows('SELECT DISTINCT entity_id FROM catalog_audit_log')).toHaveLength(1);
});

test('AC-11 invariant 7: without its record nothing is saved', async () => {
  const known = await pl.added(text('Дерева', 'Trees'));
  const old = await pl.disabled(text('Сніг', 'Snow'), ago(10_500));
  const departmentId = await pl.department('Repair service');
  const { id, ...content } = known;
  const body = { name: text('Лід', 'Ice'), examples: text('Лід', 'Ice'), departmentId };
  await h.rows(`CREATE FUNCTION fail() RETURNS trigger LANGUAGE plpgsql AS
    $$ BEGIN RAISE EXCEPTION 'no record'; END $$`);
  await h.rows(`CREATE TRIGGER fail BEFORE INSERT ON catalog_audit_log
    FOR EACH ROW EXECUTE FUNCTION fail()`);
  const sends = [
    () => pl.post(body),
    () => pl.put(id, { ...content, departmentId }),
    () => pl.delete(old.id, 2),
  ];
  for (const send of sends) {
    await logged(() => expectRefused(h, send, [503, 'SERVICE_UNAVAILABLE']));
  }
  await h.rows('DROP TRIGGER fail ON catalog_audit_log');
  const statuses = [];
  for (const send of sends) statuses.push((await send()).status);
  expect(statuses).toEqual([201, 200, 204]);
});

test('AC-11 invariant 7: a record cannot be changed or removed', async () => {
  const before = await h.rows('SELECT * FROM catalog_audit_log ORDER BY id');
  expect(before.length).toBeGreaterThan(0);
  for (const statement of [
    `UPDATE catalog_audit_log SET action = 'x'`,
    'DELETE FROM catalog_audit_log',
    'TRUNCATE catalog_audit_log',
  ]) {
    await expect(h.rows(statement), statement).rejects.toThrow('append-only');
  }
  expect(await h.rows('SELECT * FROM catalog_audit_log ORDER BY id')).toEqual(before);
});
