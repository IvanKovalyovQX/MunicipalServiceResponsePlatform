import { brokerTarget, TcpProxy } from '@msrp/test-kit';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import type { ChildService } from '../child.ts';
import { event, Harness, resident } from '../harness.ts';

let h: Harness;
let service: ChildService;
let broker: TcpProxy;
beforeAll(async () => {
  h = await Harness.create();
  broker = await new TcpProxy(brokerTarget()).up();
  service = await h.child({ rabbitUrl: h.media.vhost.url(broker.port) });
});
afterAll(async () => {
  await h.end();
  await broker.down();
});

test.each<[string, () => Promise<unknown>, () => Promise<unknown>]>([
  ['the service was stopped', () => service.end('SIGTERM'), () => service.start()],
  ['the broker was not reachable', () => broker.down(), () => broker.up()],
])('AC-53 PRV-07, invariant 6: deleted while %s', async (_name, stop, start) => {
  const r1 = resident();
  const id = await h.complaint(service, r1);
  await stop();
  const deleted = event('citizen.deleted.v1', { citizenId: r1.accountId });
  await h.publish(deleted);
  await start();
  await vi.waitUntil(() => h.isProcessed(deleted.eventId), { timeout: 60_000, interval: 100 });
  expect(await h.placesOf(r1)).toEqual([]);

  const row = () => h.rows('SELECT * FROM complaint WHERE id = $1', [id]);
  const before = await row();
  await h.publish(deleted);
  const later = event('citizen.deleted.v1', { citizenId: resident().accountId });
  await h.publish(later);
  await vi.waitUntil(() => h.isProcessed(later.eventId), { timeout: 10_000 });
  expect(await row()).toEqual(before);
  expect(await h.waiting('complaint.accounts.dlq')).toBe(0);
});
