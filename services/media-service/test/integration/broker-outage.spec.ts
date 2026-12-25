import { brokerTarget, TcpProxy } from '@msrp/test-kit';
import { connect } from 'amqplib';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { photo } from './files.ts';
import { Harness, resident, type Instance } from './harness.ts';

let h: Harness;
let service: Instance;
let proxy: TcpProxy;
beforeAll(async () => {
  h = await Harness.create();
  proxy = await new TcpProxy(brokerTarget()).up();
  service = await h.running({ settings: { rabbitUrl: h.vhost.url(proxy.port) } });
});
afterAll(async () => {
  await h.close();
  await proxy.down();
});

test('AC-43 invariant 6 NFR-06: processing goes on without the broker, events come later', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  const broker = await connect(h.vhost.url());
  const channel = await broker.createChannel();
  await channel.assertExchange('msrp.events', 'topic', { durable: true });
  await channel.assertQueue('observer');
  await channel.bindQueue('observer', 'msrp.events', 'media.#');
  await proxy.down();

  const actor = resident();
  const good = await service.upload(actor, 'PHOTO', await photo('png'));
  const bad = await service.upload(actor, 'PHOTO', Buffer.from('just a text'));
  const statusOf = async (id: string) => (await service.get(actor, id)).body.status;
  await vi.waitUntil(async () => (await statusOf(good)) === 'READY', { timeout: 30_000 });
  await vi.waitUntil(async () => (await statusOf(bad)) === 'FAILED', { timeout: 30_000 });
  expect((await channel.checkQueue('observer')).messageCount).toBe(0);

  await proxy.up();
  await vi.waitUntil(async () => (await channel.checkQueue('observer')).messageCount >= 2, {
    ...{ timeout: 60_000, interval: 200 },
  });
  const seen = [];
  for (;;) {
    const message = await channel.get('observer', { noAck: true });
    if (!message) break;
    seen.push(JSON.parse(message.content.toString()) as { type: string; data: object });
  }
  expect(seen.map(({ type, data }) => ({ type, data }))).toEqual(
    expect.arrayContaining([
      { type: 'media.ready.v1', data: { mediaId: good } },
      { type: 'media.failed.v1', data: { mediaId: bad, reason: 'UNSUPPORTED_FORMAT' } },
    ]),
  );
  expect(seen).toHaveLength(2);
  await broker.close();
  vi.restoreAllMocks();
});
