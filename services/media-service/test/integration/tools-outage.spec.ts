import { randomBytes } from 'node:crypto';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { photo, video } from './files.ts';
import { Harness, resident } from './harness.ts';
import { docker } from './own-scanner.ts';

let h: Harness;
beforeEach(async () => {
  h = await Harness.create();
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(async () => {
  vi.restoreAllMocks();
  await h.close();
});

test('AC-37 DF-14: files wait for the tools and lose no attempt', async () => {
  const missing = `msrp-media-tools-test:${randomBytes(6).toString('hex')}`;
  const service = await h.running({ settings: { toolsImage: missing } });
  const actor = resident();
  const id = await service.upload(actor, 'PHOTO', await photo('png'));
  await new Promise((resolve) => setTimeout(resolve, 6_000));
  const row = await h.row<{ status: string; attempts: number }>(id);
  expect(row.status).toBe('PROCESSING');
  expect(row.attempts).toBeLessThanOrEqual(1);
  await docker('tag', h.settings.toolsImage, missing);
  try {
    await vi.waitUntil(async () => (await service.get(actor, id)).body.status === 'READY', {
      timeout: 30_000,
    });
  } finally {
    await docker('rmi', missing);
  }
  expect(await h.row(id)).toMatchObject({ attempts: 1 });
});

test('AC-41 DF-14: a video that takes too long fails, and its container is gone', async () => {
  const service = await h.running({ settings: { timeoutSeconds: { PHOTO: 60, VIDEO: 1 } } });
  const actor = resident();
  const long = await video({ name: 'long.mp4', width: 1920, height: 1080, seconds: 60, rate: 30 });
  const film = await service.upload(actor, 'VIDEO', long);
  const picture = await service.upload(actor, 'PHOTO', await photo('png'));
  const statusOf = async (id: string) => (await service.get(actor, id)).body;
  await vi.waitUntil(async () => (await statusOf(film)).status === 'FAILED', { timeout: 60_000 });
  expect((await statusOf(film)).reason).toBe('PROCESSING_FAILED');
  expect(await h.row(film)).toMatchObject({ attempts: 3 });
  expect((await statusOf(picture)).status).toBe('READY');
  const label = `label=msrp.media.job=${service.settings.port}`;
  await vi.waitUntil(async () => (await docker('ps', '-aq', '--filter', label)) === '');
  expect(await h.objectsOf(film)).toEqual([]);
});
