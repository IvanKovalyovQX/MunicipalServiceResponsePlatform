import { afterAll, beforeAll, expect, test } from 'vitest';
import { Harness, O1, REASON, resident, UNIT, type Instance } from '../../harness.ts';
import { Prepared, publicView } from '../../prepared.ts';

let h: Harness;
let service: Instance;
let given: Prepared;
beforeAll(async () => {
  h = await Harness.create();
  service = await h.instance();
  given = new Prepared(h, service);
});
afterAll(() => h.end());

test('AC-17 LIF-09 SLA-04 SLA-05 D-15: a reopened complaint is back in its queue', async () => {
  const r2 = resident();
  const made = await given.w();
  const { id, author, f1, f2 } = made;
  await service.subscribe(r2, id);
  await h.rows('UPDATE complaint SET is_priority = true WHERE id = $1', [id]);
  await h.closed(service, given.ex1, id, { comment: 'Полагоджено' });
  await h.decided(service, given.pa, id, await h.showAll(id));
  // Submitted later, so it comes after this one.
  const later = await given.w();
  const before = await h.trace(id);
  h.catalog.settings = { ...h.catalog.settings, resolutionHours: 48 };
  const now = new Date();
  h.clock.set(now);
  const reply = await h.reopen(service, author, id, { reason: ` ${REASON} ` });
  h.clock.set(null);
  expect([reply.status, reply.body]).toEqual([200, { id, status: 'OPEN', version: 4 }]);

  const after = await h.trace(id);
  const dueAt = new Date(now.getTime() + 48 * 3_600_000);
  expect(after.complaint).toEqual({
    ...before.complaint,
    ...{ status: 'OPEN', version: 4, sla_started_at: now, due_at: dueAt, is_priority: false },
    ...{ assignee_id: null, assignee_revision: null },
    ...{ closed_at: null, reopen_until: null, closing_comment: null },
  });
  expect(after.complaint).toMatchObject({ unit_id: UNIT, resolution_no: 1 });
  expect(after.files).toEqual(before.files);

  const closedAt = (before.complaint.closed_at as Date).toISOString();
  expect(after.log.slice(before.log.length)).toEqual([
    {
      ...{ action: 'reopen', actor_type: 'RESIDENT', actor_id: null },
      ...{ from_status: 'CLOSED', to_status: 'OPEN' },
      payload: { reason: REASON, closedAt, version: 4 },
    },
  ]);
  const { city_id: cityId, district_id: districtId, category_id: categoryId } = before.complaint;
  expect(after.events.slice(before.events.length)).toEqual([
    {
      type: 'complaint.reopened.v1',
      payload: {
        ...{ complaintId: id, cityId, districtId, categoryId, unitId: UNIT, version: 4 },
        ...{ resolutionNo: 1, closedAt, slaStartedAt: now.toISOString() },
        dueAt: dueAt.toISOString(),
      },
    },
  ]);

  const queue = (await service.staffList(given.ex1, '?status=OPEN')).body.items;
  expect(queue.map((it) => [it.id, it.reopened])).toEqual([
    [id, true],
    [later.id, undefined],
  ]);
  expect((await service.subscription(r2, id)).body).toEqual({ own: false, subscribed: true });
  const { page, files } = await publicView(service, id);
  expect([page.objectId, page.status, files]).toEqual([O1, 'OPEN', [f1, f2]]);
  expect((await service.waitingList(given.pa)).body.items.map((it) => it.id)).toEqual([later.id]);
});
