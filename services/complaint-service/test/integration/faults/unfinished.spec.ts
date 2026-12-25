import { randomUUID } from 'node:crypto';
import { HttpFaultProxy } from '@msrp/test-kit';
import { afterAll, beforeAll, beforeEach, expect, test, vi } from 'vitest';
import { content, Harness, K, problem, resident, type Instance } from '../harness.ts';

const RELEASE = '/internal/media/releases';
let h: Harness;
let service: Instance;
let media: HttpFaultProxy;
beforeAll(async () => {
  h = await Harness.create();
  media = await new HttpFaultProxy(h.mediaService.url).up();
  service = await h.instance({ mediaUrl: media.url });
});
afterAll(async () => {
  await h.end();
  await media.down();
});
beforeEach(() => media.calls.splice(0));

/** Attached, but the answer was lost and nothing is saved. */
async function unfinished() {
  const r1 = resident();
  const photo = await h.photo(r1);
  const [key, body] = [randomUUID(), content([photo])];
  media.dropAnswer('/internal/media/attachments');
  expect((await service.submit(r1, body, key)).status).toBe(502);
  const { complaint_id: complaintId } = await h.mediaRow(photo);
  expect(complaintId).not.toBeNull();
  return { r1, photo, key, body, complaintId: complaintId ?? '' };
}
/** Both releases, without waiting for the time between them. */
async function recoverTwice() {
  for (let run = 0; run < 2; run++) {
    await h.age(11);
    await service.service.recover();
  }
}

test('AC-23 CMP-09, DF-04: new content gives the old attempt up', async () => {
  const { r1, photo, key, complaintId } = await unfinished();
  const other = await h.photo(r1);
  const body = content([other], { description: 'Quite another description' });
  const { status, body: complaint } = await service.submit(r1, body, key);
  expect(status).toBe(201);
  expect(complaint.id).not.toBe(complaintId);
  expect(await h.mediaRow(other)).toMatchObject({ complaint_id: complaint.id });
  expect(await h.mediaRow(photo)).toMatchObject({ complaint_id: null });
  // Once more by recovery, because the first request may have been on its way.
  expect(await h.unfinished()).toMatchObject([{ state: 'RELEASED' }]);
  await h.age(11);
  await service.service.recover();
  expect(await h.unfinished()).toEqual([]);
  expect(await h.mediaRow(other)).toMatchObject({ complaint_id: complaint.id });
  expect(await h.count('complaint')).toBe(1);
});

test('AC-24 CMP-09: while media-service is down the attempt is kept', async () => {
  const { photo, complaintId } = await unfinished();
  await media.down();
  await h.age(11);
  for (let run = 0; run < 3; run++) await service.service.recover();
  expect(await h.unfinished()).toEqual([{ complaint_id: complaintId, state: 'RUNNING' }]);
  await media.up();
  // Without a new wait: a failed release was no activity.
  await service.service.recover();
  expect(await h.unfinished()).toEqual([{ complaint_id: complaintId, state: 'RELEASED' }]);
  expect((await h.mediaRow(photo)).complaint_id).toBeNull();
  await h.age(11);
  await service.service.recover();
  expect(await h.unfinished()).toEqual([]);
});

test('CMP-09: a repeat that is refused frees the files and the key', async () => {
  const { r1, photo, key, body } = await unfinished();
  h.catalog.change(K, { enabled: false });
  const refused = await service.submit(r1, body, key);
  h.catalog.change(K, { enabled: true });
  expect([refused.status, problem(refused).code]).toEqual([422, 'CATEGORY_DISABLED']);
  expect((await h.mediaRow(photo)).complaint_id).toBeNull();
  const { status, body: complaint } = await service.submit(r1, body, key);
  expect(status).toBe(201);
  await recoverTwice();
  expect(await h.mediaRow(photo)).toMatchObject({ complaint_id: complaint.id, expires_at: null });
});

test('CMP-09: recovery leaves a young attempt alone', async () => {
  const { photo, complaintId, r1, body, key } = await unfinished();
  await h.age(8);
  await service.service.recover();
  expect(media.callsTo(RELEASE)).toEqual([]);
  expect((await h.mediaRow(photo)).complaint_id).toBe(complaintId);
  expect((await service.submit(r1, body, key)).body.id).toBe(complaintId);
});

test('CMP-09: a request that lost its lease neither saves nor touches the files', async () => {
  const r1 = resident();
  const photo = await h.photo(r1);
  const [key, body] = [randomUUID(), content([photo])];
  const gate = media.holdAnswer('/internal/media/attachments');
  const slow = service.submit(r1, body, key);
  await gate.arrived();
  // As if it had been suspended for longer than its lease.
  await h.rows(`UPDATE submission SET lease_until = now() - interval '1 second'
                WHERE state = 'RUNNING'`);
  const fast = await service.submit(r1, body, key);
  expect(fast.status).toBe(201);
  gate.release();
  const reply = await slow;
  expect([reply.status, reply.retryAfter]).toEqual([409, 1]);
  expect(media.callsTo(RELEASE)).toEqual([]);
  expect(await h.mediaRow(photo)).toMatchObject({ complaint_id: fast.body.id, expires_at: null });
  expect(await h.rows('SELECT 1 FROM complaint WHERE author_id = $1', [r1.accountId])).toHaveLength(
    1,
  );
});

test('NFR-05: two instances recover at the same moment', async () => {
  const other = await h.instance({ mediaUrl: media.url });
  const attempts = [await unfinished(), await unfinished(), await unfinished()];
  await h.age(11);
  await Promise.all([service.service.recover(), other.service.recover()]);
  expect(await h.unfinished()).toHaveLength(3);
  expect(media.callsTo(RELEASE)).toHaveLength(3);
  await h.age(11);
  await Promise.all([service.service.recover(), other.service.recover()]);
  await vi.waitUntil(async () => (await h.unfinished()).length === 0);
  for (const { photo } of attempts) expect((await h.mediaRow(photo)).complaint_id).toBeNull();
});
