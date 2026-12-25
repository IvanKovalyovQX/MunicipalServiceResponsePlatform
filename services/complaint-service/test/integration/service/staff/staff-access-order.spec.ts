import { COMPLAINT_STAFF_QUEUE } from '@msrp/contracts/events';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { Harness, KE, staff, UNIT, UNIT_E } from '../../harness.ts';

let h: Harness;
beforeAll(async () => {
  h = await Harness.create();
});
afterAll(() => h.end());

const processed = (...messages: { eventId: string }[]) =>
  vi.waitUntil(
    async () => (await Promise.all(messages.map((it) => h.isProcessed(it.eventId)))).every(Boolean),
    { timeout: 20_000 },
  );

test('AC-42 AC-43 STF-06: the order and the number of access events do not matter', async () => {
  const ex1 = staff();
  const first = await h.running();
  const id = await h.taken(first, ex1);
  await first.stop();
  const queue = COMPLAINT_STAFF_QUEUE.name;
  const block = h.access(ex1, { revision: 2, active: false });
  const unblock = h.access(ex1, { revision: 3 });
  await h.publish(unblock, queue);
  await h.publish(block, queue);
  await vi.waitUntil(async () => (await h.waiting(queue)) === 2, { timeout: 10_000 });

  const service = await h.running();
  await processed(block, unblock);
  const { complaint, log } = await h.trace(id);
  expect(complaint).toMatchObject({ status: 'OPEN', assignee_id: null });
  expect(log.at(-1)).toMatchObject({ action: 'release', payload: { cause: 'BLOCKED' } });

  // Since the unblocking the person works again.
  const again = { ...ex1, revision: 3 };
  await h.done(service, again, id, 'take');
  const before = await h.trace(id);
  // The same message, and the same news under a new ID.
  const repeated = { ...block, eventId: h.access(ex1).eventId };
  await h.publish(block, queue);
  await h.publish(repeated, queue);
  await processed(repeated);
  await vi.waitUntil(async () => (await h.waiting(queue)) === 0);
  expect(await h.trace(id)).toEqual(before);
  expect((await h.act(service, again, id, 'release')).status).toBe(200);

  // S7: an older role change that comes after a newer one takes nothing that was taken since.
  const both = { ...ex1, unitIds: [UNIT, UNIT_E], revision: 5 };
  await h.publish(h.access(both), queue);
  const electric = await h.taken(service, both, { categoryId: KE });
  const older = h.access(ex1, { revision: 4 });
  await h.publish(older, queue);
  await processed(older);
  expect((await h.trace(electric)).complaint.assignee_id).toBe(ex1.accountId);
  expect(await h.rows('SELECT revision FROM staff_access')).toEqual([{ revision: 5 }]);
  expect(await h.waiting(`${queue}.dlq`)).toBe(0);
});
