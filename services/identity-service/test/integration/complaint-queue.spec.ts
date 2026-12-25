import { parseEvent } from '@msrp/contracts/events';
import { systemClock } from '@msrp/service-kit';
import { brokerTarget, createVirtualHost, TcpProxy, type VirtualHost } from '@msrp/test-kit';
import { connect, type ChannelModel } from 'amqplib';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { OutboxRelay } from '../../src/infrastructure/outbox-relay.ts';
import { Harness, PASSWORD } from './harness.ts';

let h: Harness;
let proxy: TcpProxy;
let vhost: VirtualHost;
let relay: OutboxRelay;
let connection: ChannelModel;

/** What the release before complaint-service declared for media-service, written out. */
async function declareAsBefore(): Promise<void> {
  const channel = await connection.createChannel();
  const quorum = { 'x-queue-type': 'quorum', 'x-delivery-limit': -1 };
  await channel.assertExchange('msrp.events', 'topic', { durable: true });
  await channel.assertQueue('media.events.dlq', { durable: true, arguments: quorum });
  await channel.assertQueue('media.events', {
    durable: true,
    arguments: {
      ...quorum,
      'x-dead-letter-exchange': '',
      'x-dead-letter-routing-key': 'media.events.dlq',
    },
  });
  await channel.bindQueue('media.events', 'msrp.events', 'citizen.deleted.v1');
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

async function deleteAccount(): Promise<string> {
  const email = await h.resident();
  const browser = h.browser();
  await browser.post('/auth/login', { email, password: PASSWORD }, 200);
  const { id } = (await browser.get('/me', 200)).body as { id: string };
  await browser.call('DELETE', '/me', undefined, 204);
  return id;
}

test('AC-47 PRV-07: a deletion waits for a complaint-service that never ran', async () => {
  const id = await deleteAccount();
  await published();
  const deletion = { type: 'citizen.deleted.v1', data: { citizenId: id } };
  // Nothing but deletions: no email request ever comes here.
  expect(await take('complaint.accounts')).toMatchObject([deletion]);
  expect(await take('media.events')).toMatchObject([deletion]);
  // AC-10 of stage1-emails: nor has the notification-service that reads this queue.
  expect(await take('notification.accounts')).toMatchObject([deletion]);
});

test('AC-53 PRV-07 invariant 6: with RabbitMQ stopped the deletion succeeds and arrives once', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  await proxy.down();
  const id = await deleteAccount();
  await proxy.up();
  await published();
  // A second publication would come within the next runs of the relay.
  await new Promise((resolve) => setTimeout(resolve, 1_500));
  expect(await take('complaint.accounts')).toMatchObject([
    { type: 'citizen.deleted.v1', data: { citizenId: id } },
  ]);
  vi.restoreAllMocks();
});
