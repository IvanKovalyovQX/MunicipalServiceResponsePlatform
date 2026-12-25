import { randomUUID } from 'node:crypto';
import { HttpFaultProxy } from '@msrp/test-kit';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import type { ChildService } from '../child.ts';
import { content, Harness, resident } from '../harness.ts';

let h: Harness;
let service: ChildService;
let media: HttpFaultProxy;
beforeAll(async () => {
  h = await Harness.create();
  media = await new HttpFaultProxy(h.mediaService.url).up();
  service = await h.child({ mediaUrl: media.url });
});
afterAll(async () => {
  await h.end();
  await media.down();
});

/** Killed while its request to attach is on the way, which then never arrives. */
async function killedBeforeAttach() {
  const r1 = resident();
  const photo = await h.photo(r1);
  const [key, body] = [randomUUID(), content([photo])];
  const gate = media.holdRequest('/internal/media/attachments');
  const sent = service.submit(r1, body, key).catch(() => null);
  await gate.arrived();
  await service.end('SIGKILL');
  gate.discard();
  expect(await sent).toBeNull();
  expect(await h.unfinished()).toHaveLength(1);
  await service.start();
  return { r1, photo, key, body };
}

test('AC-17 CMP-09: after the crash a repeat saves the complaint', async () => {
  const { r1, photo, key, body } = await killedBeforeAttach();
  const [attempt] = await h.unfinished();
  const { status, body: complaint } = await service.repeat(r1, body, key);
  expect([status, complaint.id]).toEqual([201, attempt?.complaint_id]);
  expect(await h.mediaRow(photo)).toMatchObject({ complaint_id: complaint.id, expires_at: null });
  expect(await h.unfinished()).toEqual([]);
});

test('AC-17 CMP-09: without a repeat nothing of the attempt is left', async () => {
  const { r1, photo } = await killedBeforeAttach();
  await vi.waitUntil(async () => (await h.unfinished()).length === 0, {
    ...{ timeout: 40_000, interval: 200 },
  });
  expect(await h.rows('SELECT 1 FROM complaint_media WHERE media_id = $1', [photo])).toEqual([]);
  expect(await h.rows('SELECT 1 FROM complaint WHERE author_id = $1', [r1.accountId])).toEqual([]);
  const list = await h.mediaService.as<{ items: { id: string }[] }>(r1, 'GET', '');
  expect(list.body.items.map(({ id }) => id)).toEqual([photo]);
});
