import { NOTIFICATION_COMPLAINTS_QUEUE } from '@msrp/contracts/events';
import { brokerTarget, TcpProxy } from '@msrp/test-kit';
import type { INestApplication } from '@nestjs/common';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { emailsTo, smtpTarget, startDatabase, stopDatabase } from './environment.ts';
import { FakeClock, SECOND, useNotificationSuite } from './harness.ts';

const suite = useNotificationSuite();
let clock: FakeClock;
let smtp: TcpProxy;
let broker: TcpProxy;
let app: INestApplication;
const start = () =>
  suite.start({
    clock,
    rabbitmqUrl: suite.vhost.url(broker.port),
    smtp: {
      url: `smtp://127.0.0.1:${smtp.port}`,
      from: 'MSRP <no-reply@msrp.example>',
      timeoutMs: 2_000,
    },
  });
beforeEach(async () => {
  clock = new FakeClock();
  smtp = await new TcpProxy(smtpTarget).up();
  broker = await new TcpProxy(brokerTarget()).up();
  app = await start();
});
afterEach(async () => {
  await suite.stop(app);
  await smtp.down();
  await broker.down();
});

test('AC-07 NOT-07 NFR-06: after an outage of broker and mail server each email arrives once', async () => {
  const author = suite.complaints.person('author', 'AUTHOR');
  const follower = suite.complaints.person('follower', 'SUBSCRIBER');
  const items = [
    { ...suite.complaints.result('received', [author]), count: 1 },
    { ...suite.complaints.result('closed', [author, follower]), count: 2 },
    { ...suite.complaints.result('rejected', [author, follower]), count: 2 },
  ];
  await broker.down();
  await smtp.down();
  for (const { event } of items) await suite.publish(event);
  await expect.poll(() => suite.output.join('\n')).toContain('broker unavailable');
  expect(await suite.notice(items[0]?.eventId ?? '')).toBeUndefined();

  await broker.up();
  for (const { eventId, count } of items) {
    await suite.waitForEmails(eventId, { PENDING: count });
    await expect
      .poll(async () => (await suite.deliveries(eventId)).map((row) => row.attempts))
      .toEqual(Array.from({ length: count }, () => 1));
  }
  await smtp.up();
  clock.advance(30 * SECOND);
  for (const { eventId, count } of items) await suite.waitForEmails(eventId, { SENT: count });
  expect(await emailsTo(author.contact.email)).toHaveLength(3);
  expect(await emailsTo(follower.contact.email)).toHaveLength(2);
  expect(await suite.deadLetters(NOTIFICATION_COMPLAINTS_QUEUE)).toBe(0);
});

test('AC-08 NOT-07: a failure for one follower repeats no email of the others', async () => {
  const r1 = suite.complaints.person('r1', 'AUTHOR');
  const r2 = suite.complaints.person('r2', 'SUBSCRIBER');
  const r3 = suite.complaints.person('r3', 'SUBSCRIBER');
  const { event, eventId } = suite.complaints.result('closed', [r1, r2, r3]);
  suite.identity.contact(r3.residentId, { status: 503 });
  await suite.publish(event);
  await suite.waitForEmails(eventId, { SENT: 2, PENDING: 1 });
  const waiting = async () => (await suite.deliveries(eventId)).find((it) => it.resident_id);
  await expect.poll(waiting).toMatchObject({ attempts: 1, last_error_code: 'IDENTITY_503' });

  await suite.stop(app);
  app = await start();
  // The relay can send an event again. A later one shows that this copy was handled.
  await suite.publish(event);
  const later = suite.complaints.result('received', [suite.complaints.person('later', 'AUTHOR')]);
  await suite.publish(later.event);
  await suite.waitForEmails(later.eventId, { SENT: 1 });
  clock.advance(30 * SECOND);
  await expect.poll(waiting).toMatchObject({ attempts: 2 });
  expect(await emailsTo(r3.contact.email)).toEqual([]);

  suite.identity.contact(r3.residentId, { status: 200, body: r3.contact });
  clock.advance(60 * SECOND);
  await suite.waitForEmails(eventId, { SENT: 3 });
  for (const { contact } of [r1, r2, r3]) expect(await emailsTo(contact.email)).toHaveLength(1);
});

