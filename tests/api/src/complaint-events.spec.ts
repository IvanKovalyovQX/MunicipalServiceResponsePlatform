import { management } from '@msrp/test-kit';
import { COMPLAINT_EVENTS, VHOST } from '../stack/env.ts';
import { eventsOf, submitted } from './fixtures/complaints.ts';
import { emailsTo, newestEmail } from './fixtures/mail.ts';
import { expectNoEmailTo, signedInResident } from './fixtures/people.ts';
import { expect, test } from './fixtures/test.ts';

interface Binding {
  readonly source: string;
  readonly destination: string;
  readonly routing_key: string;
}
const read = async <T>(path: string) => (await (await management('GET', path)).json()) as T;

// Replaces AC-48 of stage1-complaints (stage1-emails D-02, spec 5.6).
test('stage1-emails D-02 D-16 NOT-01: complaint events reach their two queues, each submission sends one email', async () => {
  const { visitor, email } = await signedInResident();
  const before = (await emailsTo(email)).length;
  const ids = [];
  for (let count = 0; count < 3; count++) ids.push((await submitted(visitor)).id);
  for (const id of ids) {
    await expect.poll(async () => (await eventsOf(id)).length, { timeout: 15_000 }).toBe(1);
  }
  const bindings = (await read<Binding[]>(`bindings/${VHOST}`)).filter(({ source }) => source);
  const takes = (key: string) => key.startsWith('complaint') || /^[#*]/.test(key);
  const taken = bindings
    .filter(
      ({ routing_key, destination }) => takes(routing_key) && destination !== COMPLAINT_EVENTS,
    )
    .map(({ routing_key, destination }) => `${routing_key} to ${destination}`);
  // stage2-facts D-02: the statistics take all of them.
  const types = ['closed', 'created', 'overdue', 'rejected', 'released', 'reopened', 'taken'];
  const statistics = [...types, 'transferred'].map(
    (type) => `complaint.${type}.v1 to analytics.complaints`,
  );
  const expected = [
    ...statistics,
    'complaint.closed.v1 to notification.complaints',
    'complaint.created.v1 to notification.complaints',
    'complaint.rejected.v1 to notification.complaints',
  ];
  expect(taken.sort()).toEqual(expected.sort());
  expect(bindings.some(({ destination }) => destination === COMPLAINT_EVENTS)).toBe(true);
  for (const queue of ['notification.events', 'media.events']) {
    expect(
      bindings.some(({ destination }) => destination === queue),
      queue,
    ).toBe(true);
  }
  const queues = await read<{ name: string; messages?: number }[]>(`queues/${VHOST}`);
  const dead = queues.filter(({ name }) => name.endsWith('.dlq'));
  expect(dead.length).toBeGreaterThanOrEqual(7);
  expect(dead.filter(({ messages = 0 }) => messages > 0)).toEqual([]);
  await newestEmail(email, before + 3);
  // A later email has arrived, so an earlier one would be there too.
  await expectNoEmailTo('nobody@example.test');
  const emails = await emailsTo(email);
  expect(emails).toHaveLength(before + 3);
  expect(
    emails.filter(({ Subject }) => /^Ваше звернення № \d+ отримано$/.test(Subject)),
  ).toHaveLength(3);
});
