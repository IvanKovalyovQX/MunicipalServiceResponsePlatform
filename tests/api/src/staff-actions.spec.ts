import { complaintRows, eventsOf } from './fixtures/complaints.ts';
import { CITY_A } from './fixtures/people.ts';
import {
  authors,
  card,
  done,
  member,
  note,
  placeOf,
  send,
  stored,
  unitNamed,
  waiting,
} from './fixtures/staff-work.ts';
import { expect, test } from './fixtures/test.ts';
import { Visitor } from './fixtures/visitor.ts';
import { expectSchema } from './openapi.ts';

test('AC-15 LIF-04: two executors take one complaint, and one gets it', async ({ root }) => {
  const unit = await unitNamed('Road');
  const [ex1, ex2, [author]] = await Promise.all([
    member(root, 'EXECUTOR', { units: [unit] }),
    member(root, 'EXECUTOR', { units: [unit] }),
    authors(1),
  ]);
  if (!author) throw new Error('No resident');
  const id = await waiting(author, unit);
  const answers = await Promise.all(
    [ex1, ex2].map((person) => send(person, id, 'take', { version: 1 })),
  );
  expect(answers.map((answer) => answer.status()).sort()).toEqual([200, 409]);
  const lost = answers.find((answer) => answer.status() === 409);
  expect(await lost?.json()).toMatchObject({ code: 'VERSION_CONFLICT' });
  const winner = answers[0]?.status() === 200 ? ex1 : ex2;
  expect(await complaintRows('SELECT assignee_id FROM complaint WHERE id = $1', [id])).toEqual([
    { assignee_id: winner.id },
  ]);
  const taken = async () =>
    (await eventsOf(id)).filter(({ type }) => type === 'complaint.taken.v1').length;
  await expect.poll(taken, { timeout: 15_000 }).toBe(1);
  expect((await card(winner, id)).log.map(({ action }) => action)).toEqual(['submit', 'take']);
});

test('AC-20 LIF-08: a transfer changes the unit and the category, not the deadline', async ({
  root,
}) => {
  const [road, electrical] = await Promise.all([unitNamed('Road'), unitNamed('Electrical')]);
  const [ex1, ex3, [author], guest] = await Promise.all([
    member(root, 'EXECUTOR', { units: [road] }),
    member(root, 'EXECUTOR', { units: [electrical] }),
    authors(1),
    Visitor.open(),
  ]);
  if (!author) throw new Error('No resident');
  const id = await waiting(author, road);
  const { categoryId } = await placeOf(electrical);
  await done(ex1, id, 'take');
  const before = await card(ex1, id);
  const comment = note('електрика');
  await done(ex1, id, 'transfer', { categoryId, districtId: electrical.districtId, comment });

  await ex1.visitor.get(`/staff/complaints/${id}`, 404);
  const after = await card(ex3, id);
  expect(after).toMatchObject({
    ...{ status: 'OPEN', assigned: 'NONE', version: 3, dueAt: before.dueAt },
    ...{ unit: { id: electrical.id }, category: { id: categoryId } },
  });
  expect(after.assignee).toBeUndefined();
  expect(after.category.name).not.toEqual(before.category.name);
  expect(after.log.at(-1)).toMatchObject({
    ...{ action: 'transfer', name: ex1.name, comment, fromStatus: 'IN_PROGRESS', toStatus: 'OPEN' },
    category: { from: before.category.name, to: after.category.name },
    unit: { from: { id: road.id }, to: { id: electrical.id } },
  });
  const page = await guest.json(guest.get(`/complaints/${id}`, 200));
  const own = await author.json(author.get(`/me/complaints/${id}`, 200));
  expect(expectSchema('PublicComplaint', page).category).toEqual(after.category);
  expect(expectSchema('OwnComplaint', own).category).toEqual(after.category);
  const moved = async () =>
    (await eventsOf(id)).filter(({ type }) => type === 'complaint.transferred.v1');
  await expect.poll(async () => (await moved()).length, { timeout: 15_000 }).toBe(1);
  expect((await moved())[0]?.data).toEqual({
    ...{ complaintId: id, cityId: CITY_A, districtId: electrical.districtId },
    ...{ categoryId, unitId: electrical.id, version: 3 },
  });
});

test('AC-68 LIF-08: a comment with half a character or a zero one is refused', async ({ root }) => {
  const unit = await unitNamed('Road');
  const [ex1, [author]] = await Promise.all([
    member(root, 'EXECUTOR', { units: [unit] }),
    authors(1),
  ]);
  if (!author) throw new Error('No resident');
  const id = await waiting(author, unit);
  const before = await stored(id);
  for (const comment of ['a\u0000b', 'a\ud800b', '😀'.repeat(1001)]) {
    const refused = await send(ex1, id, 'reject', { version: 1, reason: 'SPAM', comment }, 400);
    expect(await refused.json()).toMatchObject({
      ...{ code: 'VALIDATION_FAILED', errors: [{ field: 'comment' }] },
    });
  }
  expect(await stored(id)).toEqual(before);
  await done(ex1, id, 'reject', { reason: 'SPAM', comment: '😀'.repeat(1000) });
});
