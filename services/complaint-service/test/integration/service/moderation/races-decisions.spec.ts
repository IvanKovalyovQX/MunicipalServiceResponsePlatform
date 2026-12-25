import { afterAll, beforeAll, expect, test } from 'vitest';
import { Harness, portalAdmin, problem, type Instance } from '../../harness.ts';
import { Prepared, publicView } from '../../prepared.ts';

let h: Harness;
let service: Instance;
let given: Prepared;
beforeAll(async () => {
  h = await Harness.create();
  service = await h.instance();
  given = new Prepared(h, service);
});
afterAll(() => h.end());

const pa2 = portalAdmin();

test('AC-13 MT-1 W-01: a repeat is told the same, and somebody else that it has changed', async () => {
  const { id, f1, f2 } = await given.w();
  const body = { moderationVersion: 0, ...(await h.showAll(id)) };
  const send = () => service.moderate(given.pa, id, body);
  const row = await h.hold(id);
  const both = [send(), send()];
  await row.waiting(2);
  await row.release();
  const again = { ...body, files: [...body.files].reverse() };
  const answers = [...(await Promise.all(both)), await service.moderate(given.pa, id, again)];
  for (const answer of answers) {
    expect([answer.status, answer.body]).toEqual([200, { id, moderationVersion: 1 }]);
  }
  const saved = await h.trace(id);
  expect(saved.log.map(({ action }) => action)).toEqual(['submit', 'moderate']);

  const late = [
    await service.moderate(pa2, id, { ...body, text: 'HIDE' }),
    await service.moderate(pa2, id, body),
    await service.moderate(given.pa, id, { ...body, text: 'HIDE' }),
    await service.moderate(given.pa, id, { ...body, moderationVersion: 2 }),
  ];
  for (const reply of late) {
    expect([reply.status, problem(reply).code]).toEqual([409, 'VERSION_CONFLICT']);
  }
  const same = await service.moderate(pa2, id, { ...body, moderationVersion: 1 });
  expect([same.status, same.body]).toEqual([200, { id, moderationVersion: 1 }]);
  expect(await h.trace(id)).toEqual(saved);
  expect((await publicView(service, id)).files).toEqual([f1, f2]);
});

test('AC-13 MT-1: a repeat after a later decision is told its own version', async () => {
  const { id } = await given.w();
  const first = { moderationVersion: 0, ...(await h.showAll(id)) };
  await h.decided(service, given.pa, id, first);
  await h.decided(service, pa2, id, { text: 'HIDE' });
  const saved = await h.trace(id);
  const reply = await service.moderate(given.pa, id, first);
  expect([reply.status, reply.body]).toEqual([200, { id, moderationVersion: 1 }]);
  expect(await h.trace(id)).toEqual(saved);
});

test('AC-13 MT-2: of two different decisions at the same moment one is saved, 20 times', async () => {
  for (let index = 0; index < 20; index++) {
    const { id, f1, f2 } = await given.w();
    const files = [f1, f2].map((it) => ({ id: it, hidden: false }));
    const row = await h.hold(id);
    const both = [given.pa, pa2].map((admin, one) =>
      service.moderate(admin, id, { moderationVersion: 0, text: one ? 'HIDE' : 'SHOW', files }),
    );
    await row.waiting(2);
    await row.release();
    const statuses = (await Promise.all(both)).map(({ status }) => status);
    expect([...statuses].sort()).toEqual([200, 409]);
    const { complaint, log } = await h.trace(id);
    expect(complaint.moderation_version).toBe(1);
    expect(log.slice(1).map(({ actor_id }) => actor_id)).toEqual([
      (statuses[0] === 200 ? given.pa : pa2).accountId,
    ]);
    const { page } = await publicView(service, id);
    expect(page.description === undefined).toBe(statuses[1] === 200);
  }
});
