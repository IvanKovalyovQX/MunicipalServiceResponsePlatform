import { decidable, refusalOf } from './fixtures/moderation.ts';
import { authors, done, member, note, UNKNOWN, unitNamed } from './fixtures/staff-work.ts';
import { expect, test } from './fixtures/test.ts';
import { Visitor } from './fixtures/visitor.ts';
import { expectSchema } from './openapi.ts';

test('stage1-moderation AC-37 AC-38 API-23 HIS-07 PRV-01: only a subscriber learns of a rejection', async ({
  root,
}) => {
  test.setTimeout(240_000);
  const road = await unitNamed('Road');
  const [ex1, [r1, r2, r3, r4], guest] = await Promise.all([
    member(root, 'EXECUTOR', { units: [road] }),
    authors(4),
    Visitor.open(),
  ]);
  if (!r1 || !r2 || !r3 || !r4) throw new Error('No residents');
  const { id } = await decidable(r1, road, {}, 1);
  const active = await decidable(r1, road, {}, 1);
  for (const visitor of [r2, r4]) {
    await visitor.call('PUT', `/complaints/${id}/subscription`, undefined, 204);
  }
  await r2.call('PUT', `/complaints/${active.id}/subscription`, undefined, 204);
  const comment = note('Known already');
  await done(ex1, id, 'reject', { reason: 'DUPLICATE', comment });

  const path = (it: string) => `/me/followed-complaints/${it}`;
  const text = await (await r2.get(path(id), 200)).text();
  const view = expectSchema('FollowedComplaint', JSON.parse(text));
  expect(view).toMatchObject({ id, status: 'REJECTED', timeZone: 'Europe/Kyiv' });
  expect(Object.keys(view.reason)).toEqual(['name']);
  expect(text).not.toContain(comment);

  for (const visitor of [guest, ex1.visitor]) {
    expect(await (await visitor.get(path(id), 401)).json()).toMatchObject({
      code: 'UNAUTHENTICATED',
    });
  }
  const unknown = await refusalOf(await r2.get(path(UNKNOWN), 404));
  expect(await refusalOf(await r1.get(path(id), 404))).toEqual(unknown);
  expect(await refusalOf(await r3.get(path(id), 404))).toEqual(unknown);
  expect(await refusalOf(await r2.get(path(active.id), 404))).toEqual(unknown);
  const pages = [id, UNKNOWN].map(async (it) =>
    refusalOf(await guest.get(`/complaints/${it}`, 404)),
  );
  const [real, invented] = await Promise.all(pages);
  expect(real).toEqual(invented);

  await r2.call('DELETE', `/complaints/${id}/subscription`, undefined, 204);
  expect(await refusalOf(await r2.get(path(id), 404))).toEqual(unknown);
  await r4.get(path(id), 200);
  await r4.call('DELETE', '/me', undefined, 204);
  await r4.get(path(id), 401);
});
