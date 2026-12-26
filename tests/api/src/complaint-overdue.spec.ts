import type { StaffComplaintPage } from '@msrp/contracts';
import { complaintRows, eventsOf } from './fixtures/complaints.ts';
import { emailsTo, newestEmail } from './fixtures/mail.ts';
import { accountId } from './fixtures/media.ts';
import { choices, decidable, decided } from './fixtures/moderation.ts';
import { expectNoEmailTo, listAll, signedInResident } from './fixtures/people.ts';
import { remember } from './fixtures/secrets.ts';
import { card, member, placeOf, unitNamed, type Member } from './fixtures/staff-work.ts';
import { expect, test } from './fixtures/test.ts';
import { Visitor } from './fixtures/visitor.ts';
import { expectSchema } from './openapi.ts';

/** The whole list of a member of staff, read to its end. */
async function listed({ visitor }: Member) {
  const items: StaffComplaintPage['items'] = [];
  for (let cursor: string | null = ''; cursor !== null;) {
    const more = cursor ? `&cursor=${cursor}` : '';
    const response = await visitor.get(`/staff/complaints?limit=50${more}`, 200);
    const page = expectSchema<'StaffComplaintPage'>('StaffComplaintPage', await response.json());
    items.push(...page.items);
    cursor = page.nextCursor;
  }
  return items;
}

// The clock of the stack is shared, so only the deadline of the own complaint is moved.
test('API-08 stage1-deadline AC-07 AC-09 SLA-02 PRT-02 PRV-01 D-03 D-14: an overdue complaint moves up, and only staff learn it', async ({
  root,
}) => {
  test.setTimeout(240_000);
  const road = await unitNamed('Road');
  const [executor, admin, r1, r2, guest, place] = await Promise.all([
    member(root, 'EXECUTOR', { units: [road] }),
    member(root, 'PORTAL_ADMIN'),
    signedInResident(),
    signedInResident(),
    Visitor.open(),
    placeOf(road),
  ]);
  for (const { visitor } of [r1, r2]) {
    remember('resident ID', await accountId(visitor, 'resident'));
  }
  const older = await decidable(r1.visitor, road, place, 1);
  const late = await decidable(r1.visitor, road, place, 1);
  await decided(admin, late.id, { text: 'SHOW', files: choices(late.photos) });
  await r2.visitor.call('PUT', `/complaints/${late.id}/subscription`, undefined, 204);
  const order = async () => {
    const found = await listed(executor);
    const at = (id: string) => found.findIndex((it) => it.id === id);
    expect(Math.min(at(older.id), at(late.id))).toBeGreaterThanOrEqual(0);
    return at(late.id) < at(older.id) ? 'late first' : 'older first';
  };
  expect(await order()).toBe('older first');
  // Of the registration and of two submissions.
  await newestEmail(r1.email, 3);
  const subjects = async () =>
    Promise.all(
      [r1, r2].map(async ({ email }) => (await emailsTo(email)).map(({ Subject }) => Subject)),
    );
  const before = await subjects();

  await complaintRows(`UPDATE complaint SET due_at = now() - interval '1 second' WHERE id = $1`, [
    late.id,
  ]);
  await expect
    .poll(async () => (await card(executor, late.id)).isPriority, { timeout: 30_000 })
    .toBe(true);
  expect(await order()).toBe('late first');
  const entries = (await card(executor, late.id)).log.filter(({ action }) => action === 'overdue');
  expect(entries).toHaveLength(1);
  expect(entries[0]?.actor).toBe('SYSTEM');
  const told = async () =>
    (await eventsOf(late.id)).filter(({ type }) => type === 'complaint.overdue.v1').length;
  await expect.poll(told, { timeout: 15_000 }).toBe(1);
  expect((await card(executor, older.id)).isPriority).toBe(false);

  // Nobody else learns it, although the pages are about this complaint.
  const staffOnly = /"(dueAt|isPriority|slaStartedAt|deadline|priority|overdue)"/i;
  const answers = [
    [guest, `/complaints/${late.id}`, 'PublicComplaint'],
    [r1.visitor, `/me/complaints/${late.id}`, 'OwnComplaint'],
    [r1.visitor, '/me/complaints', 'OwnComplaintPage'],
    [r2.visitor, `/complaints/${late.id}`, 'PublicComplaint'],
    [r2.visitor, `/complaints/${late.id}/subscription`, 'ComplaintSubscription'],
  ] as const;
  for (const [visitor, path, schema] of answers) {
    const text = await (await visitor.get(path, 200)).text();
    // The state of a subscription names no complaint.
    if (schema !== 'ComplaintSubscription') expect(text, path).toContain(late.id);
    expect(text, path).not.toMatch(staffOnly);
    expectSchema(schema, JSON.parse(text));
  }
  // Other tests use this object too, so its history can have several pages.
  const history = await listAll<{ id: string }>(guest, `/objects/${place.objectId}/complaints`);
  expect(history.map(({ id }) => id)).toContain(late.id);
  expect(JSON.stringify(history)).not.toMatch(staffOnly);
  // A later email has arrived, so one about the deadline would be there too.
  await expectNoEmailTo('nobody@example.test');
  expect(await subjects()).toEqual(before);
  expect(await told()).toBe(1);
});
