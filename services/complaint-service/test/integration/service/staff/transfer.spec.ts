import { afterAll, beforeAll, expect, test } from 'vitest';
import {
  controller,
  DISTRICT,
  Harness,
  K,
  KE,
  O1,
  OTHER_DISTRICT,
  portalAdmin,
  problem,
  resident,
  staff,
  UNIT,
  UNIT_2,
  UNIT_E,
  type Instance,
} from '../../harness.ts';

let h: Harness;
let service: Instance;
const [ex1, pa] = [staff(), portalAdmin()];
beforeAll(async () => {
  h = await Harness.create();
  service = await h.instance();
});
afterAll(() => h.end());

test('AC-20 LIF-08: a transfer moves the work, and keeps deadline, priority and object', async () => {
  const id = await h.taken(service, ex1);
  await h.rows('UPDATE complaint SET is_priority = true WHERE id = $1', [id]);
  const before = await h.trace(id);
  const body = { categoryId: KE, districtId: DISTRICT, comment: 'електрика' };
  const reply = await h.act(service, ex1, id, 'transfer', body);
  expect(reply).toMatchObject({ status: 200, body: { id, status: 'OPEN', version: 3 } });

  const after = await h.trace(id);
  const electrical = { uk: 'Електрика', en: 'Electrical' };
  expect(after.complaint).toEqual({
    ...before.complaint,
    ...{ status: 'OPEN', version: 3, assignee_id: null, assignee_revision: null },
    ...{ category_id: KE, category_name: electrical, unit_id: UNIT_E },
  });
  const place = { complaintId: id, cityId: before.complaint.city_id, districtId: DISTRICT };
  expect(after.events.slice(2)).toEqual([
    {
      type: 'complaint.transferred.v1',
      payload: { ...place, categoryId: KE, unitId: UNIT_E, version: 3 },
    },
  ]);
  expect((await service.card(ex1, id)).status).toBe(404);
  const card = (await service.card(staff({ unitIds: [UNIT_E] }), id)).body;
  expect(card.category).toEqual({ id: KE, name: electrical });
  expect(card.log.at(-1)).toMatchObject({
    ...{ action: 'transfer', comment: 'електрика', category: { to: electrical } },
    unit: { from: { id: UNIT, name: { en: 'Roads, west' } }, to: { id: UNIT_E } },
  });
  expect(card.log.at(-1)?.district).toBeUndefined();
  expect((await service.page(id)).body.category).toEqual({ id: KE, name: electrical });
});

test('AC-21 LIF-08: another district changes the unit, not the address', async () => {
  const id = await h.complaint(service, resident());
  const before = await h.trace(id);
  const body = { categoryId: K, districtId: OTHER_DISTRICT, comment: 'x' };
  await h.done(service, pa, id, 'transfer', body);
  const { complaint } = await h.trace(id);
  expect(complaint).toEqual({
    ...{ ...before.complaint, version: 2 },
    ...{ district_id: OTHER_DISTRICT, unit_id: UNIT_2 },
  });
  expect(complaint.object_id).toBe(O1);
  const inDistrict = async (districtId: string) => {
    const { items } = (await service.staffList(pa, `?districtId=${districtId}`)).body;
    return items.some((it) => it.id === id);
  };
  expect([await inDistrict(OTHER_DISTRICT), await inDistrict(DISTRICT)]).toEqual([true, false]);

  // Back again: the log knows the name of the district that it leaves.
  await h.done(service, pa, id, 'transfer', { ...body, districtId: DISTRICT });
  const { log } = (await service.card(controller(), id)).body;
  const [west, east] = [
    { uk: 'Західний район', en: 'West District' },
    { uk: 'Східний район', en: 'East District' },
  ];
  expect(log.slice(1).map(({ district }) => district)).toEqual([
    { from: west, to: east },
    { from: east, to: west },
  ]);
});

test('AC-23: a category that is disabled now can be kept', async () => {
  const id = await h.complaint(service, resident());
  h.catalog.change(K, { enabled: false });
  const body = { categoryId: K, districtId: OTHER_DISTRICT, comment: 'x' };
  await h.done(service, pa, id, 'transfer', body);
  h.catalog.change(K, { enabled: true });
  expect((await h.trace(id)).complaint).toMatchObject({ unit_id: UNIT_2, category_id: K });
});

test('AC-24 LIF-02 D-03: an unrouted complaint is sent on when it has a unit', async () => {
  h.catalog.route(K, DISTRICT, null);
  const id = await h.complaint(service, resident());
  const before = await h.trace(id);
  const body = { categoryId: K, districtId: DISTRICT, comment: 'now it has a unit' };
  const refused = await h.act(service, pa, id, 'transfer', body);
  expect([refused.status, problem(refused).code]).toEqual([409, 'CONFLICT']);
  expect(problem(refused).errors).toEqual([{ field: 'districtId', reason: 'NO_DEPARTMENT' }]);
  expect(await h.trace(id)).toEqual(before);

  h.catalog.route(K, DISTRICT, UNIT);
  expect((await h.act(service, pa, id, 'transfer', body)).status).toBe(200);
  const after = await h.trace(id);
  expect(after.complaint).toEqual({ ...before.complaint, unit_id: UNIT, version: 2 });
  expect(after.log.at(-1)?.action).toBe('transfer');
  expect(after.events.at(-1)?.type).toBe('complaint.transferred.v1');
});

test('AC-27 D-04: a portal admin decides about work in progress', async () => {
  const [moved, rejected] = [await h.taken(service, ex1), await h.taken(service, ex1)];
  const move = { categoryId: KE, districtId: DISTRICT, comment: 'x' };
  await h.done(service, pa, moved, 'transfer', move);
  await h.done(service, pa, rejected, 'reject', { reason: 'SPAM', comment: 'x' });
  expect((await h.trace(moved)).complaint).toMatchObject({ status: 'OPEN', assignee_id: null });
  expect((await h.trace(rejected)).complaint).toMatchObject({
    ...{ status: 'REJECTED', assignee_id: null },
  });
});
