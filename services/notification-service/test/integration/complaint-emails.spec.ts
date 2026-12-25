import { randomUUID } from 'node:crypto';
import { NOTIFICATION_COMPLAINTS_QUEUE } from '@msrp/contracts/events';
import { expect, test } from 'vitest';
import { emailsTo } from './environment.ts';
import { CITIZEN, contactPath } from './identity-stub.ts';
import { useNotificationSuite } from './harness.ts';

const suite = useNotificationSuite();

test('AC-02 NOT-02 NOT-06 D-14: a closing gives the author and each follower an email of their own', async () => {
  const app = await suite.start();
  const r1 = suite.complaints.person('r1', 'AUTHOR', 'uk');
  const r2 = suite.complaints.person('r2', 'SUBSCRIBER', 'en');
  const r3 = suite.complaints.person('r3', 'SUBSCRIBER', 'uk');
  const { event, eventId, complaintId } = suite.complaints.result('closed', [r1, r2, r3]);
  await suite.publish(event);
  await suite.waitForEmails(eventId, { SENT: 3 });
  await suite.waitForNotice(eventId, { status: 'EXPANDED', attempts: 1 });

  const expected = [
    [r1, 'Ваше звернення № 1207 вирішено', 'my-complaints', 'uk'],
    [r2, 'A complaint you follow was resolved', 'complaints', 'en'],
    [r3, 'Звернення, за яким ви стежите, вирішено', 'complaints', 'uk'],
  ] as const;
  for (const [{ contact }, subject, page, locale] of expected) {
    const emails = await emailsTo(contact.email);
    expect(emails).toHaveLength(1);
    const [email] = emails;
    expect(email).toMatchObject({ Subject: subject, To: [{ Address: contact.email }] });
    expect(email?.HTML).toContain(`<html lang="${locale}">`);
    expect(email?.Text.match(/https?:\S+/g)).toEqual([`${CITIZEN}/${page}/${complaintId}`]);
    expect(email?.Text.includes('1207')).toBe(page === 'my-complaints');
    for (const other of [r1, r2, r3].filter((it) => it.contact !== contact)) {
      expect(JSON.stringify(email)).not.toContain(other.contact.email);
    }
  }
  await suite.stop(app);
});

test('AC-01 AC-03: a submission tells the author, a rejection the followers too', async () => {
  const app = await suite.start();
  const r1 = suite.complaints.person('r1', 'AUTHOR');
  const r2 = suite.complaints.person('r2', 'SUBSCRIBER', 'en');
  const received = suite.complaints.result('received', [r1]);
  await suite.publish(received.event);
  await suite.waitForEmails(received.eventId, { SENT: 1 });
  const { complaintId } = received;
  const rejected = suite.complaints.result('rejected', [r1, r2], { complaintId });
  await suite.publish(rejected.event);
  await suite.waitForEmails(rejected.eventId, { SENT: 2 });

  const subjects = (await emailsTo(r1.contact.email)).map(({ Subject }) => Subject).sort();
  expect(subjects).toEqual(['Ваше звернення № 1207 відхилено', 'Ваше звернення № 1207 отримано']);
  const [email, ...more] = await emailsTo(r2.contact.email);
  expect(more).toEqual([]);
  expect(email?.Text).toContain('Reason: Spam');
  expect(email?.Text).not.toMatch(/1207|Test Street/);
  await suite.stop(app);
});

test('AC-02 D-11: taking and moderation have no event here, and one sent by mistake sends nothing', async () => {
  expect(NOTIFICATION_COMPLAINTS_QUEUE.bindings).toEqual([
    'complaint.created.v1',
    'complaint.closed.v1',
    'complaint.rejected.v1',
  ]);
  const app = await suite.start();
  const r1 = suite.complaints.person('r1', 'AUTHOR');
  const { event, complaintId } = suite.complaints.result('closed', [r1]);
  const { cityId, districtId, categoryId } = event.data as Record<string, string>;
  const place = { complaintId, cityId, districtId, categoryId, unitId: null, version: 2 };
  const taken = { ...event, eventId: randomUUID(), type: 'complaint.taken.v1', data: place };
  const { name } = NOTIFICATION_COMPLAINTS_QUEUE;
  suite.channel.sendToQueue(name, Buffer.from(JSON.stringify(taken)));
  await expect.poll(() => suite.deadLetters(NOTIFICATION_COMPLAINTS_QUEUE)).toBe(1);
  expect(await suite.notice(taken.eventId)).toBeUndefined();
  await suite.publish(event);
  await suite.waitForEmails(event.eventId, { SENT: 1 });
  expect(await emailsTo(r1.contact.email)).toHaveLength(1);
  await suite.stop(app);
});

test('AC-04 NOT-08 D-10: the language is the one of the account when the email is sent', async () => {
  const app = await suite.start();
  const r1 = suite.complaints.person('r1', 'AUTHOR', 'uk');
  const r2 = suite.complaints.person('r2', 'SUBSCRIBER', 'en');
  const { event, eventId } = suite.complaints.result('closed', [r1, r2]);
  const changed = Promise.withResolvers<void>();
  for (const [{ residentId, contact }, locale] of [
    [r1, 'en'],
    [r2, 'uk'],
  ] as const) {
    suite.identity.contact(residentId, async () => {
      await changed.promise;
      return { status: 200, body: { ...contact, locale } };
    });
  }
  await suite.publish(event);
  await suite.waitForEmails(eventId, { PENDING: 2 });
  for (const { residentId } of [r1, r2]) {
    await expect.poll(() => suite.identity.requestsTo(contactPath(residentId))).toBe(1);
  }
  changed.resolve();
  await suite.waitForEmails(eventId, { SENT: 2 });

  const [english] = await emailsTo(r1.contact.email);
  expect(english?.Subject).toBe('Your complaint No. 1207 was resolved');
  expect(english?.HTML).toContain('<html lang="en">');
  for (const part of ['Road surfacing', '1 Test Street', '25 December 2026', 'City complaints']) {
    expect(english?.Text).toContain(part);
  }
  expect(english?.Text).not.toMatch(/\p{Script=Cyrillic}/u);
  const [ukrainian] = await emailsTo(r2.contact.email);
  expect(ukrainian?.Subject).toBe('Звернення, за яким ви стежите, вирішено');
  expect(ukrainian?.HTML).toContain('<html lang="uk">');
  expect(ukrainian?.Text.replace(/https?:\S+/g, '')).not.toMatch(/[a-z]/i);
  await suite.stop(app);
});
