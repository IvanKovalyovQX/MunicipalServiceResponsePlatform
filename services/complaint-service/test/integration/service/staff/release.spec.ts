import { afterAll, beforeAll, expect, test } from 'vitest';
import {
  DISTRICT,
  Harness,
  K,
  portalAdmin,
  problem,
  resident,
  staff,
  UNIT,
  type Instance,
} from '../../harness.ts';

let h: Harness;
let service: Instance;
const ex1 = staff();
beforeAll(async () => {
  h = await Harness.create();
  service = await h.instance();
});
afterAll(() => h.end());

test('AC-18 LIF-03 D-02: the assignee releases, and a portal admin returns with a comment', async () => {
  const pa = portalAdmin();
  const [released, returned] = [await h.taken(service, ex1), await h.taken(service, ex1)];
  const before = await h.trace(returned);
  for (const comment of [undefined, '', '  \n ']) {
    const refused = await h.act(service, pa, returned, 'release', { comment });
    expect(refused.status).toBe(400);
    expect(problem(refused).errors).toEqual([{ field: 'comment', reason: 'REQUIRED' }]);
  }
  expect(await h.trace(returned)).toEqual(before);

  const answers = [
    await h.act(service, ex1, released, 'release'),
    await h.act(service, pa, returned, 'release', { comment: ' too slow ' }),
  ];
  const expected = [
    { id: released, by: ex1.accountId, action: 'release', comment: null },
    { id: returned, by: pa.accountId, action: 'return', comment: 'too slow' },
  ];
  for (const [index, { id, by, action, comment }] of expected.entries()) {
    expect(answers[index]).toMatchObject({ status: 200, body: { id, status: 'OPEN', version: 3 } });
    const { complaint, log, events } = await h.trace(id);
    expect(complaint).toMatchObject({ assignee_id: null, assignee_revision: null, unit_id: UNIT });
    expect(log).toHaveLength(3);
    expect(log.at(-1)).toMatchObject({ action, actor_id: by, payload: { comment, version: 3 } });
    expect(events.slice(2).map(({ type }) => type)).toEqual(['complaint.released.v1']);
    expect(JSON.stringify(events)).not.toContain('too slow');
  }
});

test('AC-19 LIF-03 LIF-07: what is resolved, rejected or waiting refuses, and stays', async () => {
  const pa = portalAdmin();
  const [closed, rejected] = [await h.complaint(service, resident()), await h.taken(service, ex1)];
  await h.close(closed);
  await h.done(service, ex1, rejected, 'reject', { reason: 'SPAM', comment: 'Spam' });
  const waiting = await h.complaint(service, resident());
  h.catalog.route(K, DISTRICT, null);
  const unrouted = await h.complaint(service, resident());
  h.catalog.route(K, DISTRICT, UNIT);
  const photo = await h.photo(ex1);
  const reject = { reason: 'SPAM', comment: 'x' };
  const cases = [
    ...[closed, rejected].flatMap(
      (id) =>
        [
          [ex1, id, 'take', {}],
          [ex1, id, 'reject', reject],
          [ex1, id, 'close', { evidenceMediaIds: [photo] }],
        ] as const,
    ),
    [ex1, waiting, 'release', {}],
    [ex1, waiting, 'close', { evidenceMediaIds: [photo] }],
    [pa, waiting, 'release', { comment: 'x' }],
    [pa, unrouted, 'release', { comment: 'x' }],
  ] as const;
  for (const [actor, id, action, body] of cases) {
    const before = await h.trace(id);
    const reply = await h.act(service, actor, id, action, body);
    expect([reply.status, problem(reply).code], action).toEqual([409, 'INVALID_TRANSITION']);
    expect(await h.trace(id)).toEqual(before);
  }
  expect((await h.mediaRow(photo)).complaint_id).toBeNull();
});

test('AC-04 ROLE-05: a colleague cannot touch what somebody works on', async () => {
  const id = await h.taken(service, ex1);
  const before = await h.trace(id);
  const ex2 = staff();
  const photo = await h.photo(ex2);
  const move = { categoryId: K, districtId: DISTRICT, comment: 'x' };
  for (const [action, body] of [
    ['release', {}],
    ['transfer', move],
    ['reject', { reason: 'SPAM', comment: 'x' }],
    ['close', { evidenceMediaIds: [photo] }],
  ] as const) {
    expect((await h.act(service, ex2, id, action, body)).status, action).toBe(403);
  }
  expect(await h.trace(id)).toEqual(before);
  expect((await h.mediaRow(photo)).complaint_id).toBeNull();
});
