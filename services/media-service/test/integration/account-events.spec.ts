import { randomUUID } from 'node:crypto';
import { MEDIA_QUEUE } from '@msrp/contracts/events';
import { connect, type Channel, type ChannelModel } from 'amqplib';
import { afterAll, afterEach, beforeAll, expect, test, vi } from 'vitest';
import { photo } from './files.ts';
import { Harness, MINUTE, problem, resident, type Instance } from './harness.ts';

let h: Harness;
let service: Instance;
let broker: ChannelModel;
let channel: Channel;
beforeAll(async () => {
  h = await Harness.create();
  service = await h.instance();
  service.service.consumer.start();
  broker = await connect(h.settings.rabbitUrl);
  channel = await broker.createChannel();
  await vi.waitUntil(async () => (await consumers()) === 1, { timeout: 15_000, interval: 200 });
});
afterAll(async () => {
  await broker.close();
  await service.service.consumer.stop();
  await h.close();
});
afterEach(() => vi.restoreAllMocks());

/** Asking for a queue that is not there closes the channel, so each question has its own. */
async function consumers(): Promise<number> {
  const own = await broker.createChannel();
  own.on('error', () => undefined);
  try {
    return (await own.checkQueue(MEDIA_QUEUE.name)).consumerCount;
  } catch {
    return 0;
  }
}
const deleted = (citizenId: string, eventId = randomUUID()) => ({
  ...{ eventId, type: 'citizen.deleted.v1', occurredAt: new Date().toISOString() },
  ...{ correlationId: randomUUID(), data: { citizenId } },
});
const publish = (event: object) =>
  channel.publish('msrp.events', 'citizen.deleted.v1', Buffer.from(JSON.stringify(event)));
const isProcessed = async (eventId: string) =>
  (await h.rows('SELECT 1 FROM processed_event WHERE event_id = $1', [eventId])).length === 1;
const applied = (eventId: string) =>
  vi.waitUntil(() => isProcessed(eventId), { timeout: 15_000, interval: 100 });

test('AC-59 PRV-07 DF-09: a deleted account loses its files and its trace', async () => {
  const [actor, neighbour] = [resident(), resident()];
  const loose: string[] = [];
  for (const status of ['UPLOADING', 'PROCESSING', 'READY', 'FAILED'] as const) {
    loose.push(await h.seed(actor, { status }));
  }
  const ready = await h.seed(actor);
  const waiting = await service.upload(actor, 'PHOTO', await photo('png'));
  const complaintId = randomUUID();
  await service.attach(actor, [ready, waiting], complaintId);
  const removedBefore = await h.seed(actor);
  await service.remove(actor, removedBefore);
  const others = await h.seed(neighbour);
  const before = await h.row(others);

  const event = deleted(actor.accountId);
  publish(event);
  await applied(event.eventId);
  await vi.waitUntil(
    async () => (await Promise.all(loose.map(h.objectsOf))).every((keys) => keys.length === 0),
    { timeout: 10_000 },
  );
  await service.work('PHOTO');
  const { items } = (await service.links(complaintId, [ready, waiting])).body;
  expect(items.map(({ status, file }) => [status, !!file])).toEqual([
    ['READY', true],
    ['READY', true],
  ]);
  for (const facts of (await service.facts([ready, waiting])).body.items) {
    expect(facts).not.toHaveProperty('ownerId');
  }
  expect((await service.attach(actor, loose.slice(0, 1), complaintId)).status).toBe(404);
  // Nowhere, not only in the owner column (P6).
  for (const table of ['media', 'outbox', 'processed_event', 'erased_owner']) {
    const rows = await h.rows(`SELECT t::text AS text FROM ${table} t`);
    expect(JSON.stringify(rows)).not.toContain(actor.accountId);
  }
  const keys = [...(await h.objects('upload')), ...(await h.objects('result'))];
  expect(keys.join()).not.toContain(actor.accountId);
  expect(await h.row(others)).toEqual(before);
  expect(await h.objectsOf(others)).toHaveLength(2);
});

test('AC-61 D-05: repeated, empty and malformed events', async () => {
  const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  const actor = resident();
  const event = deleted(actor.accountId);
  publish(event);
  await applied(event.eventId);
  // An account cannot come back, so this file shows that the repeat is not applied again.
  const kept = await h.seed(actor);
  publish(event);
  const nobody = deleted(randomUUID());
  publish(nobody);
  await applied(nobody.eventId);
  expect(await h.row(kept)).toMatchObject({ deleted_at: null });

  publish({ ...deleted(actor.accountId), data: { citizenId: 'not an ID' } });
  const later = deleted(actor.accountId);
  publish(later);
  await applied(later.eventId);
  await vi.waitUntil(async () => (await channel.checkQueue('media.events.dlq')).messageCount === 1);
  expect((await channel.checkQueue(MEDIA_QUEUE.name)).messageCount).toBe(0);
  expect(errors.mock.calls.join()).toContain('event rejected');
  expect(errors.mock.calls.join()).not.toContain('not an ID');
  await vi.waitUntil(async () => (await h.objectsOf(kept)).length === 0);
});

test('AC-59 PRV-07: a request that is still under way when its account is deleted', async () => {
  const actor = resident();
  const event = deleted(actor.accountId);
  publish(event);
  await applied(event.eventId);
  // The permission of the gateway is valid for a minute, and the catalog may answer slowly.
  const late = await service.request(actor, 'PHOTO', 1000);
  expect([late.status, problem(late).code]).toEqual([401, 'UNAUTHENTICATED']);
  for (const { table_name: table } of await h.rows<{ table_name: string }>(
    `SELECT table_name FROM information_schema.tables WHERE table_schema = 'public'`,
  )) {
    const rows = await h.rows(`SELECT t::text AS text FROM ${table} t`);
    expect(JSON.stringify(rows)).not.toContain(actor.accountId);
  }
  expect((await service.request(resident(), 'PHOTO', 1000)).status).toBe(201);

  h.clock.shiftMs = 11 * MINUTE;
  await service.service.upkeep.sweep();
  h.clock.shiftMs = 0;
  expect(await h.rows('SELECT 1 FROM erased_owner')).toEqual([]);
});

test('AC-60 PRV-07: an account deleted while this service was away', async () => {
  await service.service.consumer.stop();
  await vi.waitUntil(async () => (await consumers()) === 0, { timeout: 10_000 });
  const actor = resident();
  const id = await h.seed(actor);
  const event = deleted(actor.accountId);
  publish(event);
  await vi.waitUntil(async () => (await channel.checkQueue(MEDIA_QUEUE.name)).messageCount === 1);
  expect(await h.row(id)).toMatchObject({ deleted_at: null });

  const restarted = await h.instance();
  restarted.service.consumer.start();
  await applied(event.eventId);
  expect(await h.row(id)).toMatchObject({ owner_id: null, file_key: null });
  await vi.waitUntil(async () => (await h.objectsOf(id)).length === 0);
  await restarted.service.consumer.stop();
});
