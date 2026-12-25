import { parseEvent } from '@msrp/contracts/events';
import { connect, type ChannelModel } from 'amqplib';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { photo } from './files.ts';
import { Harness, resident, type Instance } from './harness.ts';

let h: Harness;
let service: Instance;
let broker: ChannelModel;
beforeAll(async () => {
  h = await Harness.create();
  service = await h.running();
  broker = await connect(h.vhost.url());
});
afterAll(async () => {
  await broker.close();
  await h.close();
});

test('AC-47 STF-06: results wait for a complaint-service that never ran', async () => {
  const actor = resident();
  const good = await service.upload(actor, 'PHOTO', await photo('png'));
  const bad = await service.upload(actor, 'PHOTO', Buffer.from('just a text'));
  const channel = await broker.createChannel();
  const waiting = async () => (await channel.checkQueue('complaint.media')).messageCount;
  await vi.waitUntil(async () => (await waiting()) >= 2, { timeout: 30_000, interval: 200 });

  const events = [];
  for (;;) {
    const message = await channel.get('complaint.media', { noAck: true });
    if (!message) break;
    events.push(parseEvent(JSON.parse(message.content.toString())));
  }
  expect(events.map(({ type, data }) => ({ type, data }))).toEqual(
    expect.arrayContaining([
      { type: 'media.ready.v1', data: { mediaId: good } },
      { type: 'media.failed.v1', data: { mediaId: bad, reason: 'UNSUPPORTED_FORMAT' } },
    ]),
  );
  expect(events).toHaveLength(2);
  expect((await channel.checkQueue('complaint.media.dlq')).messageCount).toBe(0);
});
