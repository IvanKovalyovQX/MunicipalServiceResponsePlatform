import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { content, event, Harness, resident, type Instance } from '../harness.ts';

let h: Harness;
let service: Instance;
beforeAll(async () => {
  // Nothing listens there, so files stay in processing.
  h = await Harness.create({ settings: { scanner: { host: '127.0.0.1', port: 1 } } });
  service = await h.running();
});
afterAll(() => h.end());

async function applied(message: ReturnType<typeof event>) {
  await h.publish(message);
  await vi.waitUntil(() => h.isProcessed(message.eventId), { timeout: 10_000, interval: 20 });
}
const processing = async () => {
  const r1 = resident();
  const photo = await h.photo(r1, { status: 'PROCESSING' });
  const id = await service.submitted(r1, content([photo]));
  expect(await h.filesOf(id)).toMatchObject([{ status: 'PROCESSING' }]);
  return { photo, id };
};

test('AC-46 spec 4.6: unknown, repeated, late and malformed messages', async () => {
  const { photo, id } = await processing();
  await applied(event('media.ready.v1', { mediaId: randomUUID() }));
  const failed = event('media.failed.v1', { mediaId: photo, reason: 'UNSAFE' });
  await applied(failed);
  const unsafe = [{ media_id: photo, status: 'FAILED', reason: 'UNSAFE' }];
  expect(await h.filesOf(id)).toEqual(unsafe);
  await applied(event('media.ready.v1', { mediaId: photo }));
  expect(await h.filesOf(id)).toEqual(unsafe);
  await h.publish(failed);

  await h.publish({ ...event('media.ready.v1', { mediaId: photo }), data: { mediaId: 'abc' } });
  await h.publish({ ...event('citizen.deleted.v1', { citizenId: photo }), data: {} });
  for (const queue of ['complaint.media.dlq', 'complaint.accounts.dlq']) {
    await vi.waitUntil(async () => (await h.waiting(queue)) === 1, { timeout: 10_000 });
  }

  const next = await processing();
  await applied(event('media.ready.v1', { mediaId: next.photo }));
  expect(await h.filesOf(next.id)).toMatchObject([{ status: 'READY', reason: null }]);
  expect(await h.filesOf(id)).toEqual(unsafe);
  const citizen = event('citizen.deleted.v1', { citizenId: randomUUID() });
  await applied(citizen);
  expect(await h.waiting('complaint.media.dlq')).toBe(1);
  expect(await h.waiting('complaint.accounts.dlq')).toBe(1);
});

test('spec 4.6: an event of the other queue is not applied', async () => {
  const { photo, id } = await processing();
  const wrong = event('media.ready.v1', { mediaId: photo });
  await h.publish(wrong, 'complaint.accounts');
  await vi.waitUntil(async () => (await h.waiting('complaint.accounts.dlq')) === 2, {
    timeout: 10_000,
  });
  expect(await h.isProcessed(wrong.eventId)).toBe(false);
  expect(await h.filesOf(id)).toMatchObject([{ status: 'PROCESSING' }]);
});
