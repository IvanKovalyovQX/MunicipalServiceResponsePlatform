import { EVENT_EXCHANGE, NOTIFICATION_QUEUE, type DomainEvent } from '@msrp/contracts/events';
import { describeError, type Clock } from '@msrp/service-kit';
import { connect, type AmqpConnectionManager, type ChannelWrapper } from 'amqp-connection-manager';
import type { ConfirmChannel } from 'amqplib';
import { asc, inArray, isNull } from 'drizzle-orm';
import type { Database } from './database.ts';
import { outbox } from './schema.ts';

const POLL_MS = 500;
const BATCH = 50;
const PUBLISH_TIMEOUT_MS = 5_000;

/** Declares the consumer's queue too, so that events sent before its first start are kept. */
async function declareTopology(channel: ConfirmChannel): Promise<void> {
  const { name, deadLetterName, bindings, deadLetterArguments } = NOTIFICATION_QUEUE;
  await channel.assertExchange(EVENT_EXCHANGE, 'topic', { durable: true });
  await channel.assertQueue(deadLetterName, { durable: true, arguments: deadLetterArguments });
  await channel.assertQueue(name, { durable: true, arguments: NOTIFICATION_QUEUE.arguments });
  for (const type of bindings) await channel.bindQueue(name, EVENT_EXCHANGE, type);
}

type OutboxRow = typeof outbox.$inferSelect;

/** The message as consumers receive it. Holds only IDs. */
export const toEvent = (row: OutboxRow) =>
  ({
    eventId: row.id,
    type: row.type,
    occurredAt: row.occurredAt.toISOString(),
    correlationId: row.correlationId,
    data: row.payload,
  }) as DomainEvent;

/** Publishes stored events. A crash after publishing can repeat one: consumers use `eventId`. */
export class OutboxRelay {
  private connection: AmqpConnectionManager | undefined;
  private channel: ChannelWrapper | undefined;
  private timer: NodeJS.Timeout | undefined;
  private running: Promise<void> = Promise.resolve();
  private stopped = false;

  constructor(
    private readonly db: Database,
    private readonly rabbitUrl: string,
    private readonly clock: Clock,
  ) {}

  start(): void {
    this.connection = connect([this.rabbitUrl], {
      heartbeatIntervalInSeconds: 5,
      reconnectTimeInSeconds: 2,
    });
    this.channel = this.connection.createChannel({
      setup: declareTopology,
      publishTimeout: PUBLISH_TIMEOUT_MS,
    });
    this.channel.on('error', (error: unknown) => this.report(error));
    this.schedule();
  }

  async stop(): Promise<void> {
    this.stopped = true;
    clearTimeout(this.timer);
    await this.running;
    await this.channel?.close().catch(() => undefined);
    await this.connection?.close().catch(() => undefined);
  }

  private schedule(): void {
    if (this.stopped) return;
    this.timer = setTimeout(() => {
      this.running = this.publishAll()
        .catch((error: unknown) => this.report(error))
        .finally(() => this.schedule());
    }, POLL_MS);
  }

  private async publishAll(): Promise<void> {
    while (
      !this.stopped &&
      this.connection?.isConnected() &&
      (await this.publishBatch()) === BATCH
    );
  }

  private async publishBatch(): Promise<number> {
    const { channel } = this;
    if (!channel) return 0;
    return this.db.transaction(async (tx) => {
      const rows = await tx
        .select()
        .from(outbox)
        .where(isNull(outbox.publishedAt))
        .orderBy(asc(outbox.occurredAt))
        .limit(BATCH)
        .for('update', { skipLocked: true });
      for (const row of rows) {
        const event = toEvent(row);
        await channel.publish(EVENT_EXCHANGE, row.type, Buffer.from(JSON.stringify(event)), {
          persistent: true,
          messageId: row.id,
          contentType: 'application/json',
        });
      }
      if (rows.length > 0) {
        await tx
          .update(outbox)
          .set({ publishedAt: this.clock.now() })
          .where(
            inArray(
              outbox.id,
              rows.map(({ id }) => id),
            ),
          );
      }
      return rows.length;
    });
  }

  private report(error: unknown): void {
    const entry = { service: 'identity-service', task: 'outbox', error: describeError(error) };
    console.error(JSON.stringify(entry));
  }
}
