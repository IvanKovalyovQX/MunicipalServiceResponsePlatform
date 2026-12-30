import { setTimeout as wait } from 'node:timers/promises';
import {
  InvalidEventError,
  parseEvent,
  type DomainEvent,
  type EventQueue,
} from '@msrp/contracts/events';
import { connect, type AmqpConnectionManager } from 'amqp-connection-manager';
import type { Channel, ChannelModel, ConsumeMessage } from 'amqplib';
import { describeError } from '../safe-error.ts';
import { declareQueues } from './topology.ts';

const FIRST_WAIT_MS = 1_000;
const LONGEST_WAIT_MS = 30_000;
const backoffMs = (failures: number) => Math.min(FIRST_WAIT_MS * 2 ** failures, LONGEST_WAIT_MS);

function toEvent(content: Buffer): DomainEvent {
  let value: unknown;
  try {
    value = JSON.parse(content.toString('utf8'));
  } catch {
    // The original error quotes the content.
    throw new InvalidEventError('not JSON');
  }
  return parseEvent(value);
}

export interface EventConsumerOptions {
  readonly service: string;
  readonly url: string;
  readonly queue: EventQueue;
  /** Resolves when the event is applied. A repeated event must change nothing. */
  readonly receive: (event: DomainEvent) => Promise<void>;
  readonly reconnectSeconds?: number;
  /** Called each time the queue exists, is bound and is being read. */
  readonly onConsuming?: () => void;
  /** Called for each message that can never be processed. It is in the dead-letter queue then. */
  readonly onRefused?: () => void;
}

/**
 * Reads a queue one message at a time and starts again after any lost connection or channel. Only
 * a message that can never be processed goes to the dead-letter queue. The channels of
 * amqp-connection-manager are not used: they do not come back after the broker closes only them.
 */
export class EventConsumer {
  private readonly stopping = new AbortController();
  private manager: AmqpConnectionManager | undefined;
  private inHand: Promise<void> = Promise.resolve();
  /** The channel that reads the queue now. */
  private consuming: Channel | undefined;
  /** Messages being applied or waiting to be tried again. The broker does not count them. */
  private unsettled = 0;
  private failures = 0;

  constructor(private readonly options: EventConsumerOptions) {}

  start(): void {
    this.manager = connect([this.options.url], {
      reconnectTimeInSeconds: this.options.reconnectSeconds ?? 2,
      connectionOptions: { timeout: 5_000 },
    });
    this.manager.on('connect', ({ connection }) => void this.consumeOn(connection));
    this.manager.on('connectFailed', ({ err }) => this.report('broker unavailable', err));
    this.manager.on('disconnect', ({ err }) => this.report('broker disconnected', err));
  }

  /**
   * Whether the queue is being read and holds nothing that is not applied. The broker answers on
   * the channel that delivers, so a message that it has sent before is known here by then.
   */
  async isDrained(): Promise<boolean> {
    const channel = this.consuming;
    if (!channel || this.unsettled > 0) return false;
    const { messageCount } = await channel.checkQueue(this.options.queue.name);
    return messageCount === 0 && this.unsettled === 0 && this.consuming === channel;
  }

  /** Returns a waiting message to the queue and closes the connection. */
  async stop(): Promise<void> {
    this.stopping.abort();
    await this.inHand;
    await this.manager?.close().catch(() => undefined);
  }

  private async consumeOn(connection: ChannelModel): Promise<void> {
    let isOpen = true;
    const lost = new Promise<void>((resolve) =>
      connection.once('close', () => {
        isOpen = false;
        resolve();
      }),
    );
    for (let failures = 0; isOpen && !this.stopping.signal.aborted; failures++) {
      await this.consumeUntilClosed(connection, lost).catch((error: unknown) =>
        this.report('queue unavailable', error),
      );
      if (isOpen) await this.pause(backoffMs(failures));
    }
  }

  private async consumeUntilClosed(connection: ChannelModel, lost: Promise<void>): Promise<void> {
    const channel = await connection.createChannel();
    const closed = new Promise<void>((resolve) =>
      channel.once('close', () => {
        if (this.consuming === channel) this.consuming = undefined;
        resolve();
      }),
    );
    channel.on('error', (error: unknown) => this.report('channel closed by the broker', error));
    try {
      await declareQueues(channel, [this.options.queue]);
      await channel.prefetch(1);
      await channel.consume(this.options.queue.name, (message) => {
        if (message) this.inHand = this.handle(channel, message);
        // The broker cancelled the consumer, for example because the queue was deleted.
        else channel.close().catch(() => undefined);
      });
      this.consuming = channel;
      this.options.onConsuming?.();
    } catch (error) {
      await channel.close().catch(() => undefined);
      throw error;
    }
    await Promise.race([closed, lost]);
    if (this.consuming === channel) this.consuming = undefined;
  }

  private async handle(channel: Channel, message: ConsumeMessage): Promise<void> {
    this.unsettled++;
    await this.apply(channel, message);
    this.unsettled--;
  }

  private async apply(channel: Channel, message: ConsumeMessage): Promise<void> {
    try {
      await this.options.receive(toEvent(message.content));
      this.failures = 0;
      this.settle(() => channel.ack(message));
    } catch (error) {
      if (error instanceof InvalidEventError) {
        this.report(`event rejected: ${error.reason}`, error);
        this.options.onRefused?.();
        this.settle(() => channel.nack(message, false, false));
        return;
      }
      this.report('event not applied, will retry', error);
      await this.pause(backoffMs(this.failures++));
      this.settle(() => channel.nack(message, false, true));
    }
  }

  /** On a closed channel this throws; the broker has then already returned the message. */
  private settle(answer: () => void): void {
    try {
      answer();
    } catch (error) {
      this.report('event will be redelivered', error);
    }
  }

  private async pause(ms: number): Promise<void> {
    await wait(ms, undefined, { signal: this.stopping.signal }).catch(() => undefined);
  }

  private report(message: string, error: unknown): void {
    const { service, queue } = this.options;
    const entry = { service, level: 'error', task: queue.name, message };
    console.error(JSON.stringify({ ...entry, error: describeError(error) }));
  }
}
