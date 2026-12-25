import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { content, event, Harness, problem, resident, type Instance } from '../../harness.ts';
import { expectUndecided, Prepared } from '../../prepared.ts';

let h: Harness;
let service: Instance;
let given: Prepared;
beforeAll(async () => {
  // Nothing listens there, so files stay in processing until a test says otherwise.
  h = await Harness.create({ settings: { scanner: { host: '127.0.0.1', port: 1 } } });
  service = await h.running();
  given = new Prepared(h, service);
});
afterAll(() => h.end());

async function withThird() {
  const r1 = resident();
  const [f1, f2] = [await h.photo(r1), await h.photo(r1)];
  const f3 = await h.photo(r1, { status: 'PROCESSING' });
  const objectId = h.geo.addObject();
  const id = await service.submitted(r1, content([f1, f2, f3], { objectId }));
  const files = [f1, f2].map((it) => ({ id: it, hidden: false }));
  const message = event('media.ready.v1', { mediaId: f3 });
  return {
    ...{ id, f1, f2, f3 },
    decide: () => service.moderate(given.pa, id, { moderationVersion: 0, text: 'SHOW', files }),
    becomeReady: () => h.publish(message),
    expectReady: async () => {
      await vi.waitUntil(() => h.isProcessed(message.eventId), { timeout: 20_000, interval: 20 });
      const row = (await h.filesOf(id)).find((it) => it.media_id === f3);
      expect(row?.status).toBe('READY');
    },
  };
}

test('AC-09 DF-3: a file that is ready first has to be named', async () => {
  const { id, f1, f2, f3, decide, becomeReady, expectReady } = await withThird();
  await becomeReady();
  await expectReady();
  const before = await h.trace(id);
  expect((await decide()).status).toBe(400);
  expect(await h.trace(id)).toEqual(before);
  await expectUndecided(service, id, f1, f2, f3);
});

test('AC-09 DF-3: a file that becomes ready during a decision waits for its end', async () => {
  const { id, f1, f2, f3, decide, becomeReady, expectReady } = await withThird();
  const row = await h.hold(id);
  const decision = decide();
  await row.waiting(1);
  await becomeReady();
  await row.waiting(2);
  await row.release();
  const reply = await decision;
  expect([reply.status, problem(reply).errors]).toEqual([
    409,
    [{ field: 'files', reason: 'FILE_PROCESSING' }],
  ]);
  await expectReady();
  await expectUndecided(service, id, f1, f2, f3);
});

test('AC-09 PRV-02: 20 times at the same moment, no decision passes over the file', async () => {
  const all = [];
  for (let index = 0; index < 20; index++) all.push(await withThird());
  const replies = await Promise.all(
    all.map(async ({ decide, becomeReady }) => (await Promise.all([decide(), becomeReady()]))[0]),
  );
  for (const { status } of replies) expect([400, 409]).toContain(status);
  for (const { id, f1, f2, f3, expectReady } of all) {
    await expectReady();
    await expectUndecided(service, id, f1, f2, f3);
  }
});
