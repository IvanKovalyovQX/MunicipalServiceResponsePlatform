import { afterAll, beforeAll, expect, test } from 'vitest';
import { Harness, problem, REASON, resident, staff, type Instance } from '../../harness.ts';
import { Prepared } from '../../prepared.ts';

let h: Harness;
let service: Instance;
let given: Prepared;
beforeAll(async () => {
  h = await Harness.create();
  service = await h.instance();
  given = new Prepared(h, service);
});
afterAll(() => h.end());

test('AC-19 LIF-09 DF-11: the reason is needed and is a text of up to 1000 characters', async () => {
  const { id, author } = await given.c();
  const version = await h.version(id);
  const before = await h.trace(id);
  const bodies: [object, string][] = [
    [{ version }, 'reason'],
    [{ version, reason: '' }, 'reason'],
    [{ version, reason: ' \n ' }, 'reason'],
    [{ version, reason: 'x'.repeat(1001) }, 'reason'],
    [{ version, reason: 'a\u0000b' }, 'reason'],
    [{ version, reason: 'a\ud800b' }, 'reason'],
    [{ version, reason: 5 }, 'reason'],
    [{ reason: REASON }, 'version'],
    [{ version: 0, reason: REASON }, 'version'],
    [{ version: '3', reason: REASON }, 'version'],
    [{ version, reason: REASON, mediaIds: [] }, 'mediaIds'],
  ];
  for (const [body, field] of bodies) {
    const reply = await service.reopen(author, id, body);
    const name = JSON.stringify(body).slice(0, 60);
    expect([reply.status, problem(reply).code], name).toEqual([400, 'VALIDATION_FAILED']);
    expect(
      problem(reply).errors?.map((it) => it.field),
      name,
    ).toEqual([field]);
  }
  expect(await h.trace(id)).toEqual(before);
  // 1000 characters, and more than 1000 units of UTF-16.
  const reason = '🕳️'.repeat(100) + 'я'.repeat(800);
  expect([...reason]).toHaveLength(1000);
  expect((await service.reopen(author, id, { version, reason })).status).toBe(200);
  expect((await service.ownPage(author, id)).body.earlierEvidence[0]?.reopenReason).toBe(reason);
});

test('AC-20 LIF-09: only a closed complaint, in the version that the author saw', async () => {
  const [open, taken, rejected] = [await given.w(), await given.w(), await given.w()];
  await h.done(service, given.ex1, taken.id, 'take');
  await h.done(service, given.ex1, rejected.id, 'reject', { reason: 'SPAM', comment: 'x' });
  for (const { id, author } of [open, taken, rejected]) {
    const before = await h.trace(id);
    const reply = await h.reopen(service, author, id);
    expect([reply.status, problem(reply).code]).toEqual([409, 'INVALID_TRANSITION']);
    expect(await h.trace(id)).toEqual(before);
  }
  const { id, author } = await given.c();
  const before = await h.trace(id);
  for (const version of [1, 2, 4]) {
    const reply = await h.reopen(service, author, id, { version });
    expect([reply.status, problem(reply).code]).toEqual([409, 'VERSION_CONFLICT']);
  }
  expect(await h.trace(id)).toEqual(before);
});

test('AC-18 DF-13: a complaint of somebody else looks unknown, whatever its state', async () => {
  const { id } = await given.c();
  const before = await h.trace(id);
  const answers = [
    await h.reopen(service, resident(), id),
    await service.reopen(resident(), given.ex1.accountId, { version: 1, reason: REASON }),
  ].map(({ status, body }) => ({ status, body: { ...body, correlationId: null } }));
  expect(answers[0]?.status).toBe(404);
  expect(answers[0]).toEqual(answers[1]);
  expect((await h.reopen(service, staff(), id)).status).toBe(401);
  expect(await h.trace(id)).toEqual(before);
});
