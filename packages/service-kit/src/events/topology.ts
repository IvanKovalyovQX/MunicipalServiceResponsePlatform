import { EVENT_EXCHANGE, type EventQueue } from '@msrp/contracts/events';
import type { Channel } from 'amqplib';

/** Publisher and consumer both declare a queue, so that nothing sent before its first use is lost. */
export async function declareQueues(
  channel: Channel,
  queues: readonly EventQueue[],
): Promise<void> {
  await channel.assertExchange(EVENT_EXCHANGE, 'topic', { durable: true });
  for (const queue of queues) {
    await channel.assertQueue(queue.deadLetterName, {
      durable: true,
      arguments: queue.deadLetterArguments,
    });
    await channel.assertQueue(queue.name, { durable: true, arguments: queue.arguments });
    for (const type of queue.bindings) await channel.bindQueue(queue.name, EVENT_EXCHANGE, type);
  }
}
