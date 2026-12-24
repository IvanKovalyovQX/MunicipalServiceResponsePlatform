import { EVENT_EXCHANGE, InvalidEventError, NOTIFICATION_QUEUE } from '@msrp/contracts/events';
import { describeError } from '@msrp/service-kit';
import { connect, type AmqpConnectionManager } from 'amqp-connection-manager';
import type { Channel, ChannelModel, ConsumeMessage } from 'amqplib';
import type { Log } from '../application/log.ts';
import { pause } from '../application/pause.ts';
import { eventIdOf } from '../application/receive-event.ts';
import { backoffMs } from '../domain/backoff.ts';

/** The outbox relay of identity-service declares the same objects (spec 5.8). */
export async function assertTopology(channel: Channel): Promise<void> {
  const queue = NOTIFICATION_QUEUE;
  await channel.assertExchange(EVENT_EXCHANGE, 'topic', { durable: true });
  await channel.assertQueue(queue.deadLetterName, {
    durable: true,
    arguments: queue.deadLetterArguments,
  });
  await channel.assertQueue(queue.name, { durable: true, arguments: queue.arguments });
  for (const type of queue.bindings) await channel.bindQueue(queue.name, EVENT_EXCHANGE, type);
}

export interface EventConsumerOptions {
  readonly url: string;
  /** Resolves when the message is saved. InvalidEventError means it can never be processed. */
  readonly receive: (content: Buffer) => Promise<void>;
  readonly log: Log;
  readonly reconnectSeconds?: number;
}

/**
 * Reads `notification.events` one message at a time, and starts again after any lost connection
 * or channel. The channels of amqp-connection-manager are not used: they do not come back after
 * the broker closes only the channel, and may acknowledge on a newer channel than the message's.
 */
export class EventConsumer {
  readonly #options: EventConsumerOptions;
  readonly #stopping = new AbortController();
  #manager?: AmqpConnectionManager;
  #inHand: Promise<void> = Promise.resolve();
  /** Temporary failures in a row, over all messages and channels. */
  #failures = 0;

  constructor(options: EventConsumerOptions) {
    this.#options = options;
  }

  start(): void {
    const { url, log, reconnectSeconds = 2 } = this.#options;
    this.#manager = connect([url], {
      reconnectTimeInSeconds: reconnectSeconds,
      connectionOptions: { timeout: 5_000 },
    });
    this.#manager.on('connect', ({ connection }) => {
      log('info', 'broker connected');
      void this.#consumeOn(connection);
    });
    this.#manager.on('connectFailed', ({ err }) =>
      log('error', 'broker unavailable', { error: describeError(err) }),
    );
    this.#manager.on('disconnect', ({ err }) =>
      log('warn', 'broker disconnected', { error: describeError(err) }),
    );
  }

  /** Returns a waiting message to the queue and closes the connection. */
  async stop(): Promise<void> {
    this.#stopping.abort();
    await this.#inHand;
    await this.#manager?.close().catch(() => undefined);
  }

  async #consumeOn(connection: ChannelModel): Promise<void> {
    let isOpen = true;
    const lost = new Promise<void>((resolve) =>
      connection.once('close', () => {
        isOpen = false;
        resolve();
      }),
    );
    for (let failures = 0; isOpen && !this.#stopping.signal.aborted; failures++) {
      const startedAt = performance.now();
      try {
        await this.#consumeUntilClosed(connection, lost);
      } catch (error) {
        this.#options.log('error', 'queue unavailable', { error: describeError(error) });
      }
      if (performance.now() - startedAt > 60_000) failures = 0;
      if (isOpen) await pause(backoffMs(failures), this.#stopping.signal);
    }
  }

  async #consumeUntilClosed(connection: ChannelModel, lost: Promise<void>): Promise<void> {
    const channel = await connection.createChannel();
    const closed = new Promise<void>((resolve) => channel.once('close', resolve));
    channel.on('error', (error: unknown) =>
      this.#options.log('error', 'channel closed by the broker', { error: describeError(error) }),
    );
    try {
      await assertTopology(channel);
      await channel.prefetch(1);
      await channel.consume(NOTIFICATION_QUEUE.name, (message) => {
        if (message) this.#inHand = this.#handle(channel, message);
        // The broker cancelled the consumer, for example because the queue was deleted.
        else channel.close().catch(() => undefined);
      });
    } catch (error) {
      await channel.close().catch(() => undefined);
      throw error;
    }
    await Promise.race([closed, lost]);
  }

  async #handle(channel: Channel, message: ConsumeMessage): Promise<void> {
    const { receive, log } = this.#options;
    try {
      await receive(message.content);
      this.#failures = 0;
      this.#settle(() => channel.ack(message));
    } catch (error) {
      const eventId = eventIdOf(message.content);
      if (error instanceof InvalidEventError) {
        log('error', 'event rejected', { eventId, reason: error.reason });
        this.#settle(() => channel.nack(message, false, false));
        return;
      }
      log('error', 'event not saved, will retry', { eventId, error: describeError(error) });
      await pause(backoffMs(this.#failures++), this.#stopping.signal);
      this.#settle(() => channel.nack(message, false, true));
    }
  }

  /** On a closed channel this throws; the broker has then already returned the message. */
  #settle(answer: () => void): void {
    try {
      answer();
    } catch (error) {
      this.#options.log('warn', 'event will be redelivered', { error: describeError(error) });
    }
  }
}
