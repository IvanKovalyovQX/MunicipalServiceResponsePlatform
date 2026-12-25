import { HttpFaultProxy } from '@msrp/test-kit';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { CITY_A, event, Harness, problem, REASON, TEXT, type Instance } from '../harness.ts';
import { Prepared } from '../prepared.ts';

let h: Harness;
let service: Instance;
let given: Prepared;
let catalog: HttpFaultProxy;
beforeAll(async () => {
  h = await Harness.create();
  catalog = await new HttpFaultProxy(h.catalog.url).up();
  service = await h.running({ catalogUrl: catalog.url });
  given = new Prepared(h, service);
});
afterAll(async () => {
  await h.end();
  await catalog.down();
});

async function prepared() {
  const { id, author } = await given.c();
  const body = { version: await h.version(id), reason: REASON };
  // The session is still accepted here: only the event tells about the deletion.
  const deleted = event('citizen.deleted.v1', { citizenId: author.accountId });
  return {
    ...{ id, author },
    reopen: () => service.reopen(author, id, body),
    erase: () => h.publish(deleted, 'complaint.accounts'),
    expectErased: async () => {
      await vi.waitUntil(() => h.isProcessed(deleted.eventId), { timeout: 60_000 });
      // It knows deleted residents by a hash of their ID.
      expect(await h.placesOf(author)).toEqual([]);
    },
  };
}

test('AC-27 PRV-07: a reopening that is first is saved, and names nobody afterwards', async () => {
  const { id, reopen, erase, expectErased } = await prepared();
  const row = await h.hold(id);
  const sent = reopen();
  await row.waiting(1);
  await erase();
  await row.waiting(2);
  await row.release();
  expect((await sent).status).toBe(200);
  await expectErased();
  const { complaint } = await h.trace(id);
  expect(complaint).toMatchObject({ status: 'OPEN', author_id: null, description: TEXT });
  expect((await reopen()).status).toBe(404);
});

test('AC-27 PRV-07: after the deletion nobody can reopen', async () => {
  const { id, reopen, erase, expectErased } = await prepared();
  const known = await h.count('erased_citizen');
  await erase();
  await expectErased();
  expect(await h.count('erased_citizen')).toBe(known + 1);
  const before = await h.trace(id);
  expect(before.complaint).toMatchObject({ status: 'CLOSED', author_id: null });
  expect([401, 404]).toContain((await reopen()).status);
  expect(await h.trace(id)).toEqual(before);
  await expectErased();
});

test('AC-27 PRV-07: a deletion between the first check and saving is noticed', async () => {
  const { id, reopen, erase, expectErased } = await prepared();
  const settings = catalog.holdAnswer(`/internal/cities/${CITY_A}/submission-rules`);
  const sent = reopen();
  await settings.arrived();
  await erase();
  await expectErased();
  const before = await h.trace(id);
  settings.release();
  const reply = await sent;
  expect([reply.status, problem(reply).code]).toEqual([401, 'UNAUTHENTICATED']);
  expect(await h.trace(id)).toEqual(before);
});

test('AC-27 PRV-07: both at the same moment, 20 times', async () => {
  const all = [];
  for (let index = 0; index < 20; index++) all.push(await prepared());
  const statuses = await Promise.all(
    all.map(async ({ reopen, erase }) => (await Promise.all([reopen(), erase()]))[0].status),
  );
  for (const [index, { id, reopen, expectErased }] of all.entries()) {
    const status = statuses[index] ?? 0;
    expect([200, 401, 404]).toContain(status);
    await expectErased();
    const { complaint } = await h.trace(id);
    expect(complaint.status).toBe(status === 200 ? 'OPEN' : 'CLOSED');
    expect([401, 404]).toContain((await reopen()).status);
  }
});
