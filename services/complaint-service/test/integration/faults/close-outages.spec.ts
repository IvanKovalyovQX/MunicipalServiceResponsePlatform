import { EVENT_EXCHANGE } from '@msrp/contracts/events';
import { brokerTarget, HttpFaultProxy, TcpProxy } from '@msrp/test-kit';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { Harness, staff, type Instance } from '../harness.ts';

let h: Harness;
let service: Instance;
let media: HttpFaultProxy;
let catalog: HttpFaultProxy;
let broker: TcpProxy;
const ex1 = staff();
beforeAll(async () => {
  h = await Harness.create();
  media = await new HttpFaultProxy(h.mediaService.url).up();
  catalog = await new HttpFaultProxy(h.catalog.url).up();
  broker = await new TcpProxy(brokerTarget()).up();
  const rabbitUrl = h.media.vhost.url(broker.port);
  service = await h.running({ mediaUrl: media.url, catalogUrl: catalog.url, rabbitUrl });
});
afterAll(async () => {
  await h.end();
  await Promise.all([media.down(), catalog.down(), broker.down()]);
});

async function prepared() {
  const id = await h.taken(service, ex1);
  const body = { version: 2, evidenceMediaIds: [await h.photo(ex1)] };
  return { id, close: () => service.act(ex1, id, 'close', body) };
}

const outages: [string, () => Promise<unknown>, () => Promise<unknown>][] = [
  ['catalog-service is stopped', () => catalog.down(), () => catalog.up()],
  ['media-service is stopped', () => media.down(), () => media.up()],
  [
    'media-service answers after ten seconds',
    () => Promise.resolve(media.delayRequest('', 10_000)),
    () => Promise.resolve(media.clear()),
  ],
  [
    'media-service attaches too slowly',
    () => Promise.resolve(media.delayRequest('/internal/media/attachments', 3_000)),
    () => Promise.resolve(media.clear()),
  ],
];
test.each(outages)('AC-37 NFR-06: %s: 502 in time, and the repeat succeeds', async (...args) => {
  const [, begin, end] = args;
  const { id, close } = await prepared();
  const before = await h.trace(id);
  await begin();
  const startedAt = performance.now();
  const { status } = await close();
  expect(performance.now() - startedAt).toBeLessThan(5_000);
  await end();
  expect(status).toBe(502);
  expect(await h.trace(id)).toEqual(before);
  expect((await close()).status).toBe(200);
});

test('I3 spec 4.3: nothing is saved later than 4 s after the request', async () => {
  const { id, close } = await prepared();
  const before = await h.trace(id);
  // The request waits for the row first, and both groups of calls are nearly too slow.
  const row = await h.hold(id);
  media.delayRequest('', 1_400);
  const startedAt = performance.now();
  const sent = close();
  await row.waiting(1);
  await new Promise((resolve) => setTimeout(resolve, 1_500));
  await row.release();
  expect((await sent).status).toBe(502);
  expect(performance.now() - startedAt).toBeLessThan(5_000);
  media.clear();
  expect(await h.trace(id)).toEqual(before);
  expect((await close()).status).toBe(200);
});

test('I4: closings that wait for media-service leave the database to others', async () => {
  const all = [];
  for (let index = 0; index < 14; index++) all.push(await prepared());
  const gate = media.holdAnswer('/internal/media/attachments', 14);
  const sent = all.map(({ close }) => close());
  await gate.arrived(14, 1_400);
  const startedAt = performance.now();
  expect((await service.staffList(ex1)).status).toBe(200);
  expect(performance.now() - startedAt).toBeLessThan(500);
  gate.release();
  for (const { status } of await Promise.all(sent)) expect(status).toBe(200);
});

test('AC-37 NFR-06: without the broker closing works, and its event follows', async () => {
  const { id, close } = await prepared();
  // The closings before this one have been told.
  const isTold = async () =>
    (await h.rows('SELECT 1 FROM outbox WHERE published_at IS NULL')).length === 0;
  await vi.waitUntil(isTold, { timeout: 20_000 });
  const channel = await h.channel();
  const { queue } = await channel.assertQueue('', { exclusive: true });
  await channel.bindQueue(queue, EVENT_EXCHANGE, 'complaint.closed.v1');
  await broker.down();
  expect((await close()).status).toBe(200);
  expect(await channel.get(queue)).toBe(false);
  await broker.up();
  const message = await vi.waitUntil(async () => (await channel.get(queue)) || null, {
    ...{ timeout: 40_000, interval: 100 },
  });
  const event = JSON.parse(message.content.toString()) as { data: { complaintId: string } };
  expect(event.data.complaintId).toBe(id);
});
