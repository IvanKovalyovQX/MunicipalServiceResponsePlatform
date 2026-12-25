import type { Visitor as Person } from './fixtures/visitor.ts';
import {
  choices,
  decidable,
  decided,
  hidingNote,
  publicPage,
  reopened,
  resolved,
  withoutLinks,
} from './fixtures/moderation.ts';
import { authors, member, placeOf, unitNamed } from './fixtures/staff-work.ts';
import { expect, test } from './fixtures/test.ts';
import { Visitor } from './fixtures/visitor.ts';
import { expectSchema } from './openapi.ts';

test('stage1-moderation AC-32 PRV-01, invariant 3: the same public answers for everybody', async ({
  root,
}) => {
  test.setTimeout(240_000);
  const road = await unitNamed('Road');
  const [ex1, pa, [r1, r2, r3], guest, place] = await Promise.all([
    member(root, 'EXECUTOR', { units: [road] }),
    member(root, 'PORTAL_ADMIN'),
    authors(3),
    Visitor.open(),
    placeOf(road, 4),
  ]);
  if (!r1 || !r2 || !r3) throw new Error('No residents');
  const make = () => decidable(r1, road, place);
  const [waiting, closed, hidden, again] = [await make(), await make(), await make(), await make()];
  await resolved(ex1, closed.id, 'Done');
  const [proof] = [await resolved(ex1, hidden.id, 'Done')];
  const files = choices(hidden.photos, ...hidden.photos.slice(0, 1));
  await decided(pa, hidden.id, { text: 'HIDE', files });
  await decided(pa, hidden.id, { files: choices([proof], proof), comment: hidingNote() });
  await resolved(ex1, again.id, 'Done');
  await decided(pa, again.id, { text: 'SHOW', files: choices(again.photos) });
  await reopened(r1, again.id);

  const all = [waiting, closed, hidden, again].map(({ id }) => id);
  const paths = [
    [`/objects/${place.objectId}/complaints`, 'ComplaintHistoryPage'],
    ...all.map((id) => [`/complaints/${id}`, 'PublicComplaint'] as const),
  ] as const;
  const broken = { cookie: '__Host-msrp_resident=broken; __Host-msrp_staff=broken' };
  const names = [ex1.id, ex1.name, pa.id, pa.name, road.id, road.name.en];
  const forbidden =
    /"(number|unit|assigned|assignee|dueAt|isPriority|moderation\w*|version|comment|closingComment|reason|reopen\w*|author\w*|isHidden|canReopen)"/;
  for (const [path, schema] of paths) {
    const texts = [];
    for (const visitor of [guest, r2, r3, r1, ex1.visitor, pa.visitor, root]) {
      texts.push(withoutLinks(await (await visitor.get(path, 200)).text()));
    }
    texts.push(withoutLinks(await (await guest.call('GET', path, undefined, 200, broken)).text()));
    expect(new Set(texts).size, path).toBe(1);
    expectSchema(schema, await (await guest.get(path, 200)).json());
    expect(texts[0]).not.toMatch(forbidden);
    for (const name of names) expect(texts[0]?.includes(name), path).toBe(false);
  }
  const similar = `/me/similar-complaints?objectId=${place.objectId}&categoryId=${place.categoryId}`;
  const read = async (person: Person) => (await person.get(similar, 200)).text();
  const ofR2 = await read(r2);
  expect(await read(r3)).toBe(ofR2);
  expect(ofR2).toContain(waiting.id);
  expect(ofR2).not.toMatch(forbidden);
  expectSchema('SimilarComplaintPage', JSON.parse(ofR2));

  const page = await publicPage(guest, waiting.id);
  expect(page).not.toHaveProperty('notShown');
  expect(page).not.toHaveProperty('earlierEvidence');
  const shown = await publicPage(guest, hidden.id);
  expect(shown.notShown).toEqual({ content: 'DESCRIPTION_AND_FILES', evidence: 'ALL' });
  expect((await publicPage(guest, again.id)).earlierEvidence).toHaveLength(1);
});
