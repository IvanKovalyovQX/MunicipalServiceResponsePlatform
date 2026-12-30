import { EventEmitter } from 'node:events';
import { InvalidEventError, type DomainEvent, type EventQueue } from '@msrp/contracts/events';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { EventConsumer } from './event-consumer.ts';

const manager = Object.assign(new EventEmitter(), { close: () => Promise.resolve() });
vi.mock('amqp-connection-manager', () => ({ connect: () => manager }));
// The timers of this module are not those that Vitest replaces.
vi.mock('node:timers/promises', () => ({
  setTimeout: (ms: number) => new Promise((resolve) => setTimeout(resolve, ms)),
}));
vi.mock('@msrp/contracts/events', async (load) => ({
  ...(await load<typeof import('@msrp/contracts/events')>()),
  parseEvent: (value: unknown) => value,
}));

const queue: EventQueue = {
  ...{ name: 'test.queue', deadLetterName: 'test.queue.dead-letter', bindings: [] },
  ...{ arguments: {}, deadLetterArguments: {} },
};
const message = { content: Buffer.from('{}') };

/** A broker with one queue. `ready` is what it counts: a message that it has sent is not in it. */
class ChannelStandIn extends EventEmitter {
  ready = 0;
  readonly answers: string[] = [];
  deliver: (message: object | null) => void = () => undefined;
  assertExchange = () => Promise.resolve();
  assertQueue = () => Promise.resolve();
  bindQueue = () => Promise.resolve();
  prefetch = () => Promise.resolve();
  consume = (_name: string, deliver: (message: object | null) => void) => {
    this.deliver = deliver;
    return Promise.resolve();
  };
  checkQueue = vi.fn(() => Promise.resolve({ messageCount: this.ready }));
  ack = () => this.answers.push('ack');
  nack = (_message: object, _all: boolean, again: boolean) =>
    this.answers.push(again ? 'again' : 'refused');
  close = () => {
    this.emit('close');
    return Promise.resolve();
  };
}

const settled = () => vi.advanceTimersByTimeAsync(0);
let consumer: EventConsumer;
let receive: (event: DomainEvent) => Promise<void>;
const onRefused = vi.fn();
const onConsuming = vi.fn();

async function connected(): Promise<ChannelStandIn> {
  const channel = new ChannelStandIn();
  const connection = Object.assign(new EventEmitter(), {
    createChannel: () => Promise.resolve(channel),
  });
  manager.emit('connect', { connection });
  await settled();
  return channel;
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(console, 'error').mockReturnValue(undefined);
  receive = () => Promise.resolve();
  consumer = new EventConsumer({
    ...{ service: 'test', url: 'amqp://test', queue, onRefused, onConsuming },
    receive: (event) => receive(event),
  });
  consumer.start();
});
afterEach(async () => {
  await consumer.stop();
  manager.removeAllListeners();
  vi.useRealTimers();
  vi.restoreAllMocks();
  onRefused.mockClear();
  onConsuming.mockClear();
});

test('stage2-city-statistics AC-06 D-1 (queue only): drained when read and empty', async () => {
  expect(await consumer.isDrained()).toBe(false);
  const channel = await connected();
  expect(onConsuming).toHaveBeenCalledOnce();
  expect(await consumer.isDrained()).toBe(true);
  channel.ready = 1;
  expect(await consumer.isDrained()).toBe(false);
  channel.ready = 0;
  await channel.close();
  expect(await consumer.isDrained()).toBe(false);
});

test('stage2-city-statistics AC-06 D-1 (queue only): a message in work is not applied', async () => {
  const channel = await connected();
  let finish: () => void = () => undefined;
  receive = () => new Promise((resolve) => (finish = resolve));
  channel.deliver(message);
  await settled();
  // The broker counts 0, because it has sent the message.
  expect(await consumer.isDrained()).toBe(false);
  finish();
  await settled();
  expect(channel.answers).toEqual(['ack']);
  expect(await consumer.isDrained()).toBe(true);
});

test('stage2-city-statistics AC-06 D-1 (queue only): sent before the answer of the broker', async () => {
  const channel = await connected();
  receive = () => new Promise(() => undefined);
  channel.checkQueue.mockImplementation(() => {
    channel.deliver(message);
    return Promise.resolve({ messageCount: 0 });
  });
  expect(await consumer.isDrained()).toBe(false);
  // It never ends, so stopping would wait for it.
  consumer = new EventConsumer({ service: 'test', url: '', queue, receive });
});

test('stage2-city-statistics AC-06 D-1 (queue only): a message that waits for a retry', async () => {
  const channel = await connected();
  receive = () => Promise.reject(new Error('the database is down'));
  channel.deliver(message);
  await settled();
  expect(channel.answers).toEqual([]);
  expect(await consumer.isDrained()).toBe(false);
  await vi.advanceTimersByTimeAsync(1_000);
  expect(channel.answers).toEqual(['again']);
  channel.ready = 1;
  expect(await consumer.isDrained()).toBe(false);
  expect(onRefused).not.toHaveBeenCalled();
});

test('stage2-city-statistics AC-07 D-1 (notice only): a refused message is told once', async () => {
  const channel = await connected();
  receive = () => Promise.reject(new InvalidEventError('wrong'));
  channel.deliver(message);
  await settled();
  expect(channel.answers).toEqual(['refused']);
  expect(onRefused).toHaveBeenCalledOnce();
  expect(await consumer.isDrained()).toBe(true);
});
