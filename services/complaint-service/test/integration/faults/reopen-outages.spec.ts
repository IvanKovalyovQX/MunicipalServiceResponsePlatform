import { EVENT_EXCHANGE } from '@msrp/contracts/events';
import { brokerTarget, HttpFaultProxy, TcpProxy } from '@msrp/test-kit';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { Harness, problem, type Instance } from '../harness.ts';
import { Prepared } from '../prepared.ts';

let h: Harness;
let service: Instance;
let given: Prepared;
let catalog: HttpFaultProxy;
let broker: TcpProxy;
beforeAll(async () => {
  h = await Harness.create();
  catalog = await new HttpFaultProxy(h.catalog.url).up();
  broker = await new TcpProxy(brokerTarget()).up();
  const rabbitUrl = h.media.vhost.url(broker.port);
  service = await h.running({ catalogUrl: catalog.url, rabbitUrl });
  given = new Prepared(h, service);
});
afterAll(async () => {
  await h.end();
  await Promise.all([catalog.down(), broker.down()]);
});

const outages: [string, () => unknown, () => unknown][] = [
  ['catalog-service is stopped', () => catalog.down(), () => catalog.up()],
  [
    'catalog-service answers after ten seconds',
    () => catalog.delayRequest('', 10_000),
    () => catalog.clear(),
  ],
  // As catalog-service answers when a setting of the city is missing.
  ['the setting is deleted', () => (h.catalog.status = 503), () => (h.catalog.status = 200)],
];
test.each(outages)('AC-28 NFR-06 invariant 9: %s: 502 in time', async (_name, begin, end) => {
  const { id, author } = await given.c();
  const before = await h.trace(id);
  await begin();
  catalog.calls.length = 0;
  const startedAt = performance.now();
  const reply = await h.reopen(service, author, id);
  expect(performance.now() - startedAt).toBeLessThan(5_000);
  await end();
  expect([reply.status, problem(reply).code]).toEqual([502, 'UPSTREAM_UNAVAILABLE']);
  expect(await h.trace(id)).toEqual(before);
  expect((await h.reopen(service, author, id)).status).toBe(200);
});

test('AC-28 NFR-06: without the broker reopening works, and its event follows once', async () => {
  const { id, author } = await given.c();
  const isTold = async () =>
    (await h.rows('SELECT 1 FROM outbox WHERE published_at IS NULL')).length === 0;
  await vi.waitUntil(isTold, { timeout: 20_000 });
  const channel = await h.channel();
  const { queue } = await channel.assertQueue('', { exclusive: true });
  await channel.bindQueue(queue, EVENT_EXCHANGE, 'complaint.reopened.v1');
  await broker.down();
  expect((await h.reopen(service, author, id)).status).toBe(200);
  expect(await isTold()).toBe(false);
  expect(await channel.get(queue)).toBe(false);
  await broker.up();
  const message = await vi.waitUntil(async () => (await channel.get(queue)) || null, {
    ...{ timeout: 40_000, interval: 100 },
  });
  const { data } = JSON.parse(message.content.toString()) as { data: { complaintId: string } };
  expect(data.complaintId).toBe(id);
  await vi.waitUntil(isTold, { timeout: 20_000 });
  expect(await channel.get(queue)).toBe(false);
});