test.each([
  ['404, as from an older release', { status: 404 }, 'COMPLAINT_404'],
  ['503', { status: 503 }, 'COMPLAINT_503'],
  ['no answer', () => new Promise<never>(() => undefined), 'COMPLAINT_UNAVAILABLE'],
  ['a wrong answer', { status: 200, body: { recipients: 'all' } }, 'INVALID_RECIPIENTS'],
])(
  'AC-08 spec 4.3: %s to the question about recipients is asked again',
  async (_, answer, code) => {
    const author = suite.complaints.person('author', 'AUTHOR');
    const { event, eventId, listPath } = suite.complaints.result('closed', [author]);
    suite.complaints.respond(listPath, answer);
    await suite.publish(event);
    await suite.waitForNotice(eventId, { status: 'PENDING', attempts: 1, last_error_code: code });
    const recipients = [{ residentId: author.residentId, role: 'AUTHOR' }];
    suite.complaints.respond(listPath, { status: 200, body: { recipients } });
    clock.advance(30 * SECOND);
    await suite.waitForEmails(eventId, { SENT: 1 });
    expect(await emailsTo(author.contact.email)).toHaveLength(1);
  },
);

test('AC-08 NOT-07: every attempt has the same Message-ID, that of the row', async () => {
  const author = suite.complaints.person('author', 'AUTHOR');
  const { event, eventId } = suite.complaints.result('received', [author]);
  await smtp.down();
  await suite.publish(event);
  await suite.waitForEmails(eventId, { PENDING: 1 });
  const [waiting] = await suite.deliveries(eventId);
  await smtp.up();
  clock.advance(30 * SECOND);
  await suite.waitForEmails(eventId, { SENT: 1 });
  const [email] = await emailsTo(author.contact.email);
  expect(waiting?.id).toMatch(/^[0-9a-f-]{36}$/);
  expect(email?.MessageID).toContain(waiting?.id);
});

test('AC-08 NOT-07: several instances send each email once', async () => {
  const others = [await start(), await start()];
  const people = Array.from({ length: 30 }, (_, index) =>
    suite.complaints.person(`many-${index}`, index === 0 ? 'AUTHOR' : 'SUBSCRIBER'),
  );
  const { event, eventId, listPath, emailPath } = suite.complaints.result('closed', people);
  await suite.publish(event);
  await suite.waitForEmails(eventId, { SENT: 30 });
  expect(suite.complaints.requestsTo(listPath)).toBe(1);
  for (const person of people) {
    expect(suite.complaints.requestsTo(emailPath(person))).toBe(1);
    expect(await emailsTo(person.contact.email)).toHaveLength(1);
  }
  for (const other of others) await suite.stop(other);
});

test('AC-08 NOT-07: losing the database while an email is being sent gives one email', async () => {
  const author = suite.complaints.person('author', 'AUTHOR');
  const { event, eventId } = suite.complaints.result('received', [author]);
  const asked = Promise.withResolvers<void>();
  const answer = Promise.withResolvers<void>();
  suite.identity.contact(author.residentId, async () => {
    asked.resolve();
    await answer.promise;
    return { status: 200, body: author.contact };
  });
  await suite.publish(event);
  await asked.promise;
  try {
    await stopDatabase();
    answer.resolve();
    await expect.poll(() => emailsTo(author.contact.email)).toHaveLength(1);
  } finally {
    await startDatabase();
  }
  await suite.waitForEmails(eventId, { SENT: 1 }, 20_000);
  expect(await emailsTo(author.contact.email)).toHaveLength(1);
});
