import { afterAll, beforeAll, expect, test } from 'vitest';
import { Harness, resident, staff, type Instance } from '../../harness.ts';

let h: Harness;
let service: Instance;
beforeAll(async () => {
  h = await Harness.create();
  service = await h.instance();
});
afterAll(() => h.end());

test('AC-41 STF-06: a take that comes first is returned by the block', async () => {
  const ex1 = staff();
  const id = await h.complaint(service, resident());
  const row = await h.hold(id);
  const take = service.act(ex1, id, 'take', { version: 1 });
  await row.waiting(1);
  const block = service.service.receiveStaff(h.access(ex1, { revision: 2, active: false }));
  await row.waiting(2);
  await row.release();
  expect((await take).status).toBe(200);
  await block;
  const { complaint, log } = await h.trace(id);
  expect(complaint).toMatchObject({ status: 'OPEN', assignee_id: null });
  expect(log.map(({ action }) => action)).toEqual(['submit', 'take', 'release']);
});

test('AC-41 STF-06: a take that comes after the block is refused', async () => {
  const ex1 = staff();
  const [held, wanted] = [await h.taken(service, ex1), await h.complaint(service, resident())];
  const before = await h.trace(wanted);
  // The event waits for this complaint, and already holds the person.
  const row = await h.hold(held);
  const block = service.service.receiveStaff(h.access(ex1, { revision: 2, active: false }));
  await row.waiting(1);
  const take = service.act(ex1, wanted, 'take', { version: 1 });
  await row.waiting(2);
  await row.release();
  await block;
  expect((await take).status).toBe(403);
  expect(await h.trace(wanted)).toEqual(before);
  expect((await h.trace(held)).complaint.status).toBe('OPEN');
});
