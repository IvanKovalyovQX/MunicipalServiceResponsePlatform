import {
  ANALYTICS_COMPLAINTS_QUEUE,
  COMPLAINT_ACCOUNTS_QUEUE,
  COMPLAINT_MEDIA_QUEUE,
  COMPLAINT_STAFF_QUEUE,
  MEDIA_QUEUE,
  NOTIFICATION_ACCOUNTS_QUEUE,
  NOTIFICATION_COMPLAINTS_QUEUE,
  NOTIFICATION_QUEUE,
  NOTIFICATION_THRESHOLDS_QUEUE,
} from '@msrp/contracts/events';
import { connect, type ChannelModel } from 'amqplib';
import { refuse } from '../domain/failure.ts';
import type { Activity } from '../domain/target.ts';

const QUEUES = [
  ...[COMPLAINT_ACCOUNTS_QUEUE, COMPLAINT_MEDIA_QUEUE, COMPLAINT_STAFF_QUEUE, MEDIA_QUEUE],
  ...[NOTIFICATION_ACCOUNTS_QUEUE, NOTIFICATION_COMPLAINTS_QUEUE, NOTIFICATION_QUEUE],
  ...[NOTIFICATION_THRESHOLDS_QUEUE, ANALYTICS_COMPLAINTS_QUEUE],
].flatMap(({ name, deadLetterName }) => [name, deadLetterName]);

/** Every queue of the platform that exists. Only asks: nothing is declared, read or deleted. */
export async function readQueues(url: string): Promise<Activity['queues']> {
  const connection = await connect(url, { timeout: 10_000 }).catch(() => {
    throw refuse('RABBITMQ_URL: the message broker does not answer');
  });
  connection.on('error', () => undefined);
  try {
    const found = [];
    for (const name of QUEUES) found.push(...(await readQueue(connection, name)));
    return found;
  } finally {
    await connection.close().catch(() => undefined);
  }
}

async function readQueue(connection: ChannelModel, name: string) {
  // The broker closes the channel when there is no such queue, so each question has its own.
  const channel = await connection.createChannel();
  channel.on('error', () => undefined);
  try {
    const { messageCount, consumerCount } = await channel.checkQueue(name);
    await channel.close();
    return [{ name, messages: messageCount, consumers: consumerCount }];
  } catch (error) {
    if ((error as { code?: number }).code === 404) return [];
    throw error;
  }
}
