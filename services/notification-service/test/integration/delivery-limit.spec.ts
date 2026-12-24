import { NOTIFICATION_QUEUE } from '@msrp/contracts/events';
import { connect } from 'amqplib';
import { expect, test } from 'vitest';
import { brokerVersion } from './environment.ts';
import { useNotificationSuite } from './harness.ts';

const suite = useNotificationSuite();
/** More than the default limit of 20. */
const CRASHES = 25;

/** Takes the message and fails its delivery. Returns false when the queue stays empty. */
async function failDelivery(queue: string, how: 'crash' | 'requeue'): Promise<boolean> {
  const connection = await connect(suite.vhost.url());
  try {
    const channel = await connection.createChannel();
    // A returned message is not always ready at once.
    for (let attempt = 0; attempt < 20; attempt++) {
      const message = await channel.get(queue);
      if (!message) continue;
      if (how === 'requeue') channel.nack(message, false, true);
      // Closing without an answer is what a crash looks like to the broker.
      await channel.close();
      return true;
    }
    return false;
  } finally {
    await connection.close();
  }
}

/**
 * Fails deliveries in both ways by turns. RabbitMQ 4.4 counts only the crashes, so requeueing alone
 * would prove nothing. Returns the number of crashes before the message was gone.
 */
async function failRepeatedly(queue: string): Promise<number> {
  for (let crashes = 0; crashes < CRASHES; crashes++) {
    if (!(await failDelivery(queue, 'crash'))) return crashes;
    if (!(await failDelivery(queue, 'requeue'))) return crashes + 1;
  }
  return CRASHES;
}

test('spec 5.8: more than 20 failed deliveries keep the message', async () => {
  const { channel } = suite;
  process.stdout.write(`Delivery limit checked on RabbitMQ ${await brokerVersion()}\n`);

  const control = 'control';
  const controlDead = 'control.dlq';
  await channel.assertQueue(controlDead, { durable: true });
  await channel.assertQueue(control, {
    durable: true,
    arguments: {
      'x-queue-type': 'quorum',
      'x-delivery-limit': 5,
      'x-dead-letter-exchange': '',
      'x-dead-letter-routing-key': controlDead,
    },
  });
  for (const queue of [NOTIFICATION_QUEUE.name, control]) {
    channel.sendToQueue(queue, Buffer.from('kept'), { persistent: true });
  }
  await channel.waitForConfirms();

  // With a limit, the same failures dead-letter the message: the broker does count them.
  expect(await failRepeatedly(control)).toBeLessThan(10);
  await expect.poll(async () => (await channel.checkQueue(controlDead)).messageCount).toBe(1);

  expect(await failRepeatedly(NOTIFICATION_QUEUE.name)).toBe(CRASHES);
  const kept = await channel.get(NOTIFICATION_QUEUE.name);
  if (!kept) throw new Error('The message is lost');
  expect(kept.content.toString()).toBe('kept');
  channel.ack(kept);
  expect(await suite.deadLetters()).toBe(0);
});
