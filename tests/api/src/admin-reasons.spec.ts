import { randomBytes } from 'node:crypto';
import type {
  AdminRejectionReason,
  ChangeRejectionReason,
  FollowedComplaint,
  LocalizedText,
  RejectionReason,
  RejectionReasons,
} from '@msrp/contracts';
import { parseEvent } from '@msrp/contracts/events';
import { photo } from 'media-service/test-files';
import { categoryIn, eventsOf, MARKER, photoInCity, submitted } from './fixtures/complaints.ts';
import { newestEmail } from './fixtures/mail.ts';
import { itemOf } from './fixtures/media.ts';
import { choices, decided, ownPage } from './fixtures/moderation.ts';
import { ownCity, unitCount, type OwnCity } from './fixtures/own-city.ts';
import { listAll, rootVisitor, signedInResident, type Resident } from './fixtures/people.ts';
import {
  card,
  done,
  member,
  note,
  send,
  stored,
  versionOf,
  type Member,
} from './fixtures/staff-work.ts';
import { expect, test } from './fixtures/test.ts';
import type { Visitor } from './fixtures/visitor.ts';
import { expectSchema } from './openapi.ts';

/** A city of its own: an added reason cannot be deleted, and other files reject in city A. */
let city: OwnCity;
let admin: Visitor;
let portalAdmin: Member;

test.beforeAll(async () => {
  [city, admin] = await Promise.all([ownCity(), rootVisitor('adminPanel')]);
  await expect.poll(() => unitCount(city.id), { timeout: 20_000 }).toBe(10);
  portalAdmin = await member(admin, 'PORTAL_ADMIN', { cityId: city.id });
});
test.afterAll(() => city.close());

const path = () => `/admin/cities/${city.id}/rejection-reasons`;
const seen = async (name: string) => {
  const reasons = await listAll<AdminRejectionReason>(admin, path());
  const found = reasons.find((it) => it.name.en === name);
  if (!found) throw new Error('No such reason');
  return found;
};
/** With the version of now. Nothing below waits for a change. */
async function change(name: string, over: Partial<ChangeRejectionReason>) {
  const { id, ...known } = await seen(name);
  const answer = await admin.call(
    'PUT',
    `/admin/rejection-reasons/${id}`,
    { ...known, ...over },
    200,
  );
  return expectSchema('AdminRejectionReason', await answer.json());
}
const publicList = async (): Promise<RejectionReason[]> => {
  const answer = await admin.get(`/cities/${city.id}/rejection-reasons`, 200);
  return (expectSchema('RejectionReasons', await answer.json()) satisfies RejectionReasons).items;
};
const codeOf = async (name: string) =>
  (await publicList()).find((it) => it.name.en === name)?.code ?? '';

async function residents(): Promise<[Resident, Resident]> {
  const [author, follower] = await Promise.all([signedInResident(), signedInResident()]);
  await follower.visitor.call('PATCH', '/me', { locale: 'en' }, 200);
  return [author, follower];
}
/** A complaint of this city, shown and followed when there is a follower. */
async function reported(author: Visitor, follower?: Visitor): Promise<string> {
  const file = await photoInCity(author, city.id, await photo('png', 80, 60));
  // A file that was ready at the submission can be decided about at once.
  const status = async () => (await itemOf(author, 'resident', file)).status;
  await expect.poll(status, { timeout: 60_000 }).toBe('READY');
  const { id } = await submitted(author, {
    ...{ objectId: city.places[0]?.objectId ?? '', mediaIds: [file] },
    categoryId: await categoryIn(author, city.id, 'Road surfacing'),
  });
  if (follower) {
    await decided(portalAdmin, id, { text: 'SHOW', files: choices([file]) });
    await follower.call('PUT', `/complaints/${id}/subscription`, undefined, 204);
  }
  return id;
}
/** The name of the reason wherever people read it. */
async function shownNames(id: string, author: Visitor, follower?: Visitor) {
  const { rejection } = await ownPage(author, id);
  const staff = await card(portalAdmin, id);
  const followed =
    follower &&
    (await follower.json<FollowedComplaint>(follower.get(`/me/followed-complaints/${id}`, 200)));
  return [
    rejection?.reason.name,
    staff.log.find((entry) => entry.reason)?.reason?.name,
    ...(followed ? [followed.reason.name] : []),
  ];
}

