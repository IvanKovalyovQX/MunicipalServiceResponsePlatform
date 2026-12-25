import {
  decidable,
  ownPage,
  refusalOf,
  reopen,
  reopened,
  resolved,
} from './fixtures/moderation.ts';
import { authors, card, member, stored, UNKNOWN, unitNamed } from './fixtures/staff-work.ts';
import { expect, test } from './fixtures/test.ts';
import { Visitor } from './fixtures/visitor.ts';

test('stage1-moderation AC-18 API-10 LIF-09 DF-13: only the author reopens', async ({ root }) => {
  test.setTimeout(180_000);
  const road = await unitNamed('Road');
  const [ex1, pa, [r1, r2, r3], guest] = await Promise.all([
    member(root, 'EXECUTOR', { units: [road] }),
    member(root, 'PORTAL_ADMIN'),
    authors(3),
    Visitor.open(),
  ]);
  if (!r1 || !r2 || !r3) throw new Error('No residents');
  const { id } = await decidable(r1, road, {}, 1);
  await r2.call('PUT', `/complaints/${id}/subscription`, undefined, 204);
  await resolved(ex1, id);
  const before = await stored(id);

  for (const visitor of [guest, ex1.visitor, pa.visitor]) {
    const answer = await reopen(visitor, id, {}, 401);
    expect(await answer.json()).toMatchObject({ code: 'UNAUTHENTICATED' });
  }
  const unknown = await refusalOf(await reopen(r1, UNKNOWN, {}, 404));
  expect(unknown.body).toMatchObject({ code: 'NOT_FOUND' });
  for (const visitor of [r2, r3]) {
    expect(await refusalOf(await reopen(visitor, id, {}, 404))).toEqual(unknown);
  }
  for (const [header, value] of [
    ['x-msrp-csrf', ''],
    ['origin', 'https://evil.example'],
  ] as const) {
    const path = `/complaints/${id}/reopen`;
    const answer = await r1.call('POST', path, { version: 3, reason: 'x' }, 403, {
      [header]: value,
    });
    expect(await answer.json()).toMatchObject({ code: 'CSRF_REJECTED' });
  }
  expect(await stored(id)).toEqual(before);

  expect((await ownPage(r1, id)).canReopen).toBe(true);
  expect(await reopened(r1, id)).toEqual({ id, status: 'OPEN', version: 4 });
  // Back in the queue of the unit that closed it, for anybody to take.
  const { unit, assigned, reopened: isReopened } = await card(ex1, id);
  expect([unit?.id, assigned, isReopened]).toEqual([road.id, 'NONE', true]);
});
