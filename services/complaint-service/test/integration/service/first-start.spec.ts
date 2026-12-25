import { COMPLAINT_ACCOUNTS_QUEUE, COMPLAINT_STAFF_QUEUE } from '@msrp/contracts/events';
import { declareQueues } from '@msrp/service-kit/events';
import { photo } from 'media-service/test-files';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { content, event, Harness, resident, staff } from '../harness.ts';

let h: Harness;
beforeAll(async () => {
  h = await Harness.create();
});
afterAll(() => h.end());

test('AC-47 PRV-07, STF-06: messages from before the first start are applied after it', async () => {
  // media-service runs already. The relay of identity-service declares its queue like this.
  await declareQueues(await h.channel(), [COMPLAINT_ACCOUNTS_QUEUE]);
  const instance = await h.instance();
  const [r1, r2] = [resident(), resident()];
  const file = await h.mediaService.upload(r1, 'PHOTO', await photo('jpg'));
  await vi.waitUntil(async () => (await h.waiting('complaint.media')) === 1, { timeout: 30_000 });
  await h.publish(event('citizen.deleted.v1', { citizenId: r2.accountId }));
  await vi.waitUntil(async () => (await h.waiting('complaint.accounts')) === 1);
  // Its complaint still waits for the result that is in the queue.
  const id = await instance.submitted(r1, content([file]));
  await h.rows(`UPDATE complaint_media SET status = 'PROCESSING' WHERE complaint_id = $1`, [id]);
  const lost = await h.complaint(instance, r2);
  expect(await h.placesOf(r2)).toEqual(['complaint', 'submission']);

  await h.running();
  await vi.waitUntil(async () => (await h.filesOf(id))[0]?.status === 'READY', { timeout: 20_000 });
  await vi.waitUntil(async () => (await h.placesOf(r2)).length === 0, { timeout: 20_000 });
  expect((await instance.page(lost)).status).toBe(200);
  expect(await h.waiting('complaint.media')).toBe(0);
});

test('AC-47 STF-06 T-6: a block from before the first start waits, and is applied after it', async () => {
  // The queue is made by the relay of identity-service, while this service is still an old one.
  const h2 = await Harness.create();
  try {
    await declareQueues(await h2.channel(), [COMPLAINT_STAFF_QUEUE]);
    const old = await h2.instance();
    const ex1 = staff();
    const id = await h2.taken(old, ex1);
    const block = h2.access(ex1, { revision: 2, active: false });
    await h2.publish(block);
    const { name } = COMPLAINT_STAFF_QUEUE;
    await vi.waitUntil(async () => (await h2.waiting(name)) === 1, { timeout: 10_000 });
    expect((await h2.trace(id)).complaint.status).toBe('IN_PROGRESS');
    await h2.running();
    await vi.waitUntil(() => h2.isProcessed(block.eventId), { timeout: 20_000 });
    expect((await h2.trace(id)).complaint.status).toBe('OPEN');
    expect([await h2.waiting(name), await h2.waiting(`${name}.dlq`)]).toEqual([0, 0]);
  } finally {
    await h2.end();
  }
});
