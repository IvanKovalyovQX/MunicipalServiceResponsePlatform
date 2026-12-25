import { complaintRows, eventsOf } from './fixtures/complaints.ts';
import {
  authors,
  card,
  done,
  evidence,
  member,
  send,
  stored,
  unitNamed,
  waiting,
} from './fixtures/staff-work.ts';
import { expect, test } from './fixtures/test.ts';

const SOON = { timeout: 30_000 };
const stateOf = async (id: string) =>
  (
    await complaintRows<{ status: string; assignee: string | null }>(
      'SELECT status, assignee_id AS assignee FROM complaint WHERE id = $1',
      [id],
    )
  )[0];
const released = async (id: string) =>
  (await eventsOf(id)).filter(({ type }) => type === 'complaint.released.v1').length;
const FREE = { status: 'OPEN', assignee: null };

test('AC-38 STF-06: blocking returns the complaints in progress, and no others', async ({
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
  const ids: string[] = [];
  for (let count = 0; count < 4; count++) ids.push(await waiting(author, unit));
  const [one = '', two = '', resolved = '', others = ''] = ids;
  for (const id of [one, two, resolved]) await done(ex1, id, 'take');
  await done(ex2, others, 'take');
  await done(ex1, resolved, 'close', { evidenceMediaIds: [await evidence(ex1)] });
  const before = [await stored(resolved), await stored(others)];

  await pa.visitor.post(`/staff/accounts/${ex1.id}/block`, {}, 200);
  for (const id of [one, two]) {
    await expect.poll(() => stateOf(id), SOON).toEqual(FREE);
    await expect.poll(() => released(id), SOON).toBe(1);
    const { log } = await card(ex2, id);
    expect(log.at(-1)).toMatchObject({ actor: 'SYSTEM', action: 'release', cause: 'BLOCKED' });
    expect(log).toHaveLength(3);
  }
  expect([await stored(resolved), await stored(others)]).toEqual(before);
});

test('AC-39 STF-06: losing one unit returns the complaints of that unit only', async ({ root }) => {
  const [road, electrical] = await Promise.all([unitNamed('Road'), unitNamed('Electrical')]);
  const [person, pa, [author]] = await Promise.all([
    member(root, 'EXECUTOR', { units: [road, electrical] }),
    member(root, 'PORTAL_ADMIN'),
    authors(1),
  ]);
  if (!author) throw new Error('No resident');
  const [kept, lost] = [await waiting(author, road), await waiting(author, electrical)];
  for (const id of [kept, lost]) await done(person, id, 'take');
  const before = await stored(kept);
  const change = { role: 'EXECUTOR', unitIds: [road.id] };
  await pa.visitor.call('PUT', `/staff/accounts/${person.id}/role`, change, 200);
  await expect.poll(() => stateOf(lost), SOON).toEqual(FREE);
  expect((await card(pa, lost)).log.at(-1)).toMatchObject({
    ...{ actor: 'SYSTEM', cause: 'ACCESS_CHANGED' },
  });
  expect(await stored(kept)).toEqual(before);
});

test('AC-41 STF-06: nothing stays with a person blocked while taking', async ({ root }) => {
  test.setTimeout(180_000);
  const unit = await unitNamed('Road');
  const [ex1, pa, residents] = await Promise.all([
    member(root, 'EXECUTOR', { units: [unit] }),
    member(root, 'PORTAL_ADMIN'),
    authors(4),
  ]);
  const ids = (
    await Promise.all(
      residents.map(async (author) => {
        const own: string[] = [];
        for (let count = 0; count < 5; count++) own.push(await waiting(author, unit));
        return own;
      }),
    )
  ).flat();
  expect(ids).toHaveLength(20);
  const takes = ids.map((id) => send(ex1, id, 'take', { version: 1 }));
  // Once the first is taken the others are on their way.
  await Promise.any(
    takes.map(async (take) => {
      if ((await take).status() !== 200) throw new Error('Refused');
    }),
  );
  await pa.visitor.post(`/staff/accounts/${ex1.id}/block`, {}, 200);
  const statuses = (await Promise.all(takes)).map((answer) => answer.status());
  expect(statuses).toContain(200);
  expect(statuses.filter((status) => ![200, 401, 403].includes(status))).toEqual([]);
  const held = () =>
    complaintRows('SELECT id FROM complaint WHERE assignee_id = $1 AND id = ANY ($2)', [
      ex1.id,
      ids,
    ]);
  await expect.poll(held, SOON).toEqual([]);
  // The takes were real, and each of them was undone.
  const [taken] = await complaintRows<{ takes: number; returns: number }>(
    `SELECT count(*) FILTER (WHERE action = 'take')::int AS takes,
       count(*) FILTER (WHERE action = 'release' AND actor_type = 'SYSTEM')::int AS returns
     FROM complaint_log WHERE complaint_id = ANY ($1)`,
    [ids],
  );
  const accepted = statuses.filter((status) => status === 200).length;
  expect(taken).toEqual({ takes: accepted, returns: accepted });
});
