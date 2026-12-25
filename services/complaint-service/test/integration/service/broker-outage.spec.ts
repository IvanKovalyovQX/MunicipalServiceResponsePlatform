import { NOTIFICATION_COMPLAINTS_QUEUE } from '@msrp/contracts/events';
import { brokerTarget, TcpProxy } from '@msrp/test-kit';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { content, Harness, resident, type Instance } from '../harness.ts';

let h: Harness;
let service: Instance;
let broker: TcpProxy;
beforeAll(async () => {
  h = await Harness.create();
  broker = await new TcpProxy(brokerTarget()).up();
  service = await h.running({ rabbitUrl: h.media.vhost.url(broker.port) });
});
afterAll(async () => {
  await h.end();
  await broker.down();
});

test('AC-13 NFR-06, invariant 6: without the broker a complaint is saved, its event comes later', async () => {
  const channel = await h.channel();
  await channel.assertExchange('msrp.events', 'topic', { durable: true });
  await channel.assertQueue('observer');
  await channel.bindQueue('observer', 'msrp.events', 'complaint.#');
  await broker.down();
  const r1 = resident();
  const startedAt = performance.now();
  const { status, body } = await service.submit(r1, content([await h.photo(r1)]));
  expect(status).toBe(201);
  expect(performance.now() - startedAt).toBeLessThan(2_000);
  expect(await h.waiting('observer')).toBe(0);
  await broker.up();
  await vi.waitUntil(async () => (await h.waiting('observer')) > 0, {
    ...{ timeout: 40_000, interval: 100 },
  });
  // Time for a second one, which must not come.
  await new Promise((resolve) => setTimeout(resolve, 1_200));
  expect(await h.waiting('observer')).toBe(1);
  const message = await channel.get('observer', { noAck: true });
  const event = JSON.parse(message ? message.content.toString() : '{}') as object;
  expect(event).toMatchObject({ type: 'complaint.created.v1', data: { complaintId: body.id } });
  // AC-07 AC-10 of stage1-emails: a notification-service that never ran finds its event waiting.
  const { name, deadLetterName } = NOTIFICATION_COMPLAINTS_QUEUE;
  const email = await channel.get(name, { noAck: true });
  expect(JSON.parse(email ? email.content.toString() : '{}')).toEqual(event);
  expect(await h.waiting(name)).toBe(0);
  expect(await h.waiting(deadLetterName)).toBe(0);
});
