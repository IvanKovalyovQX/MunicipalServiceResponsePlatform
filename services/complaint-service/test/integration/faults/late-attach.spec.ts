import { HttpFaultProxy } from '@msrp/test-kit';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { content, Harness, resident, type Instance } from '../harness.ts';

const RELEASE = '/internal/media/releases';
let h: Harness;
let service: Instance;
let media: HttpFaultProxy;
beforeAll(async () => {
  h = await Harness.create();
  media = await new HttpFaultProxy(h.mediaService.url).up();
  service = await h.running({ mediaUrl: media.url });
});
afterAll(async () => {
  await h.end();
  await media.down();
});

test('AC-19 CMP-09: files attached after the first release are released by the second', async () => {
  const r1 = resident();
  const photo = await h.photo(r1);
  const gate = media.holdRequest('/internal/media/attachments');
  const { status } = await service.submit(r1, content([photo]));
  expect(status).toBe(502);
  await gate.arrived();
  const waiting = { timeout: 30_000, interval: 50 };
  await vi.waitUntil(() => media.callsTo(RELEASE).length === 1, waiting);
  // Only now it arrives, although nobody waits for its answer any more.
  gate.release();
  await vi.waitUntil(async () => (await h.mediaRow(photo)).complaint_id !== null, waiting);
  expect(await h.unfinished()).toMatchObject([{ state: 'RELEASED' }]);

  await vi.waitUntil(async () => (await h.unfinished()).length === 0, waiting);
  expect(media.callsTo(RELEASE)).toHaveLength(2);
  expect(await h.mediaRow(photo)).toMatchObject({ complaint_id: null, purpose: null });
  expect(await h.count('complaint')).toBe(0);
  expect(await h.count('complaint_media')).toBe(0);
});
