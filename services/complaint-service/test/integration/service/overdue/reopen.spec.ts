import { afterAll, beforeAll, expect, test } from 'vitest';
import { Harness, resident, staff, type Instance } from '../../harness.ts';
import { expectMarkedAt, marks, ONCE, submittedAt } from '../../overdue-support.ts';

let h: Harness;
let service: Instance;
beforeAll(async () => {
  h = await Harness.create();
  service = await h.instance();
});
afterAll(() => h.end());

test('AC-10 SLA-04 PRT-02 D-02 D-10: a reopening removes the mark, and a new deadline sets it', async () => {
  const [ex1, r1] = [staff(), resident()];
  const p = await submittedAt(h, service, '2026-12-26T12:20:00Z', { author: r1 });
  const q = await submittedAt(h, service, '2027-01-14T10:00:00Z');
  h.clock.set('2027-01-15T10:00:00Z');
  await service.service.markOverdue();
  expect(await marks(h, p)).toEqual(ONCE);
  await h.closed(service, ex1, p);
  expect(await marks(h, p)).toEqual(ONCE);

  h.clock.set('2027-01-20T10:00:00Z');
  await h.reopened(service, r1, p);
  const reopened = await h.trace(p);
  const dueAt = '2027-02-03T10:00:00.000Z';
  expect(reopened.complaint).toMatchObject({ is_priority: false, due_at: new Date(dueAt) });
  const listed = (await service.staffList(ex1)).body.items;
  expect(listed.map(({ id, isPriority }) => [id, isPriority])).toEqual([
    [p, false],
    [q, false],
  ]);
  expect((await service.card(ex1, p)).body.dueAt).toBe(dueAt);

  h.clock.set('2027-02-03T09:59:59Z');
  await service.service.markOverdue();
  expect(await h.trace(p)).toEqual(reopened);
  h.clock.set('2027-02-03T10:00:01Z');
  await service.service.markOverdue();
  await expectMarkedAt(h, p, reopened, '2027-02-03T10:00:01Z');
  const told = (await h.trace(p)).events.filter(({ type }) => type === 'complaint.overdue.v1');
  expect(told.map(({ payload }) => payload.dueAt)).toEqual(['2027-01-09T12:20:00.000Z', dueAt]);
  h.clock.set(null);
});
