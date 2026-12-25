import { complaintRows, eventsOf } from './fixtures/complaints.ts';
import {
  authors,
  done,
  evidence,
  member,
  note,
  placeOf,
  unitNamed,
  waiting,
} from './fixtures/staff-work.ts';
import { expect, test } from './fixtures/test.ts';
import { Visitor } from './fixtures/visitor.ts';

test('AC-NFR-02 PRV-01, invariants 3 and 8: staff work stays among staff', async ({ root }) => {
  test.setTimeout(180_000);
  const [road, electrical] = await Promise.all([unitNamed('Road'), unitNamed('Electrical')]);
  const [ex1, ex3, pa, residents, guest] = await Promise.all([
    member(root, 'EXECUTOR', { units: [road] }),
    member(root, 'EXECUTOR', { units: [electrical] }),
    member(root, 'PORTAL_ADMIN'),
    authors(2),
    Visitor.open(),
  ]);
  const [r1, r2] = residents;
  if (!r1 || !r2) throw new Error('No residents');
  const place = await placeOf(road, 2);
  const closed = await waiting(r1, road, place);
  const rejected = await waiting(r1, road, place);
  for (const id of [closed, rejected]) {
    await r2.call('PUT', `/complaints/${id}/subscription`, undefined, 204);
  }
  const forStaff = [note('Released'), note('Returned'), note('Transferred')];
  const forAuthor = [note('Resolved'), note('Rejected')];
  const [releasing, returning, transferring] = forStaff;
  await done(ex1, closed, 'take');
  await done(ex1, closed, 'release', { comment: releasing });
  await done(ex1, closed, 'take');
  await done(pa, closed, 'release', { comment: returning });
  await done(ex1, closed, 'transfer', {
    ...{ categoryId: (await placeOf(electrical)).categoryId, districtId: electrical.districtId },
    comment: transferring,
  });
  await done(ex3, closed, 'take');
  const evidenceMediaIds = [await evidence(ex3)];
  await done(ex3, closed, 'close', { evidenceMediaIds, comment: forAuthor[0] });
  await done(ex1, rejected, 'reject', { reason: 'DUPLICATE', comment: forAuthor[1] });

  const people = [ex1, ex3, pa].flatMap(({ id, name }) => [id, name]);
  const units = [road, electrical].flatMap(({ id, name }) => [id, name.uk, name.en]);
  const open = [
    `/objects/${place.objectId}/complaints`,
    ...[closed, rejected].map((id) => `/complaints/${id}`),
  ];
  const signedIn = [
    ...[
      '/me/complaints',
      `/me/similar-complaints?objectId=${place.objectId}&categoryId=${place.categoryId}`,
    ],
    ...[closed, rejected].flatMap((id) => [
      `/me/complaints/${id}`,
      `/complaints/${id}/subscription`,
    ]),
  ];
  const seen = async (visitor: Visitor, paths: string[]) =>
    (await Promise.all(paths.map(async (path) => (await visitor.get(path)).text()))).join('\n');
  const foundIn = (text: string, values: readonly string[]) =>
    values.filter((value) => text.includes(value));

  const [ofGuest, ofOther, ofAuthor] = await Promise.all([
    seen(guest, open),
    seen(r2, [...open, ...signedIn]),
    seen(r1, [...open, ...signedIn]),
  ]);
  for (const text of [ofGuest, ofOther, ofAuthor]) {
    expect(text).toContain(closed);
    expect(foundIn(text, [...people, ...units, ...forStaff])).toEqual([]);
  }
  expect(foundIn(ofGuest + ofOther, forAuthor)).toEqual([]);
  expect(foundIn(ofAuthor, forAuthor)).toEqual(forAuthor);

  const events = async () => [...(await eventsOf(closed)), ...(await eventsOf(rejected))];
  // Submission, three takes, two releases, a transfer and a closing; submission and rejection.
  await expect.poll(async () => (await events()).length, { timeout: 15_000 }).toBe(10);
  const [kept] = await complaintRows<{ text: string }>(
    `SELECT string_agg(o::text, ' ') AS text FROM outbox o WHERE o::text ~ $1`,
    [`${closed}|${rejected}`],
  );
  for (const text of [JSON.stringify(await events()), kept?.text ?? '']) {
    expect(text).toContain(closed);
    expect(foundIn(text, [...people, ...forStaff, ...forAuthor])).toEqual([]);
  }
});
