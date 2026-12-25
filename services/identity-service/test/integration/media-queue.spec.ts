import { parseEvent } from '@msrp/contracts/events';
import { systemClock } from '@msrp/service-kit';
import { brokerTarget, createVirtualHost, TcpProxy, type VirtualHost } from '@msrp/test-kit';
import { connect, type ChannelModel } from 'amqplib';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { OutboxRelay } from '../../src/infrastructure/outbox-relay.ts';
import { CITY_A, Harness, newAddress, PASSWORD } from './harness.ts';

let h: Harness;
let proxy: TcpProxy;
let vhost: VirtualHost;
let relay: OutboxRelay;
let connection: ChannelModel;
const errors: string[] = [];

/** What the previous release declared, written out: other arguments would be refused by the broker. */
async function declareAsBefore(): Promise<void> {
  const channel = await connection.createChannel();
  const quorum = { 'x-queue-type': 'quorum', 'x-delivery-limit': -1 };
  await channel.assertExchange('msrp.events', 'topic', { durable: true });
  await channel.assertQueue('notification.events.dlq', { durable: true, arguments: quorum });
  await channel.assertQueue('notification.events', {
    durable: true,
    arguments: {
      ...quorum,
      'x-dead-letter-exchange': '',
      'x-dead-letter-routing-key': 'notification.events.dlq',
    },
  });
  for (const type of ['identity.email-requested.v1', 'staff.access-decided.v1']) {
    await channel.bindQueue('notification.events', 'msrp.events', type);
  }
  await channel.close();
}

beforeAll(async () => {
  vi.spyOn(console, 'error').mockImplementation((...parts: unknown[]) => {
    errors.push(parts.map(String).join(' '));
  });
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

const unpublished = () => h.rows('SELECT id FROM outbox WHERE published_at IS NULL');
const published = () =>
  vi.waitUntil(async () => (await unpublished()).length === 0, { timeout: 20_000, interval: 100 });

/** Takes everything out of a queue. Media-service has never run on this broker. */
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

test('AC-60 D-05: a deletion waits for a media-service that never ran', async () => {
  const id = await deleteAccount();
  await published();
  expect(await take('media.events')).toMatchObject([
    { type: 'citizen.deleted.v1', data: { citizenId: id } },
  ]);
  const others = await take('notification.events');
  expect(others.map(({ type }) => type)).not.toContain('citizen.deleted.v1');
  // The queue of the previous release was accepted as it is.
  expect(errors).toEqual([]);
});

test('AC-62 D-05: with RabbitMQ stopped everything succeeds and arrives once', async () => {
  const approver = await h.signedIn(await h.staff('PORTAL_ADMIN'));
  await published();
  await take('notification.events');
  await proxy.down();

  const register = { email: newAddress(), password: PASSWORD, locale: 'uk' };
  await h.browser().post('/auth/register', register, 202);
  const email = newAddress();
  const request = {
    name: 'Petro',
    email,
    cityId: CITY_A.city.id,
    role: 'CONTROLLER',
    locale: 'uk',
  };
  await h.browser().post('/staff/access-requests', request, 202);
  const pending = await h.pendingRequest(approver, email);
  await approver.post(`/staff/access-requests/${pending.id}/decision`, { decision: 'REJECT' }, 200);
  const id = await deleteAccount();
  const waiting = await unpublished();
  expect(waiting.length).toBeGreaterThanOrEqual(3);

  await proxy.up();
  await published();
  // A second publication would come within the next runs of the relay.
  await new Promise((resolve) => setTimeout(resolve, 1_500));
  const emails = await take('notification.events');
  const deletions = await take('media.events');
  expect(deletions).toMatchObject([{ type: 'citizen.deleted.v1', data: { citizenId: id } }]);
  expect(emails.filter(({ type }) => type === 'staff.access-decided.v1')).toHaveLength(1);
  const arrived = [...emails, ...deletions].map(({ eventId }) => eventId);
  expect(arrived.sort()).toEqual(waiting.map((row) => row.id as string).sort());
  for (const secret of [register.email, email, id]) expect(errors.join('\n')).not.toContain(secret);
});

test('AC-62: the relay stops while RabbitMQ is away', async () => {
  await proxy.down();
  const startedAt = performance.now();
  await relay.stop();
  expect(performance.now() - startedAt).toBeLessThan(6_000);
});
