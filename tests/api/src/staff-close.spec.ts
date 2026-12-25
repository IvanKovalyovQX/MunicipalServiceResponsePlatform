import { complaintRows, eventsOf } from './fixtures/complaints.ts';
import { download, processed, rows, sentFile } from './fixtures/media.ts';
import { CITY_A } from './fixtures/people.ts';
import {
  authors,
  card,
  done,
  evidence,
  member,
  note,
  placeOf,
  send,
  stored,
  UNKNOWN,
  unitNamed,
  waiting,
  type Member,
} from './fixtures/staff-work.ts';
import { expect, test } from './fixtures/test.ts';
import { Visitor } from './fixtures/visitor.ts';
import { expectSchema } from './openapi.ts';

test('AC-28 LIF-05, LIF-06, PRV-06, HIS-02: from a submission to a resolved page', async ({
  root,
}) => {
  test.setTimeout(180_000);
  const unit = await unitNamed('Road');
  const place = await placeOf(unit, 1);
  const [ex1, [author], guest] = await Promise.all([
    member(root, 'EXECUTOR', { units: [unit] }),
    authors(1),
    Visitor.open(),
  ]);
  if (!author) throw new Error('No resident');
  const [first, second] = [await evidence(ex1), await evidence(ex1)];
  const id = await waiting(author, unit, place);
  // Newer, so only being resolved can put the other one before it.
  const newer = await waiting(author, unit, place);
  await done(ex1, id, 'take');
  const comment = note('Полагоджено');
  const closed = await done(ex1, id, 'close', { evidenceMediaIds: [first, second], comment });
  expect(closed).toEqual({ id, status: 'CLOSED', version: 3 });

  const ownPage = await author.json(author.get(`/me/complaints/${id}`, 200));
  const own = expectSchema('OwnComplaint', ownPage);
  const text = await (await guest.get(`/complaints/${id}`, 200)).text();
  const page = expectSchema('PublicComplaint', JSON.parse(text));
  expect(own.closingComment).toBe(comment);
  expect(text).not.toContain(comment);
  for (const shown of [own, page]) {
    expect(shown.status).toBe('CLOSED');
    expect(shown.evidence).toHaveLength(2);
    for (const file of shown.evidence) {
      expect((await download(file.file?.url)).length).toBeGreaterThan(100);
    }
  }
  const history = await guest.json(guest.get(`/objects/${place.objectId}/complaints`, 200));
  const { items } = expectSchema('ComplaintHistoryPage', history);
  expect(items.map((it) => [it.id, it.status])).toEqual([
    [id, 'CLOSED'],
    [newer, 'OPEN'],
  ]);
  const ofClosing = async () =>
    (await eventsOf(id)).filter(({ type }) => type === 'complaint.closed.v1');
  await expect.poll(async () => (await ofClosing()).length, { timeout: 15_000 }).toBe(1);
  const { closedAt, createdAt, dueAt } = await card(ex1, id);
  expect((await ofClosing())[0]?.data).toEqual({
    ...{ complaintId: id, cityId: CITY_A, districtId: unit.districtId, unitId: unit.id },
    ...{ categoryId: place.categoryId, version: 3, resolutionNo: 1 },
    ...{ slaStartedAt: createdAt, dueAt, closedAt },
  });
  for (const file of [first, second]) {
    await ex1.visitor.call('DELETE', `/staff/media/${file}`, undefined, 409);
  }
  expect(
    await complaintRows(
      `SELECT count(*)::int AS files FROM complaint_media
       WHERE complaint_id = $1 AND kind = 'EVIDENCE' AND status = 'READY'`,
      [id],
    ),
  ).toEqual([{ files: 2 }]);
});

test('AC-29 AC-30 LIF-06, invariant 1: without ready evidence of one’s own nothing closes', async ({
  root,
}) => {
  test.setTimeout(180_000);
  const unit = await unitNamed('Road');
  const [ex1, ex2, pa, [author]] = await Promise.all([
    member(root, 'EXECUTOR', { units: [unit] }),
    member(root, 'EXECUTOR', { units: [unit] }),
    member(root, 'PORTAL_ADMIN'),
    authors(1),
  ]);
  if (!author) throw new Error('No resident');
  const [id, foreign] = await Promise.all([waiting(author, unit), evidence(ex2)]);
  await done(ex1, id, 'take');
  const before = await stored(id);
  const close = (person: Pick<Member, 'visitor'>, evidenceMediaIds: string[], expected: number) =>
    send(person, id, 'close', { version: 2, evidenceMediaIds, comment: note('Done') }, expected);
  expect(await (await close(ex1, [], 422)).json()).toMatchObject({ code: 'EVIDENCE_REQUIRED' });
  for (const wrong of [foreign, UNKNOWN]) {
    const refused = await close(ex1, [wrong], 404);
    expect(await refused.json()).toMatchObject({
      code: 'NOT_FOUND',
      errors: [{ field: 'evidenceMediaIds[0]', reason: 'FILE_UNAVAILABLE' }],
    });
  }
  // One that is sent but not completed, and one that is no photo at all.
  const uploading = await sentFile(ex1.visitor, 'staff');
  const failed = await processed(ex1.visitor, 'staff', 'PHOTO', Buffer.from('not a photo'));
  expect(failed.status).toBe('FAILED');
  const ready = await evidence(ex1);
  for (const [wrong, reason] of [
    [uploading, 'FILE_UPLOADING'],
    [failed.id, 'FILE_FAILED'],
  ] as const) {
    const refused = await close(ex1, [ready, wrong], 422);
    expect(await refused.json()).toMatchObject({
      ...{ code: 'EVIDENCE_REQUIRED', errors: [{ field: 'evidenceMediaIds[1]', reason }] },
    });
  }
  expect(await rows('SELECT complaint_id FROM media WHERE id = $1', [ready])).toEqual([
    { complaint_id: null },
  ]);
  for (const visitor of [pa.visitor, root, ex2.visitor]) await close({ visitor }, [foreign], 403);
  expect(await stored(id)).toEqual(before);
});
