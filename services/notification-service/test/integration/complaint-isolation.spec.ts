import { NOTIFICATION_COMPLAINTS_QUEUE } from '@msrp/contracts/events';
import { afterEach, expect, test } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import { emailsTo } from './environment.ts';
import { FakeClock, SECOND, useNotificationSuite } from './harness.ts';

const suite = useNotificationSuite();
const COUNT = 200;
/** Far above what one email needs, far below what waiting for 200 calls of 2 s would take. */
const AT_ONCE = 5_000;
let app: INestApplication;
afterEach(() => suite.stop(app));

test('AC-09 D-16: account emails leave while 200 complaint events wait for an answer', async () => {
  const clock = new FakeClock();
  app = await suite.start({ clock });
  const never = () => new Promise<never>(() => undefined);
  const events = Array.from({ length: COUNT }, () => suite.complaints.result('received', []));
  for (const { listPath } of events) suite.complaints.respond(listPath, never);
  for (const { event } of events) await suite.publish(event);
  await expect
    .poll(async () => (await suite.db.query('SELECT 1 FROM complaint_notice')).rowCount)
    .toBe(COUNT);
  expect(events.some(({ listPath }) => suite.complaints.requestsTo(listPath) > 0)).toBe(true);

  const { event, recipient } = suite.confirmation('account');
  await suite.publish(event);
  await suite.waitFor(event, { status: 'SENT', attempts: 1 }, AT_ONCE);
  expect(await emailsTo(recipient)).toHaveLength(1);

  // Unknown complaints: complaint-service answers again.
  for (const { listPath } of events) suite.complaints.respond(listPath, { status: 410 });
  const unfinished = "SELECT 1 FROM complaint_notice WHERE status <> 'CANCELLED'";
  const remaining = async () => {
    // Again each time: a call that hung until now fails later, and waits from then on.
    clock.advance(30 * SECOND);
    return (await suite.db.query(unfinished)).rowCount;
  };
  await expect.poll(remaining, { timeout: 20_000 }).toBe(0);
  expect((await suite.db.query('SELECT 1 FROM complaint_delivery')).rowCount).toBe(0);
  expect(await suite.deadLetters(NOTIFICATION_COMPLAINTS_QUEUE)).toBe(0);
});

test('AC-09 D-16: account emails leave while the emails of one closing for 200 followers wait', async () => {
  app = await suite.start();
  const people = Array.from({ length: COUNT }, () =>
    suite.complaints.person('follower', 'SUBSCRIBER'),
  );
  const { event: closed, eventId } = suite.complaints.result('closed', people);
  const answer = Promise.withResolvers<void>();
  let held = 0;
  for (const { residentId, contact } of people) {
    suite.identity.contact(residentId, async () => {
      held += 1;
      await answer.promise;
      return { status: 200, body: contact };
    });
  }
  await suite.publish(closed);
  await suite.waitForEmails(eventId, { PENDING: COUNT });
  await expect.poll(() => held).toBeGreaterThan(0);

  const { event, recipient } = suite.confirmation('account');
  await suite.publish(event);
  await suite.waitFor(event, { status: 'SENT', attempts: 1 }, AT_ONCE);
  expect(await emailsTo(recipient)).toHaveLength(1);
  expect(await suite.deliveries(eventId)).toHaveLength(COUNT);
  answer.resolve();
});

test('NOT-07: an event with a number too large to store does not hold up later complaint emails', async () => {
  app = await suite.start();
  const recipient = suite.complaints.person('after-poison', 'SUBSCRIBER');
  const next = suite.complaints.result('closed', [recipient]);
  const { event } = suite.complaints.result('closed', []);
  const data = { ...event.data, resolutionNo: 2 ** 31 };
  await suite.publish({ ...event, data } as typeof event);
  await suite.publish(next.event);
  await suite.waitForEmails(next.eventId, { SENT: 1 });
  expect(await emailsTo(recipient.contact.email)).toHaveLength(1);
  await expect.poll(() => suite.deadLetters(NOTIFICATION_COMPLAINTS_QUEUE)).toBe(1);
});
