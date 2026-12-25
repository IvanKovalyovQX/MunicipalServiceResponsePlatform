import { randomUUID } from 'node:crypto';
import { objectNo, submitted, contentOf, stateOf } from './fixtures/complaints.ts';
import { signedInResident } from './fixtures/people.ts';
import { expect, test } from './fixtures/test.ts';
import { expectSchema } from './openapi.ts';

test('AC-36 ROLE-02, PRV-01: a complaint of somebody else looks like an unknown one', async () => {
  const [{ visitor: author }, { visitor }] = await Promise.all([
    signedInResident(),
    signedInResident(),
  ]);
  const { id } = await submitted(author);
  const answers = await Promise.all(
    [id, randomUUID()].map(async (it) => {
      const response = await visitor.get(`/me/complaints/${it}`, 404);
      return { ...((await response.json()) as object), correlationId: null };
    }),
  );
  expect(answers[0]).toEqual(answers[1]);
  const own = await author.get(`/me/complaints/${id}`, 200);
  expect(expectSchema('OwnComplaint', await own.json()).id).toBe(id);
});

test('AC-36 ROLE-04: requests of other sites change nothing', async () => {
  const [{ visitor: author }, { visitor }] = await Promise.all([
    signedInResident(),
    signedInResident(),
  ]);
  const { id } = await submitted(author, { objectId: (await objectNo(4)).id });
  const path = `/complaints/${id}/subscription`;
  const body = await contentOf(visitor);
  const before = await stateOf(visitor);
  const joined = async () =>
    ((await (await visitor.get(path, 200)).json()) as { subscribed: boolean }).subscribed;
  for (const isJoined of [false, true]) {
    if (isJoined) await visitor.call('PUT', path, undefined, 204);
    for (const wrong of [
      ['x-msrp-csrf', ''],
      ['origin', 'https://evil.example'],
    ] as const) {
      const headers = { [wrong[0]]: wrong[1], 'idempotency-key': randomUUID() };
      for (const [method, target, data] of [
        ['POST', '/complaints', body],
        [isJoined ? 'DELETE' : 'PUT', path, undefined],
      ] as const) {
        const refused = await visitor.call(method, target, data, 403, headers);
        expect(await refused.json()).toMatchObject({ code: 'CSRF_REJECTED' });
      }
    }
    expect(await joined()).toBe(isJoined);
  }
  expect(await stateOf(visitor)).toEqual(before);
});
