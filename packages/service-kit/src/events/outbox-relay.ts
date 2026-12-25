import { EVENT_EXCHANGE, type DomainEvent, type EventQueue } from '@msrp/contracts/events';
import { connect, type AmqpConnectionManager, type ChannelWrapper } from 'amqp-connection-manager';
import type { ConfirmChannel } from 'amqplib';
import { describeError } from '../safe-error.ts';
import { declareQueues } from './topology.ts';

const POLL_MS = 500;
const BATCH = 50;
const PUBLISH_TIMEOUT_MS = 5_000;

export interface OutboxStore {
  /**
   * In one transaction: locks up to `limit` unpublished events, oldest first, gives each to
   * `publish` and marks them. When `publish` fails, none is marked. Returns how many there were.
   */
  publishBatch(limit: number, publish: (event: DomainEvent) => Promise<void>): Promise<number>;
}

export interface OutboxRelayOptions {
  readonly service: string;
  readonly store: OutboxStore;
  readonly rabbitUrl: string;
  /** Queues of the consumers of this service's events. */
  readonly queues: readonly EventQueue[];
}

/** Publishes stored events. A crash after publishing can repeat one: consumers use `eventId`. */
export class OutboxRelay {
  private connection: AmqpConnectionManager | undefined;
  private channel: ChannelWrapper | undefined;
  private timer: NodeJS.Timeout | undefined;
  private running: Promise<void> = Promise.resolve();
  private stopped = false;

  constructor(private readonly options: OutboxRelayOptions) {}

  start(): void {
    this.connection = connect([this.options.rabbitUrl], {
      heartbeatIntervalInSeconds: 5,
      reconnectTimeInSeconds: 2,
    });
    this.channel = this.connection.createChannel({
      setup: (channel: ConfirmChannel) => declareQueues(channel, this.options.queues),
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
    return this.options.store.publishBatch(BATCH, async (event) => {
      await channel.publish(EVENT_EXCHANGE, event.type, Buffer.from(JSON.stringify(event)), {
        persistent: true,
        messageId: event.eventId,
        contentType: 'application/json',
      });
    });
  }

  private report(error: unknown): void {
    const { service } = this.options;
    console.error(JSON.stringify({ service, task: 'outbox', error: describeError(error) }));
  }
}
