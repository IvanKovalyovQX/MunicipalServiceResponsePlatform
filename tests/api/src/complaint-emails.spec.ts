import { stackEnv } from '../stack/env.ts';
import { MARKER } from './fixtures/complaints.ts';
import { emailsTo, linksIn, newestEmail, type Email } from './fixtures/mail.ts';
import { accountId } from './fixtures/media.ts';
import {
  choices,
  decidable,
  decided,
  ownPage,
  publicPage,
  resolved,
} from './fixtures/moderation.ts';
import { expectNoEmailTo, signedInResident, type Resident } from './fixtures/people.ts';
import { remember } from './fixtures/secrets.ts';
import { done, member, note, unitNamed } from './fixtures/staff-work.ts';
import { expect, test } from './fixtures/test.ts';

/** Residents whose IDs no log of an email may hold. Each has the email of the registration. */
async function residents(count: number): Promise<Resident[]> {
  const people = await Promise.all(Array.from({ length: count }, signedInResident));
  for (const { visitor } of people) remember('resident ID', await accountId(visitor, 'resident'));
  return people;
}
const ownLink = (id: string) => `${stackEnv().CITIZEN_WEB_URL}/my-complaints/${id}`;
const publicLink = (id: string) => `${stackEnv().CITIZEN_WEB_URL}/complaints/${id}`;
const expectWithout = (email: Email, ...hidden: string[]) => {
  for (const value of hidden) {
    // Names no value in the report.
    expect([email.Subject, email.Text, email.HTML].some((part) => part.includes(value))).toBe(
      false,
    );
  }
};

test('AC-01 AC-02 NOT-01 NOT-02 NOT-06: a submission and its closing reach whom they concern', async ({
  root,
}) => {
  test.setTimeout(240_000);
  const road = await unitNamed('Road');
  const [executor, admin, [r1, r2, r3]] = await Promise.all([
    member(root, 'EXECUTOR', { units: [road] }),
    member(root, 'PORTAL_ADMIN'),
    residents(3),
  ]);
  if (!r1 || !r2 || !r3) throw new Error('No residents');
  await r2.visitor.call('PATCH', '/me', { locale: 'en' }, 200);
  const { id, photos } = await decidable(r1.visitor, road, {}, 1);
  const received = await newestEmail(r1.email, 2);
  expect(received.Subject).toMatch(/^Ваше звернення № \d+ отримано$/);
  expect(linksIn(received)).toEqual([ownLink(id)]);
  const number = /№ (\d+)/.exec(received.Subject)?.[1] ?? '';
  expectWithout(received, MARKER);

  await decided(admin, id, { text: 'SHOW', files: choices(photos) });
  for (const { visitor } of [r2, r3]) {
    await visitor.call('PUT', `/complaints/${id}/subscription`, undefined, 204);
  }
  const comment = note('Repaired');
  await resolved(executor, id, comment);

  const own = await newestEmail(r1.email, 3);
  expect(own.Subject).toBe(`Ваше звернення № ${number} вирішено`);
  expect(linksIn(own)).toEqual([ownLink(id)]);
  const english = await newestEmail(r2.email, 2);
  expect(english.Subject).toBe('A complaint you follow was resolved');
  const ukrainian = await newestEmail(r3.email, 2);
  expect(ukrainian.Subject).toBe('Звернення, за яким ви стежите, вирішено');
  for (const email of [english, ukrainian]) {
    expect(linksIn(email)).toEqual([publicLink(id)]);
    expectWithout(email, number);
  }
  for (const email of [own, english, ukrainian]) {
    expectWithout(email, MARKER, comment, '@example.test', ...photos);
  }
  // The linked page shows the evidence to a follower.
  expect((await publicPage(r2.visitor, id)).evidence).toHaveLength(1);
  // A later email has arrived, so one about the moderation or the taking would be there too.
  await expectNoEmailTo('nobody@example.test');
  expect(await emailsTo(r1.email)).toHaveLength(3);
});

test('AC-03 NOT-03 NOT-06 HIS-07: a rejection tells the author more than a follower', async ({
  root,
}) => {
  test.setTimeout(240_000);
  const road = await unitNamed('Road');
  const [admin, [r1, r2]] = await Promise.all([member(root, 'PORTAL_ADMIN'), residents(2)]);
  if (!r1 || !r2) throw new Error('No residents');
  await r2.visitor.call('PATCH', '/me', { locale: 'en' }, 200);
  const { id, photos } = await decidable(r1.visitor, road, {}, 1);
  await newestEmail(r1.email, 2);
  await decided(admin, id, { text: 'SHOW', files: choices(photos) });
  await r2.visitor.call('PUT', `/complaints/${id}/subscription`, undefined, 204);
  const { object, number } = await ownPage(r1.visitor, id);
  const comment = note('Nothing to repair');
  await done(admin, id, 'reject', { reason: 'SPAM', comment });

  const own = await newestEmail(r1.email, 3);
  expect(own.Subject).toBe(`Ваше звернення № ${number} відхилено`);
  expect(own.Text).toContain(object.title.uk);
  expect(own.Text).toContain('Причина: Спам');
  expect(linksIn(own)).toEqual([ownLink(id)]);
  const other = await newestEmail(r2.email, 2);
  expect(other.Subject).toBe('A complaint you follow was rejected');
  expect(other.Text).toContain('Reason: Spam');
  expect(other.Text).toContain('Sign in to see the page.');
  expect(linksIn(other)).toEqual([publicLink(id)]);
  expectWithout(other, object.title.uk, object.title.en, String(number));
  for (const email of [own, other]) expectWithout(email, MARKER, comment);
  await r2.visitor.get(`/me/followed-complaints/${id}`, 200);
  await r1.visitor.get(`/me/complaints/${id}`, 200);
});
