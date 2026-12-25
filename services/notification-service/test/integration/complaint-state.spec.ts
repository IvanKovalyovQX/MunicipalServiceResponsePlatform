import type { INestApplication } from '@nestjs/common';
import { TcpProxy } from '@msrp/test-kit';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { deletionOf } from './complaint-stub.ts';
import { emailsTo, smtpTarget } from './environment.ts';
import { FakeClock, SECOND, useNotificationSuite } from './harness.ts';

const suite = useNotificationSuite();
const GONE = { status: 410 };
let clock: FakeClock;
let smtp: TcpProxy;
let app: INestApplication;
beforeEach(async () => {
  clock = new FakeClock();
  smtp = await new TcpProxy(smtpTarget).up();
  const url = `smtp://127.0.0.1:${smtp.port}`;
  app = await suite.start({
    ...{ clock, smtp: { url, from: 'no-reply@msrp.example', timeoutMs: 2_000 } },
  });
});
afterEach(async () => {
  await suite.stop(app);
  await smtp.down();
});

test('AC-05 CMP-06 PRV-07 D-13: who left while the email waited gets none, the author does', async () => {
  await smtp.down();
  const author = suite.complaints.person('author', 'AUTHOR');
  const unsubscribed = suite.complaints.person('unsubscribed', 'SUBSCRIBER');
  const deleted = suite.complaints.person('deleted', 'SUBSCRIBER');
  const forgotten = suite.complaints.person('forgotten', 'SUBSCRIBER');
  const people = [author, unsubscribed, deleted, forgotten];
  const { event, eventId, emailPath } = suite.complaints.result('closed', people);
  await suite.publish(event);
  await expect
    .poll(async () => (await suite.deliveries(eventId)).map(({ attempts }) => attempts))
    .toEqual([1, 1, 1, 1]);
  await suite.waitForEmails(eventId, { PENDING: 4 });

  // Also the answer for a follower while the city is switched off.
  suite.complaints.respond(emailPath(unsubscribed), GONE);
  // Its event has not arrived: identity-service alone knows.
  suite.identity.contact(forgotten.residentId, GONE);
  await suite.publish(deletionOf(deleted));
  await suite.waitForEmails(eventId, { PENDING: 3, CANCELLED: 1 });
  await smtp.up();
  clock.advance(30 * SECOND);
  await suite.waitForEmails(eventId, { SENT: 1, CANCELLED: 3 });
  expect(await emailsTo(author.contact.email)).toHaveLength(1);
  for (const { contact } of [unsubscribed, deleted, forgotten]) {
    expect(await emailsTo(contact.email)).toEqual([]);
  }
});

test('AC-06 LIF-09 D-04: an undone closing sends nothing, each new one sends once', async () => {
  const people = [
    suite.complaints.person('author', 'AUTHOR'),
    suite.complaints.person('follower', 'SUBSCRIBER'),
  ];
  const first = suite.complaints.result('closed', people);
  const { complaintId } = first;
  suite.complaints.respond(first.listPath, GONE);
  const second = suite.complaints.result('closed', people, { complaintId, resolutionNo: 2 });
  await suite.publish(first.event);
  await suite.publish(second.event);
  await suite.waitForNotice(first.eventId, { status: 'CANCELLED', attempts: 1 });
  await suite.waitForEmails(second.eventId, { SENT: 2 });
  expect(await suite.deliveries(first.eventId)).toEqual([]);
  for (const { contact } of people) expect(await emailsTo(contact.email)).toHaveLength(1);

  const third = suite.complaints.result('closed', people, { complaintId, resolutionNo: 3 });
  await suite.publish(third.event);
  await suite.waitForEmails(third.eventId, { SENT: 2 });
  for (const { contact } of people) expect(await emailsTo(contact.email)).toHaveLength(2);
});

test('AC-06 D-04: a complaint reopened while its emails wait sends none of them', async () => {
  await smtp.down();
  const people = [
    suite.complaints.person('author', 'AUTHOR'),
    suite.complaints.person('follower', 'SUBSCRIBER'),
  ];
  const { event, eventId, emailPath } = suite.complaints.result('closed', people);
  await suite.publish(event);
  await suite.waitForEmails(eventId, { PENDING: 2 });
  await expect
    .poll(async () => (await suite.deliveries(eventId)).every(({ attempts }) => attempts === 1))
    .toBe(true);
  for (const person of people) suite.complaints.respond(emailPath(person), GONE);
  await smtp.up();
  clock.advance(30 * SECOND);
  await suite.waitForEmails(eventId, { CANCELLED: 2 });
  for (const { contact } of people) expect(await emailsTo(contact.email)).toEqual([]);
});

test('spec 4.3 5.3: nobody to tell is not an error', async () => {
  const { event, eventId } = suite.complaints.result('closed', []);
  await suite.publish(event);
  await suite.waitForNotice(eventId, { status: 'EXPANDED', attempts: 1 });
  expect(await suite.deliveries(eventId)).toEqual([]);
});
