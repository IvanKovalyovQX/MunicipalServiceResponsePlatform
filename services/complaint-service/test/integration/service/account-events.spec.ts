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

test('AC-49 PRV-07, DF-23: a file event that keeps failing does not hold up a deletion', async () => {
  const [r1, r2] = [resident(), resident()];
  const photo = await h.photo(r1, { status: 'PROCESSING' });
  const id = await service.submitted(r1, content([photo]));
  await h.complaint(service, r2);
  expect((await service.subscribe(r2, id)).status).toBe(204);
  expect((await h.placesOf(r2)).sort()).toEqual([
    'complaint',
    'complaint_subscriber',
    'submission',
  ]);

  await h.rows(`CREATE FUNCTION fail() RETURNS trigger LANGUAGE plpgsql AS
    $$ BEGIN RAISE EXCEPTION 'test'; END $$`);
  await h.rows(`CREATE TRIGGER fails BEFORE UPDATE ON complaint_media
    FOR EACH ROW EXECUTE FUNCTION fail()`);
  const failed = event('media.failed.v1', { mediaId: photo, reason: 'DAMAGED' });
  await h.publish(failed);
  const deleted = event('citizen.deleted.v1', { citizenId: r2.accountId });
  await h.publish(deleted);
  await vi.waitUntil(() => h.isProcessed(deleted.eventId), { timeout: 20_000 });
  expect(await h.placesOf(r2)).toEqual([]);
  expect(await h.isProcessed(failed.eventId)).toBe(false);
  expect(await h.waiting('complaint.media.dlq')).toBe(0);

  await h.rows('DROP TRIGGER fails ON complaint_media');
  await vi.waitUntil(() => h.isProcessed(failed.eventId), { timeout: 40_000 });
  expect(await h.filesOf(id)).toMatchObject([{ status: 'FAILED', reason: 'DAMAGED' }]);
});

test('AC-51 PRV-07: a deleted account whose session still works stores nothing', async () => {
  const [author, r1] = [resident(), resident()];
  const id = await h.complaint(service, author);
  const deleted = event('citizen.deleted.v1', { citizenId: r1.accountId });
  await h.publish(deleted, 'complaint.accounts');
  await vi.waitUntil(() => h.isProcessed(deleted.eventId), { timeout: 10_000 });
  const photo = await h.photo(r1);
  const before = await h.state(photo);
  expect((await service.submit(r1, content([photo]))).status).toBe(401);
  expect((await service.subscribe(r1, id)).status).toBe(401);
  expect(await h.state(photo)).toEqual(before);
  expect(await h.placesOf(r1)).toEqual([]);
});

test('AC-50 PRV-07, LIF-10: only the link to the person goes', async () => {
  const [r1, r2] = [resident(), resident()];
  const [own, other] = [await h.complaint(service, r1), await h.complaint(service, r2)];
  await service.subscribe(r1, other);
  await service.subscribe(r2, own);
  const kept = () =>
    h.rows(
      `SELECT to_jsonb(c) - 'author_id' AS complaint,
         (SELECT jsonb_agg(l ORDER BY id) FROM complaint_log l WHERE l.complaint_id = c.id) AS log,
         (SELECT jsonb_agg(f) FROM complaint_media f WHERE f.complaint_id = c.id) AS files
       FROM complaint c WHERE id = $1`,
      [own],
    );
  const [before, page] = [await kept(), (await service.page(own)).body];
  const deleted = event('citizen.deleted.v1', { citizenId: r1.accountId });
  await h.publish(deleted);
  await vi.waitUntil(() => h.isProcessed(deleted.eventId), { timeout: 10_000 });
  expect(await h.placesOf(r1)).toEqual([]);
  expect(await kept()).toEqual(before);
  expect((await service.page(own)).body).toEqual(page);
  expect((await service.subscription(r2, own)).body).toEqual({ own: false, subscribed: true });
  expect((await service.own(r2)).body.items.map(({ id }) => id)).toEqual([other]);
});

test('spec 4.7: the hash of a deleted account is forgotten after ten minutes', async () => {
  await service.service.recover();
  expect(await h.count('erased_citizen')).toBeGreaterThan(0);
  await h.rows(`UPDATE erased_citizen SET erased_at = erased_at - interval '10 minutes'`);
  await service.service.recover();
  expect(await h.count('erased_citizen')).toBe(0);
});
