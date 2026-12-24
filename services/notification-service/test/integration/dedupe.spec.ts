import { NOTIFICATION_QUEUE } from '@msrp/contracts/events';
import { expect, test } from 'vitest';
import { emailsTo } from './environment.ts';
import { FakeClock, HOUR, useNotificationSuite } from './harness.ts';
import { brokerTarget, TcpProxy } from '@msrp/test-kit';

const suite = useNotificationSuite();

test('AC-75 NOT-07: a repeated event from a broker outage gives one email', async () => {
  const broker = await new TcpProxy(brokerTarget()).up();
  const clock = new FakeClock();
  const app = await suite.start({ clock, rabbitmqUrl: suite.vhost.url(broker.port) });
  const before = suite.confirmation('before');
  await suite.publish(before.event);
  await suite.waitFor(before.event, { status: 'SENT' });

  await broker.down();
  const during = suite.confirmation('during');
  await suite.publish(during.event);
  // The relay publishes again when it did not see the confirmation.
  await suite.publish(during.event);
  await expect.poll(() => suite.output.join('\n')).toContain('broker unavailable');
  expect(await suite.row(during.event)).toBeUndefined();

  await broker.up();
  await suite.waitFor(during.event, { status: 'SENT', attempts: 1 });
  // A copy that arrives after sending, and a later event that shows the copy was handled.
  await suite.publish(during.event);
  clock.advance(HOUR);
  const after = suite.confirmation('after');
  await suite.publish(after.event);
  await suite.waitFor(after.event, { status: 'SENT' });
  expect(await emailsTo(during.recipient)).toHaveLength(1);
  expect(await suite.row(during.event)).toMatchObject({ status: 'SENT', attempts: 1 });
  expect(await suite.deadLetters()).toBe(0);
  await suite.stop(app);
  await broker.down();
});

test('NOT-07: several instances send each email once', async () => {
  const items = Array.from({ length: 30 }, (_, index) => suite.confirmation(`many-${index}`));
  for (const { event } of items) await suite.publish(event);
  const apps = await Promise.all([suite.start(), suite.start(), suite.start()]);
  for (const { event } of items) await suite.waitFor(event, { status: 'SENT', attempts: 1 });
  for (const { recipient, emailRequestId } of items) {
    expect(await emailsTo(recipient)).toHaveLength(1);
    const path = `/internal/email-requests/${emailRequestId}`;
    expect(suite.identity.requests.filter((request) => request === path)).toHaveLength(1);
  }
  for (const app of apps) await suite.stop(app);
});

test('NOT-07: consuming starts again after the broker removes the queue', async () => {
  const app = await suite.start();
  const first = suite.confirmation('first');
  await suite.publish(first.event);
  await suite.waitFor(first.event, { status: 'SENT' });
  await suite.channel.deleteQueue(NOTIFICATION_QUEUE.name);
  const second = suite.confirmation('second');
  await expect
    .poll(
      async () => {
        await suite.publish(second.event);
        return (await suite.row(second.event))?.status;
      },
      { timeout: 15_000, interval: 250 },
    )
    .toBe('SENT');
  expect(await emailsTo(second.recipient)).toHaveLength(1);
  await suite.stop(app);
});
