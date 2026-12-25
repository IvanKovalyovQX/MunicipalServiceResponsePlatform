import { existsSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { ChildService } from './child.ts';
import { photo, video } from './files.ts';
import { Harness, resident } from './harness.ts';
import { docker } from './own-scanner.ts';

let h: Harness;
let service: ChildService;
let film: Buffer;
beforeAll(async () => {
  h = await Harness.create();
  service = new ChildService(h.settingsWith({ settings: { leaseSeconds: 3 } }), h.clock);
  film = await video({ name: 'crash.mp4', width: 1920, height: 1080, seconds: 15, rate: 30 });
  await service.start();
});
afterAll(async () => {
  await service.dispose();
  await h.close();
});
const LONG = { timeout: 60_000, interval: 200 };
const jobs = () => docker('ps', '-aq', '--filter', `label=msrp.media.job=${service.settings.port}`);
const statusOf = async (actor: ReturnType<typeof resident>, id: string) =>
  (await service.get(actor, id)).body.status;
/** The conversion is under way, not only claimed. */
const isConverting = async (id: string, attempt: number) =>
  (await h.row<{ attempts: number }>(id)).attempts === attempt && (await jobs()) !== '';
async function expectNothingLeft() {
  await vi.waitUntil(async () => (await jobs()) === '', LONG);
  const folder = join(tmpdir(), `msrp-media-${service.settings.port}`);
  expect(existsSync(folder) ? readdirSync(folder) : []).toEqual([]);
}
const eventsOf = async (id: string) =>
  (await h.events()).filter(({ payload }) => JSON.stringify(payload).includes(id));

test('AC-39 DF-14: a killed service finishes the file after its next start', async () => {
  const actor = resident();
  const id = await service.upload(actor, 'VIDEO', film);
  await vi.waitUntil(() => isConverting(id, 1), LONG);
  await service.end('SIGKILL');
  expect(await jobs()).not.toBe('');
  await service.start();
  await vi.waitUntil(async () => (await statusOf(actor, id)) === 'READY', LONG);
  await vi.waitUntil(async () => (await h.objectsOf(id)).length === 2, LONG);
  expect(await h.objectsOf(id)).toEqual([`${id}/2/file`, `${id}/2/preview`]);
  expect(await eventsOf(id)).toMatchObject([{ type: 'media.ready.v1' }]);
  await expectNothingLeft();
});

test('AC-40 DF-05: three kills end the file, and nothing else', async () => {
  const actor = resident();
  const id = await service.upload(actor, 'VIDEO', film);
  for (const attempt of [1, 2, 3]) {
    await vi.waitUntil(() => isConverting(id, attempt), LONG);
    await service.end('SIGKILL');
    await service.start();
  }
  await vi.waitUntil(async () => (await statusOf(actor, id)) === 'FAILED', LONG);
  expect((await service.get(actor, id)).body.reason).toBe('PROCESSING_FAILED');
  await vi.waitUntil(async () => (await h.objectsOf(id)).length === 0, LONG);
  expect(await eventsOf(id)).toMatchObject([{ type: 'media.failed.v1' }]);
  const next = await service.upload(actor, 'PHOTO', await photo('png'));
  await vi.waitUntil(async () => (await statusOf(actor, next)) === 'READY', LONG);
  await expectNothingLeft();
});

test('DF-14: an ordinary stop gives the attempt back and leaves nothing running', async () => {
  const actor = resident();
  const id = await service.upload(actor, 'VIDEO', film);
  await vi.waitUntil(() => isConverting(id, 1), LONG);
  await service.end('SIGTERM');
  expect(await h.row(id)).toMatchObject({ status: 'PROCESSING', attempts: 0, lease_token: null });
  await expectNothingLeft();
  await service.start();
  await vi.waitUntil(async () => (await statusOf(actor, id)) === 'READY', LONG);
  expect(await h.row(id)).toMatchObject({ attempts: 1 });
});
