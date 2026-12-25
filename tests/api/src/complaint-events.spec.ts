import { management } from '@msrp/test-kit';
import { VHOST } from '../stack/env.ts';
import { eventsOf, submitted } from './fixtures/complaints.ts';
import { emailsTo } from './fixtures/mail.ts';
import { expectNoEmailTo, signedInResident } from './fixtures/people.ts';
import { expect, test } from './fixtures/test.ts';

interface Binding {
  readonly source: string;
  readonly destination: string;
  readonly routing_key: string;
}
const read = async <T>(path: string) => (await (await management('GET', path)).json()) as T;

test('AC-48 D-12: events about complaints reach no other queue, and send no email', async () => {
  const { visitor, email } = await signedInResident();
  const before = (await emailsTo(email)).length;
  const ids = [];
  for (let count = 0; count < 3; count++) ids.push((await submitted(visitor)).id);
  for (const id of ids) {
    await expect.poll(async () => (await eventsOf(id)).length, { timeout: 15_000 }).toBe(1);
  }
  const bindings = (await read<Binding[]>(`bindings/${VHOST}`)).filter(({ source }) => source);
  const takes = (key: string) => key.startsWith('complaint') || /^[#*]/.test(key);
  expect(
    bindings.filter(({ routing_key }) => takes(routing_key)).map(({ destination }) => destination),
  ).toEqual(['api-tests.complaint-events']);
  for (const queue of ['notification.events', 'media.events']) {
    expect(
      bindings.some(({ destination }) => destination === queue),
      queue,
    ).toBe(true);
  }
  const queues = await read<{ name: string; messages?: number }[]>(`queues/${VHOST}`);
  const dead = queues.filter(({ name }) => name.endsWith('.dlq'));
  expect(dead.length).toBeGreaterThanOrEqual(4);
  expect(dead.filter(({ messages = 0 }) => messages > 0)).toEqual([]);
  // A later email has arrived, so an earlier one would be there too.
  await expectNoEmailTo('nobody@example.test');
  expect(await emailsTo(email)).toHaveLength(before);
});
