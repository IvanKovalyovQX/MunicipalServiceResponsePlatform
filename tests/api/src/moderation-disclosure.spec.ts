import { randomBytes } from 'node:crypto';
import { complaintEvents, complaintRows } from './fixtures/complaints.ts';
import {
  choices,
  decidable,
  decided,
  hidingNote,
  reasonNote,
  reopened,
  resolved,
} from './fixtures/moderation.ts';
import { CITY_A, unitsOf } from './fixtures/people.ts';
import { remember } from './fixtures/secrets.ts';
import { authors, card, done, member, note, placeOf, unitNamed } from './fixtures/staff-work.ts';
import { expect, test } from './fixtures/test.ts';
import { Visitor } from './fixtures/visitor.ts';

test('stage1-moderation AC-NFR-02 API-22 PRV-02: nothing undecided or hidden gets out', async ({
  root,
}) => {
  test.setTimeout(240_000);
  // In the other district, where no other test reads a whole history.
  const near = await unitNamed('Road');
  const road = (await unitsOf(CITY_A)).find(
    ({ name, districtId }) => name.en.startsWith('Road') && districtId !== near.districtId,
  );
  if (!road) throw new Error('No such unit');
  const [ex1, pa, [r1, r2], guest, place] = await Promise.all([
    member(root, 'EXECUTOR', { units: [road] }),
    member(root, 'PORTAL_ADMIN'),
    authors(2),
    Visitor.open(),
    placeOf(road, 1),
  ]);
  if (!r1 || !r2) throw new Error('No residents');
  const make = async () => {
    const description = `Опис проблеми TEXT-${randomBytes(5).toString('hex')}`;
    remember('complaint text', description);
    return { ...(await decidable(r1, road, { ...place, description })), description };
  };
  const [undecided, partly, nothing, rejected] = [
    await make(),
    await make(),
    await make(),
    await make(),
  ];
  const [shown = '', hidden = ''] = partly.photos;
  await decided(pa, partly.id, { text: 'SHOW', files: choices(partly.photos, hidden) });
  const refused = { text: 'HIDE', files: choices(nothing.photos, ...nothing.photos) };
  await decided(pa, nothing.id, refused);
  await r2.call('PUT', `/complaints/${rejected.id}/subscription`, undefined, 204);

  const comments = [note('Resolved'), hidingNote(), reasonNote(), note('MARKER-7777')];
  const [closing, hiding, reason, rejecting] = comments;
  const proof = await resolved(ex1, partly.id, closing);
  await decided(pa, partly.id, { files: choices([proof], proof), comment: hiding });
  await reopened(r1, partly.id, { reason });
  await done(ex1, rejected.id, 'reject', { reason: 'DUPLICATE', comment: rejecting });

  const all = [undecided, partly, nothing, rejected].map(({ id }) => id);
  const open = [`/objects/${place.objectId}/complaints`, ...all.map((id) => `/complaints/${id}`)];
  const signedIn = [
    `/me/similar-complaints?objectId=${place.objectId}&categoryId=${place.categoryId}`,
    ...all.flatMap((id) => [`/me/followed-complaints/${id}`, `/complaints/${id}/subscription`]),
  ];
  const seen = async (visitor: Visitor, paths: string[]) =>
    (await Promise.all(paths.map(async (path) => (await visitor.get(path)).text()))).join('\n');
  const secret = [
    ...[undecided, nothing, rejected].flatMap((it) => [it.description, ...it.photos]),
    ...[hidden, proof, ...comments, ex1.id, ex1.name, pa.id, pa.name],
  ];
  for (const text of [await seen(guest, open), await seen(r2, [...open, ...signedIn])]) {
    // What was decided to be shown is there, so the answers are really these.
    for (const known of [partly.description, shown, ...all.slice(0, 3)]) {
      expect(text).toContain(known);
    }
    expect(secret.filter((value) => text.includes(value))).toEqual([]);
  }
  // Staff do read all of it.
  const staffText = JSON.stringify(await card(ex1, partly.id));
  for (const value of [partly.description, hidden, proof, closing, hiding, reason]) {
    expect(staffText).toContain(value);
  }

  // Read once for all: messages that one reader holds are missing for the others.
  const events = async () =>
    (await complaintEvents()).filter(({ data }) =>
      all.includes((data as { complaintId?: string }).complaintId ?? ''),
    );
  // Four submissions; taken, closed and reopened; rejected. None for the four decisions.
  await expect.poll(async () => (await events()).length, { timeout: 15_000 }).toBe(8);
  const [kept] = await complaintRows<{ text: string; count: number }>(
    `SELECT string_agg(o::text, ' ') AS text, count(*)::int AS count
     FROM outbox o WHERE o::text ~ $1`,
    [all.join('|')],
  );
  expect(kept?.count).toBe(8);
  const words = [undecided, partly, nothing, rejected].map(({ description }) => description);
  for (const text of [JSON.stringify(await events()), kept?.text ?? '']) {
    expect(text).toContain(partly.id);
    const found = [...words, ...comments, ex1.id, ex1.name, pa.id, pa.name].filter((value) =>
      text.includes(value ?? ''),
    );
    expect(found).toEqual([]);
  }
});