test('stage1-admin-reasons AC-03 ADM-08 LIF-07 NOT-03 HIS-07: a rejection with an added reason reaches the author and a follower', async () => {
  test.setTimeout(180_000);
  const mark = randomBytes(4).toString('hex');
  const name: LocalizedText = { uk: `Приватна територія ${mark}`, en: `Private property ${mark}` };
  const [author, follower] = await residents();
  const id = await reported(author.visitor, follower.visitor);

  const added = await admin.post(path(), { name }, 201);
  expect(expectSchema('AdminRejectionReason', await added.json())).toMatchObject({
    ...{ name, enabled: true, version: 1 },
  });
  const last = (await publicList()).at(-1);
  expect(last?.name).toEqual(name);
  const code = last?.code ?? '';
  expect(code).toMatch(/^[A-Z0-9_]{1,64}$/);

  // Emails are sent side by side: without this the receipt can arrive after the rejection.
  await newestEmail(author.email, 2);
  const comment = note('Not our land');
  await done(portalAdmin, id, 'reject', { reason: code, comment });
  const own = await newestEmail(author.email, 3);
  expect(own.Text).toContain(`Причина: ${name.uk}`);
  const other = await newestEmail(follower.email, 2);
  expect(other.Subject).toBe('A complaint you follow was rejected');
  expect(other.Text).toContain(`Reason: ${name.en}`);
  for (const { Subject, Text, HTML } of [own, other]) {
    expect([Subject, Text, HTML].some((it) => it.includes(comment) || it.includes(MARKER))).toBe(
      false,
    );
  }
  expect(await shownNames(id, author.visitor, follower.visitor)).toEqual([name, name, name]);
  const event = (await eventsOf(id)).find(({ type }) => type === 'complaint.rejected.v1');
  expect(parseEvent(event)).toMatchObject({ data: { reasonCode: code } });
});

test('stage1-admin-reasons AC-05 AC-06 LIF-07 HIS-06: a renamed reason is used from then on, a disabled one is refused, earlier complaints keep their copy', async () => {
  test.setTimeout(180_000);
  const [author, follower] = await residents();
  const [c0, c1, c2, c3] = [
    await reported(author.visitor),
    await reported(author.visitor, follower.visitor),
    await reported(author.visitor),
    await reported(author.visitor),
  ];
  const { name: old } = await seen('Duplicate');
  const { name: spam } = await seen('Spam');
  await done(portalAdmin, c0, 'reject', { reason: 'SPAM', comment: note('Advertising') });
  await done(portalAdmin, c1, 'reject', { reason: 'DUPLICATE', comment: note('Known') });

  const next: LocalizedText = { uk: 'Повтор', en: 'Repeated report' };
  await change('Duplicate', { name: next });
  expect(await codeOf('Repeated report')).toBe('DUPLICATE');
  await done(portalAdmin, c2, 'reject', { reason: 'DUPLICATE', comment: note('Known') });
  expect(await shownNames(c2, author.visitor)).toEqual([next, next]);
  expect(await shownNames(c1, author.visitor, follower.visitor)).toEqual([old, old, old]);

  await change('Spam', { enabled: false });
  expect((await publicList()).map(({ code }) => code)).not.toContain('SPAM');
  const body = { version: await versionOf(c3), reason: 'SPAM', comment: note('Advertising') };
  const before = await stored(c3);
  const refused = await send(portalAdmin, c3, 'reject', body, 400);
  expect(await refused.json()).toMatchObject({
    ...{ code: 'VALIDATION_FAILED', errors: [{ field: 'reason', reason: 'INVALID' }] },
  });
  expect(await stored(c3)).toEqual(before);
  expect(await shownNames(c0, author.visitor)).toEqual([spam, spam]);

  await change('Spam', { enabled: true });
  expect((await publicList())[0]?.code).toBe('SPAM');
  await send(portalAdmin, c3, 'reject', body, 200);
});
