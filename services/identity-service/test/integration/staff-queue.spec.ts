import { parseEvent } from '@msrp/contracts/events';
import { systemClock } from '@msrp/service-kit';
import { brokerTarget, createVirtualHost, TcpProxy, type VirtualHost } from '@msrp/test-kit';
import { connect, type ChannelModel } from 'amqplib';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { OutboxRelay } from '../../src/infrastructure/outbox-relay.ts';
import { Harness } from './harness.ts';

let h: Harness;
let proxy: TcpProxy;
let vhost: VirtualHost;
let relay: OutboxRelay;
let connection: ChannelModel;

const quorum = { 'x-queue-type': 'quorum', 'x-delivery-limit': -1 };

/** The queues that the previous release declared for complaint-service, written out. */
async function declareAsBefore(): Promise<void> {
  const channel = await connection.createChannel();
  await channel.assertExchange('msrp.events', 'topic', { durable: true });
  for (const [name, types] of [
    ['complaint.accounts', ['citizen.deleted.v1']],
    ['complaint.media', ['media.ready.v1', 'media.failed.v1']],
  ] as const) {
    await channel.assertQueue(`${name}.dlq`, { durable: true, arguments: quorum });
    const dead = {
      'x-dead-letter-exchange': '',
      'x-dead-letter-routing-key': `${name}.dlq`,
    };
    await channel.assertQueue(name, { durable: true, arguments: { ...quorum, ...dead } });
    for (const type of types) await channel.bindQueue(name, 'msrp.events', type);
  }
  await channel.close();
}

beforeAll(async () => {
  proxy = await new TcpProxy(brokerTarget()).up();
  vhost = await createVirtualHost('identity');
  connection = await connect(vhost.url());
  await declareAsBefore();
  h = await Harness.create();
  relay = new OutboxRelay(h.context.db, vhost.url(proxy.port), systemClock);
  relay.start();
});
afterAll(async () => {
  await relay.stop();
  await h.close();
  await connection.close();
  await vhost.remove();
  await proxy.down();
});

const published = () =>
  vi.waitUntil(
    async () => (await h.rows('SELECT id FROM outbox WHERE published_at IS NULL')).length === 0,
    { timeout: 20_000, interval: 100 },
  );

/** Takes everything out of a queue. Complaint-service has never run on this broker. */
async function take(queue: string) {
  const channel = await connection.createChannel();
  const events = [];
  for (;;) {
    const message = await channel.get(queue, { noAck: true });
    if (!message) break;
    events.push(parseEvent(JSON.parse(message.content.toString())));
  }
  await channel.close();
  return events;
}

const block = async (staffId: string) => {
  const admin = await h.signedIn(await h.staff('PORTAL_ADMIN'));
  await admin.post(`/staff/accounts/${staffId}/block`, {}, 200);
};

test('AC-47 STF-06 T-6: a block waits for a complaint-service that does not read it yet', async () => {
  const { id: staffId } = await h.staff('EXECUTOR');
  await block(staffId);
  await published();
  expect(await take('complaint.staff')).toMatchObject([
    { type: 'staff.access-changed.v1', data: { staffId, revision: 2, active: false } },
  ]);
  // Nothing reaches the queues that the previous complaint-service reads, nor a dead-letter queue.
  for (const queue of ['complaint.accounts', 'complaint.media']) {
    for (const name of [queue, `${queue}.dlq`]) expect(await take(name), name).toEqual([]);
  }
  expect(await take('complaint.staff.dlq')).toEqual([]);
});

test('S9 invariant 6: with RabbitMQ stopped the block succeeds and arrives once', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  const { id: staffId } = await h.staff('EXECUTOR');
  await proxy.down();
  await block(staffId);
  await proxy.up();
  await published();
  // A second publication would come within the next runs of the relay.
  await new Promise((resolve) => setTimeout(resolve, 1_500));
  expect(await take('complaint.staff')).toMatchObject([{ data: { staffId, active: false } }]);
  vi.restoreAllMocks();
});
