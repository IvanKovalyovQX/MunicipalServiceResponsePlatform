import { NOTIFICATION_QUEUE, parseEvent } from '@msrp/contracts/events';
import { systemClock } from '@msrp/service-kit';
import { brokerTarget, createVirtualHost, TcpProxy, type VirtualHost } from '@msrp/test-kit';
import { connect, type ChannelModel } from 'amqplib';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { OutboxRelay } from '../../src/infrastructure/outbox-relay.ts';
import { CITY_A, Harness, newAddress, PASSWORD, STAFF_PASSWORD, unitOf } from './harness.ts';

const redisUrl = new URL(process.env.REDIS_URL ?? '');
const redisTarget = { host: redisUrl.hostname, port: Number(redisUrl.port || 6379) };
let h: Harness;
let redisProxy: TcpProxy;
let brokerProxy: TcpProxy;
let vhost: VirtualHost;
let relay: OutboxRelay;
let connection: ChannelModel;
/** Everything the service prints. Captured before it starts, because it keeps `console.log`. */
const written: string[] = [];
beforeAll(async () => {
  for (const method of ['log', 'error', 'warn', 'info'] as const) {
    vi.spyOn(console, method).mockImplementation((...parts: unknown[]) => {
      written.push(parts.map(String).join(' '));
    });
  }
  redisProxy = await new TcpProxy(redisTarget).up();
  brokerProxy = await new TcpProxy(brokerTarget()).up();
  vhost = await createVirtualHost('identity');
  connection = await connect(vhost.url());
  const proxied = new URL(redisUrl);
  proxied.host = `127.0.0.1:${redisProxy.port}`;
  h = await Harness.create({ redisUrl: proxied.href });
  await vi.waitUntil(() => h.redis.isReady, { timeout: 5_000 });
  relay = new OutboxRelay(h.context.db, vhost.url(brokerProxy.port), systemClock);
  relay.start();
});
afterAll(async () => {
  await relay.stop();
  await h.close();
  await connection.close();
  await vhost.remove();
  await Promise.all([redisProxy.down(), brokerProxy.down()]);
});

const unpublished = async () =>
  (await h.rows('SELECT id FROM outbox WHERE published_at IS NULL')).length;
const published = () => vi.waitUntil(async () => (await unpublished()) === 0, { timeout: 20_000 });

async function takeMessages(): Promise<string[]> {
  const channel = await connection.createChannel();
  const taken: string[] = [];
  for (;;) {
    const message = await channel.get(NOTIFICATION_QUEUE.name, { noAck: true });
    if (!message) break;
    taken.push(JSON.stringify([message.content.toString(), message.properties, message.fields]));
  }
  await channel.close();
  return taken;
}

test('AC-NFR-11: without Redis sessions work and sign-in answers 503', async () => {
  const email = await h.resident();
  const browser = h.browser();
  await browser.post('/auth/login', { email, password: PASSWORD }, 200);
  await redisProxy.down();
  await browser.get('/me', 200);
  expect((await fetch(`${h.url}/health/ready`)).status).toBe(200);
  const refused = await h.browser().post('/auth/login', { email, password: PASSWORD });
  expect([refused.status, refused.body.code]).toEqual([503, 'SERVICE_UNAVAILABLE']);
  const fresh = { email: newAddress(), password: PASSWORD, locale: 'uk' };
  await h.browser().post('/auth/register', fresh, 503);
  expect(await h.rows(`SELECT 1 FROM citizen WHERE email = '${fresh.email}'`)).toEqual([]);
  await redisProxy.up();
  await vi.waitUntil(() => h.redis.isReady, { timeout: 10_000 });
  await h.browser().post('/auth/login', { email, password: PASSWORD }, 200);
});

test('AC-75 NOT-07: events wait while RabbitMQ is down and arrive once', async () => {
  await published();
  await takeMessages();
  await brokerProxy.down();
  const email = newAddress();
  await h.browser().post('/auth/register', { email, password: PASSWORD, locale: 'uk' }, 202);
  const token = await h.linkToken();
  await h.browser().post('/auth/email/confirm', { token, password: PASSWORD }, 200);
  await h.browser().post('/auth/login', { email, password: PASSWORD }, 200);
  await new Promise((resolve) => setTimeout(resolve, 1_500));
  expect(await unpublished()).toBe(1);
  await brokerProxy.up();
  await published();
  await new Promise((resolve) => setTimeout(resolve, 1_500));
  const messages = await takeMessages();
  expect(messages).toHaveLength(1);
  const [content] = JSON.parse(messages[0] ?? '[]') as [string];
  expect(parseEvent(JSON.parse(content)).type).toBe('identity.email-requested.v1');
});

test('AC-NFR-13 AUTH-03: no address, password or token is written anywhere else', async () => {
  const email = 'leak-check@example.test';
  const secrets: string[] = [email, 'leak-check', PASSWORD, STAFF_PASSWORD, 'wrong-password-1'];
  await h.resident(email);
  await h.browser().post('/auth/login', { email, password: 'wrong-password-1' }, 401);
  await h.browser().post('/auth/password/forgot', { email }, 202);
  secrets.push(await h.linkToken());
  const request = {
    name: 'Leak Check',
    email,
    cityId: CITY_A.city.id,
    role: 'EXECUTOR',
    unitIds: [unitOf(CITY_A).id],
    locale: 'uk',
  };
  await h.browser().post('/staff/access-requests', request, 202);
  const admin = await h.staff('PORTAL_ADMIN');
  const browser = await h.signedIn(admin);
  const { id } = await h.pendingRequest(browser, email);
  await browser.post(`/staff/access-requests/${id}/decision`, { decision: 'APPROVE' }, 200);
  secrets.push(admin.email, admin.secret, browser.cookies.get('__Host-msrp_staff') ?? '-');
  await published();
  const keys = await h.redis.keys(`${h.redisPrefix}:*`);
  const values = await Promise.all(keys.map((key) => h.redis.get(key)));
  const places = {
    console: written.join('\n'),
    queue: (await takeMessages()).join('\n'),
    outbox: JSON.stringify(await h.rows('SELECT * FROM outbox')),
    redis: JSON.stringify([keys, values]),
  };
  for (const [place, text] of Object.entries(places)) {
    expect(text.length, `${place} was searched`).toBeGreaterThan(50);
    for (const secret of secrets) expect(text.includes(secret), place).toBe(false);
  }
});
