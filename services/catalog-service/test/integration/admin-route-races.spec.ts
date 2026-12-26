import { afterEach, beforeEach, expect, test } from 'vitest';
import {
  Admin,
  ago,
  GREEN,
  oneAfterAnother,
  routesOf,
  text,
  unitsIn,
  type AdminReply,
} from './admin-support.ts';
import { Harness, WEST, type Instance } from './harness.ts';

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

type Send = () => Promise<AdminReply>;
const together = (first: Send, second: Send) => oneAfterAnother(h, first, second);
const SAVED = [200, undefined];
const DELETED = [204, undefined];
const STALE = [409, 'VERSION_CONFLICT'];
const westUnit = async (department: string) =>
  (await unitsIn(h, await pl.department(department)))['West District'] ?? '';

test('stage1-admin-routes AC-10 D-10: of two changes with the same seen unit one succeeds', async () => {
  const { id } = await pl.see('Road surfacing');
  const [road, repair, water] = [
    await westUnit('Road service'),
    await westUnit('Repair service'),
    await westUnit('Plumbing service'),
  ];
  const change = (seenUnitId: string, unitId: string) => () =>
    pl.putRoute(id, WEST, { seenUnitId, unitId });
  expect(await together(change(road, repair), change(road, water))).toEqual([SAVED, STALE]);
  expect((await pl.seeRoute(id, WEST)).unit?.id).toBe(repair);
  // Also when both want the same.
  expect(await together(change(repair, water), change(repair, water))).toEqual([SAVED, STALE]);
  expect(await h.rows('SELECT 1 FROM catalog_audit_log')).toHaveLength(2);
});

test('stage1-admin-routes AC-10 D-03: a route change and a new main department', async () => {
  const roads = await pl.see('Road surfacing');
  const works = await pl.see('Repair works');
  const water = await westUnit('Plumbing service');
  const [road, repair] = [await westUnit('Road service'), await westUnit('Repair service')];
  const mainOf =
    ({ id, ...content }: typeof roads, departmentId: string) =>
    () =>
      pl.put(id, { ...content, departmentId });

  // Sent by hand to another department, and back to the main one while that changes.
  await pl.routed(roads.id, WEST, water);
  const back = () => pl.putRoute(roads.id, WEST, { seenUnitId: water, unitId: road });
  expect(await together(back, mainOf(roads, works.departmentId))).toEqual([SAVED, SAVED]);
  expect((await pl.seeRoute(roads.id, WEST)).unit?.id).toBe(repair);

  // The new main department moves this route first.
  const stale = () => pl.putRoute(works.id, WEST, { seenUnitId: repair, unitId: water });
  expect(await together(mainOf(works, roads.departmentId), stale)).toEqual([SAVED, STALE]);
  expect((await pl.seeRoute(works.id, WEST)).unit?.id).toBe(road);

  // It does not move one that leads elsewhere.
  await pl.routed(works.id, WEST, water);
  const changed = await pl.see('Repair works');
  const other = () => pl.putRoute(works.id, WEST, { seenUnitId: water, unitId: repair });
  const main = mainOf(changed, await pl.department('Electrical service'));
  expect(await together(main, other)).toEqual([SAVED, SAVED]);
  expect(await routesOf(h, works.id)).toEqual({
    'East District': 'Electrical service, East District',
    'West District': 'Repair service, West District',
  });
});

test('stage1-admin-routes AC-09 D-07: a route and the deletion of its department: exactly one succeeds', async () => {
  const { id } = await pl.see('Road surfacing');
  const road = await westUnit('Road service');
  const [first, second] = [
    await pl.addedDepartment(),
    await pl.addedDepartment(text('Служба парків', 'Parks service')),
  ];
  const lead = (unitId: string) => () => pl.putRoute(id, WEST, { seenUnitId: road, unitId });
  const [gone, kept] = [await westUnit(GREEN.en), await westUnit('Parks service')];
  expect(await together(() => pl.deleteDepartment(first.id, 1), lead(gone))).toEqual([
    DELETED,
    [400, 'VALIDATION_FAILED', 'unitId INVALID'],
  ]);
  expect(await together(lead(kept), () => pl.deleteDepartment(second.id, 1))).toEqual([
    SAVED,
    [409, 'CONFLICT', 'routes INVALID'],
  ]);
  const lost = `SELECT 1 FROM routing_rule r JOIN unit u ON u.id = r.unit_id
    JOIN department p ON p.id = u.department_id WHERE p.deleted_at IS NOT NULL`;
  expect(await h.rows(lost)).toEqual([]);
});

test('stage1-admin-routes AC-10 spec 4.2: a route change and the deletion of its category', async () => {
  const [one, two, three] = [
    await pl.disabled(text('Перша', 'First'), ago(10_500)),
    await pl.disabled(text('Друга', 'Second'), ago(10_500)),
    await pl.disabled(text('Третя', 'Third'), ago(10_500)),
  ];
  const [road, repair] = [await westUnit('Road service'), await westUnit('Repair service')];
  const remove =
    ({ id, version }: typeof one) =>
    () =>
      pl.delete(id, version);
  const change =
    ({ id }: typeof one, unitId: string | null) =>
    () =>
      pl.putRoute(id, WEST, { seenUnitId: road, unitId });
  const GONE = [404, 'NOT_FOUND'];
  expect(await together(remove(one), change(one, repair))).toEqual([DELETED, GONE]);
  expect(await together(remove(two), change(two, null))).toEqual([DELETED, GONE]);
  expect(await together(change(three, repair), remove(three))).toEqual([SAVED, DELETED]);
  for (const { id } of [one, two, three]) expect(await routesOf(h, id)).toEqual({});
});
