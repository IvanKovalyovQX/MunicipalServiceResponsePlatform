import { HttpFaultProxy } from '@msrp/test-kit';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { content, event, Harness, resident, staff, type Instance } from '../harness.ts';

let h: Harness;
let service: Instance;
let media: HttpFaultProxy;
beforeAll(async () => {
  // Nothing listens there, so files stay in processing.
  h = await Harness.create({ settings: { scanner: { host: '127.0.0.1', port: 1 } } });
  media = await new HttpFaultProxy(h.mediaService.url).up();
  service = await h.running({ mediaUrl: media.url });
});
afterAll(async () => {
  await h.end();
  await media.down();
});

test('AC-45 CMP-02: a result that comes between attaching and saving is kept', async () => {
  const r1 = resident();
  const photo = await h.photo(r1, { status: 'PROCESSING' });
  const gate = media.holdAnswer('/internal/media/attachments');
  const sent = service.submit(r1, content([photo]));
  await gate.arrived();
  const ready = event('media.ready.v1', { mediaId: photo });
  await h.publish(ready, 'complaint.media');
  await vi.waitUntil(() => h.isProcessed(ready.eventId), { timeout: 1_400, interval: 10 });
  gate.release();
  const { status, body } = await sent;
  expect(status).toBe(201);
  // media-service itself said PROCESSING when it attached the file.
  expect(await h.filesOf(body.id)).toEqual([{ media_id: photo, status: 'READY', reason: null }]);
});

test('S5 LIF-06: a result that comes while a closing is being saved changes nothing', async () => {
  const ex1 = staff();
  const id = await h.taken(service, ex1);
  const photo = await h.photo(ex1);
  const gate = media.holdAnswer('/internal/media/attachments');
  const sent = service.act(ex1, id, 'close', { version: 2, evidenceMediaIds: [photo] });
  await gate.arrived();
  const ready = event('media.ready.v1', { mediaId: photo });
  await h.publish(ready, 'complaint.media');
  await vi.waitUntil(() => h.isProcessed(ready.eventId), { timeout: 1_400, interval: 10 });
  gate.release();
  expect((await sent).status).toBe(200);
  expect((await h.filesOf(id)).at(-1)).toEqual({ media_id: photo, status: 'READY', reason: null });
  expect((await service.page(id)).body.evidence).toHaveLength(1);
});
