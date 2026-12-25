import { NOTIFICATION_ACCOUNTS_QUEUE, NOTIFICATION_COMPLAINTS_QUEUE } from '@msrp/contracts/events';
import { TcpProxy } from '@msrp/test-kit';
import type { INestApplication } from '@nestjs/common';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { deletionOf, type Person } from './complaint-stub.ts';
import { emailsTo, smtpTarget } from './environment.ts';
import { FakeClock, HOUR, SECOND, useNotificationSuite } from './harness.ts';

const suite = useNotificationSuite();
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

/** Every row of the database as text. */
async function tables(): Promise<string> {
  const names = ['delivery', 'complaint_notice', 'complaint_delivery'];
  const queries = names.map((name) => `SELECT t::text AS row FROM ${name} t`);
  const { rows } = await suite.db.query<{ row: string }>(queries.join(' UNION ALL '));
  return rows.map(({ row }) => row).join('\n');
}
const threePeople = () => [
  suite.complaints.person('r1', 'AUTHOR'),
  suite.complaints.person('r2', 'SUBSCRIBER'),
  suite.complaints.person('r3', 'SUBSCRIBER'),
];
const expectNoTrace = async (people: readonly Person[]) => {
  const places = { rows: await tables(), output: suite.output.join('\n') };
  for (const [place, text] of Object.entries(places)) {
    expect(text.length, place).toBeGreaterThan(0);
    for (const { residentId, contact } of people) {
      // Names the place, never the value.
      expect(text.includes(residentId), `${place}: resident ID`).toBe(false);
      expect(text.includes(contact.email), `${place}: address`).toBe(false);
    }
    for (const part of ['Test Street', 'Тестова', 'Road surfacing', 'звернення', '1207']) {
      expect(text.includes(part), `${place}: content`).toBe(false);
    }
  }
};

test('AC-NFR-01 PRV-07 D-06: a deletion erases at once, a finished email leaves no resident', async () => {
  await smtp.down();
  const people = threePeople();
  const [, , r3] = people as [Person, Person, Person];
  const { event, eventId } = suite.complaints.result('closed', people);
  await suite.publish(event);
  await expect
    .poll(async () => (await suite.deliveries(eventId)).map(({ attempts }) => attempts))
    .toEqual([1, 1, 1]);
  const before = await tables();
  for (const { residentId } of people) expect(before).toContain(residentId);

  await suite.publish(deletionOf(r3));
  await suite.waitForEmails(eventId, { PENDING: 2, CANCELLED: 1 });
  expect(await tables()).not.toContain(r3.residentId);

  await smtp.up();
  clock.advance(30 * SECOND);
  await suite.waitForEmails(eventId, { SENT: 2, CANCELLED: 1 });
  await expectNoTrace(people);
  // The rows no longer say who they were for, and a repeated event still sends nothing.
  await suite.publish(event);
  const later = suite.complaints.result('received', [suite.complaints.person('later', 'AUTHOR')]);
  await suite.publish(later.event);
  await suite.waitForEmails(later.eventId, { SENT: 1 });
  await suite.waitForEmails(eventId, { SENT: 2, CANCELLED: 1 });
  expect(await emailsTo(r3.contact.email)).toEqual([]);
  for (const queue of [NOTIFICATION_COMPLAINTS_QUEUE, NOTIFICATION_ACCOUNTS_QUEUE]) {
    expect(await suite.deadLetters(queue)).toBe(0);
  }
});

test('AC-NFR-01 DF-26: after 24 hours each email fails without a resident, and never leaves', async () => {
  await smtp.down();
  const people = threePeople();
  const { event, eventId } = suite.complaints.result('closed', people);
  await suite.publish(event);
  const attempts = async () => (await suite.deliveries(eventId)).map((row) => row.attempts);
  await expect.poll(attempts).toEqual([1, 1, 1]);
  clock.advance(24 * HOUR - 1);
  await expect.poll(attempts).toEqual([2, 2, 2]);
  await suite.waitForEmails(eventId, { PENDING: 3 });
  clock.advance(1);
  await suite.waitForEmails(eventId, { FAILED: 3 });
  expect((await suite.deliveries(eventId)).map((row) => row.resident_id)).toEqual([
    ...[null, null, null],
  ]);
  const lines = suite.output.filter(
    (line) => line.includes('within the retry limit') && line.includes(eventId),
  );
  expect(lines).toHaveLength(3);
  for (const line of lines) expect(line).toContain('"level":"error"');
  await expectNoTrace(people);

  await smtp.up();
  clock.advance(HOUR);
  const later = suite.complaints.result('received', [suite.complaints.person('later', 'AUTHOR')]);
  await suite.publish(later.event);
  await suite.waitForEmails(later.eventId, { SENT: 1 });
  for (const { contact } of people) expect(await emailsTo(contact.email)).toEqual([]);
});

test('AC-NFR-01 DF-26: recipients that cannot be read for 24 hours fail once', async () => {
  const { event, eventId, listPath } = suite.complaints.result('closed', []);
  suite.complaints.respond(listPath, { status: 503 });
  await suite.publish(event);
  await suite.waitForNotice(eventId, { status: 'PENDING', attempts: 1 });
  clock.advance(24 * HOUR);
  await suite.waitForNotice(eventId, { status: 'FAILED', attempts: 2 });
});
