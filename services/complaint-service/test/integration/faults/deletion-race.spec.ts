import { HttpFaultProxy } from '@msrp/test-kit';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { content, event, Harness, resident, type Actor, type Instance } from '../harness.ts';

let h: Harness;
let service: Instance;
let media: HttpFaultProxy;
beforeAll(async () => {
  h = await Harness.create();
  media = await new HttpFaultProxy(h.mediaService.url).up();
  service = await h.running({ mediaUrl: media.url });
});
afterAll(async () => {
  await h.end();
  await media.down();
});

/** Announced to complaint-service only: the session of the resident is still accepted. */
async function announceDeletion({ accountId }: Actor) {
  const deleted = event('citizen.deleted.v1', { citizenId: accountId });
  await h.publish(deleted, 'complaint.accounts');
  return () =>
    vi.waitUntil(() => h.isProcessed(deleted.eventId), { timeout: 10_000, interval: 10 });
}

test('AC-52 PRV-07: deleted while the files are being attached', async () => {
  const r1 = resident();
  const photo = await h.photo(r1);
  const gate = media.holdAnswer('/internal/media/attachments');
  const sent = service.submit(r1, content([photo]));
  await gate.arrived();
  await (
    await announceDeletion(r1)
  )();
  gate.release();
  expect((await sent).status).toBe(401);
  expect(await h.placesOf(r1)).toEqual([]);
  expect((await h.mediaRow(photo)).complaint_id).toBeNull();
  expect(await h.unfinished()).toEqual([]);
});

test('AC-52 PRV-07: deleted after the complaint was saved', async () => {
  const r1 = resident();
  const photo = await h.photo(r1);
  const id = await service.submitted(r1, content([photo]));
  expect(await h.placesOf(r1)).toEqual(['complaint', 'submission']);
  await (
    await announceDeletion(r1)
  )();
  expect(await h.placesOf(r1)).toEqual([]);
  expect((await h.mediaRow(photo)).complaint_id).toBe(id);
  expect((await service.page(id)).status).toBe(200);
});

test('AC-52 PRV-07: deleted while a subscription is being written', async () => {
  const [author, r1] = [resident(), resident()];
  const id = await h.complaint(service, author);
  const blocker = await h.pool.connect();
  await blocker.query('BEGIN');
  await blocker.query('LOCK TABLE complaint_subscriber IN SHARE MODE');
  const joining = service.subscribe(r1, id);
  await vi.waitUntil(async () => {
    const waiting = `SELECT 1 FROM pg_locks WHERE NOT granted
      AND relation = 'complaint_subscriber'::regclass`;
    return (await h.rows(waiting)).length > 0;
  });
  const done = await announceDeletion(r1);
  // The deletion has to wait for the subscription, which it would otherwise miss.
  await vi.waitUntil(async () => {
    const waiting = `SELECT 1 FROM pg_locks WHERE NOT granted AND locktype = 'advisory'`;
    return (await h.rows(waiting)).length > 0;
  });
  await blocker.query('ROLLBACK');
  blocker.release();
  expect((await joining).status).toBe(204);
  await done();
  expect(await h.placesOf(r1)).toEqual([]);
});

test('AC-52 PRV-07: a subscription after the deletion', async () => {
  const [author, r1] = [resident(), resident()];
  const id = await h.complaint(service, author);
  await (
    await announceDeletion(r1)
  )();
  expect((await service.subscribe(r1, id)).status).toBe(401);
  expect(await h.placesOf(r1)).toEqual([]);
});
