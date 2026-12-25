import { COMPLAINT_ACCOUNTS_QUEUE } from '@msrp/contracts/events';
import { declareQueues } from '@msrp/service-kit/events';
import { photo } from 'media-service/test-files';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { content, event, Harness, resident } from '../harness.ts';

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
