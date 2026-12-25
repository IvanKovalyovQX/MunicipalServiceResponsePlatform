import type { ComplaintHistoryPage, SimilarComplaintPage } from '@msrp/contracts';
import { complaintRows, eventsOf } from './fixtures/complaints.ts';
import {
  choices,
  decidable,
  decided,
  ownPage,
  publicPage,
  reasonNote,
  refusalOf,
  reopened,
  resolved,
} from './fixtures/moderation.ts';
import {
  authors,
  card,
  done,
  member,
  note,
  placeOf,
  UNKNOWN,
  unitNamed,
} from './fixtures/staff-work.ts';
import { expect, test } from './fixtures/test.ts';
import { Visitor } from './fixtures/visitor.ts';

test('stage1-moderation AC-33 AC-35 DF-11 D-11: who reads the reason, and who loses the page', async ({
  root,
}) => {
  test.setTimeout(240_000);
  const road = await unitNamed('Road');
  const [ex1, co, pa, [r1, r2, r3], guest, place] = await Promise.all([
    member(root, 'EXECUTOR', { units: [road] }),
    member(root, 'CONTROLLER'),
    member(root, 'PORTAL_ADMIN'),
    authors(3),
    Visitor.open(),
    placeOf(road, 5),
  ]);
  if (!r1 || !r2 || !r3) throw new Error('No residents');
  const { id, photos } = await decidable(r1, road, place, 1);
  await r2.call('PUT', `/complaints/${id}/subscription`, undefined, 204);
  const proof = await resolved(ex1, id, note('Done'));
  await decided(pa, id, { text: 'SHOW', files: choices(photos) });
  const reason = reasonNote('Яма знову тут, MARKER-9001');
  await reopened(r1, id, { reason });

  const own = await ownPage(r1, id);
  expect(own.earlierEvidence).toMatchObject([{ reopenReason: reason }]);
  expect(Date.parse(own.earlierEvidence[0]?.reopenedAt ?? '')).toBeGreaterThan(
    Date.parse(own.earlierEvidence[0]?.closedAt ?? ''),
  );
  for (const visitor of [ex1.visitor, co.visitor, pa.visitor, root]) {
    const entry = (await card({ visitor }, id)).log.find(({ action }) => action === 'reopen');
    expect(entry).toMatchObject({ actor: 'RESIDENT', reopenReason: reason });
  }
  const similar = `/me/similar-complaints?objectId=${place.objectId}&categoryId=${place.categoryId}`;
  const history = `/objects/${place.objectId}/complaints`;
  const open = [history, `/complaints/${id}`];
  const signedIn = [
    ...[similar, `/complaints/${id}/subscription`, '/me/complaints'],
    ...[`/me/complaints/${id}`, `/me/followed-complaints/${id}`],
  ];
  const seen = async (visitor: Visitor, paths: string[]) =>
    (await Promise.all(paths.map(async (path) => (await visitor.get(path)).text()))).join('\n');
  for (const text of [
    await seen(guest, open),
    await seen(r2, [...open, ...signedIn]),
    await seen(r3, [...open, ...signedIn]),
  ]) {
    expect(text).toContain(id);
    expect(text).not.toContain('MARKER-9001');
  }
  await expect.poll(async () => (await eventsOf(id)).length, { timeout: 15_000 }).toBe(4);
  const events = JSON.stringify(await eventsOf(id));
  const [kept] = await complaintRows<{ text: string }>(
    `SELECT string_agg(o::text, ' ') AS text FROM outbox o WHERE o::text LIKE '%' || $1 || '%'`,
    [id],
  );
  for (const text of [events, kept?.text ?? '']) {
    expect(text).toContain('complaint.reopened.v1');
    expect(text).not.toContain('MARKER-9001');
  }

  expect(JSON.stringify((await publicPage(guest, id)).earlierEvidence)).toContain(proof);
  await done(ex1, id, 'reject', { reason: 'DUPLICATE', comment: note('Rejected') });
  for (const visitor of [guest, r2, r3]) {
    const answers = [id, UNKNOWN].map(async (it) =>
      refusalOf(await visitor.get(`/complaints/${it}`, 404)),
    );
    const [real, unknown] = await Promise.all(answers);
    expect(real).toEqual(unknown);
  }
  for (const visitor of [r2, r3]) {
    await visitor.get(`/complaints/${id}/subscription`, 404);
    const { items } = await visitor.json<SimilarComplaintPage>(visitor.get(similar, 200));
    expect(items.map((it) => it.id)).not.toContain(id);
  }
  const { items } = await guest.json<ComplaintHistoryPage>(guest.get(history, 200));
  expect(items.map((it) => it.id)).not.toContain(id);
  expect(JSON.stringify((await ownPage(r1, id)).earlierEvidence)).toContain(proof);
});
