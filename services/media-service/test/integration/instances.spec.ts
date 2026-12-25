import { existsSync } from 'node:fs';
import { mkdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { startMediaService } from '../../src/start.ts';
import { ChildService } from './child.ts';
import { photo, video } from './files.ts';
import { Harness, resident } from './harness.ts';
import { workOf } from './work-of.ts';

let h: Harness;
let one: ChildService;
let two: ChildService;
beforeAll(async () => {
  h = await Harness.create();
  const settings = { leaseSeconds: 3 };
  one = new ChildService(h.settingsWith({ settings }), h.clock);
  two = new ChildService(
    h.settingsWith({ settings: { ...settings, port: h.settings.port + 1 } }),
    h.clock,
  );
  await Promise.all([one.start(), two.start()]);
});
afterAll(async () => {
  await Promise.all([one.dispose(), two.dispose()]);
  await h.close();
});
const LONG = { timeout: 60_000, interval: 200 };
async function expectOnce(ids: string[]) {
  const events = (await h.events()).filter(({ payload }) =>
    ids.some((id) => JSON.stringify(payload).includes(id)),
  );
  expect(events.map(({ type }) => type)).toEqual(ids.map(() => 'media.ready.v1'));
  for (const id of ids) expect(await h.objectsOf(id)).toHaveLength(2);
}

test('AC-42 DF-14: two instances share ten photos without doing one twice', async () => {
  const actor = resident();
  const bytes = await photo('png');
  const ids = await Promise.all(
    Array.from({ length: 10 }, (_, index) => (index % 2 ? one : two).upload(actor, 'PHOTO', bytes)),
  );
  const states = () => Promise.all(ids.map((id) => h.row<{ status: string }>(id)));
  await vi.waitUntil(async () => (await states()).every(({ status }) => status === 'READY'), LONG);
  for (const row of await states()) expect(row).toMatchObject({ attempts: 1 });
  await vi.waitUntil(async () => (await h.objects('upload')).length === 0, LONG);
  await expectOnce(ids);
});

test('AC-42: an instance that comes back after its lease cannot change the result', async () => {
  const actor = resident();
  const film = await video({
    name: 'paused.mp4',
    width: 1920,
    height: 1080,
    seconds: 15,
    rate: 30,
  });
  const id = await one.upload(actor, 'VIDEO', film);
  const row = () => h.row<{ status: string; attempts: number; file_key: string }>(id);
  await vi.waitUntil(async () => (await row()).attempts === 1, LONG);
  // Whoever has the job stops moving; the other one goes on.
  const [holder, other] = workOf(one.settings.port) ? [one, two] : [two, one];
  holder.signal('SIGSTOP');
  await vi.waitUntil(async () => (await other.get(actor, id)).body.status === 'READY', LONG);
  const result = await row();
  expect(result.attempts).toBe(2);
  holder.signal('SIGCONT');
  await vi.waitUntil(() => !workOf(holder.settings.port), LONG);
  // Several sweeps and renewals of the one that came back.
  await new Promise((resolve) => setTimeout(resolve, 4_000));
  expect(await row()).toEqual(result);
  expect(await h.objectsOf(id)).toEqual([`${id}/2/file`, `${id}/2/preview`]);
  await expectOnce([id]);
});

test('AC-39: a second start by mistake does not touch the work of the running one', async () => {
  const job = join(tmpdir(), `msrp-media-${one.settings.port}`, 'job-of-the-running-one');
  await mkdir(job);
  await expect(startMediaService(one.settings, h.clock)).rejects.toThrow('EADDRINUSE');
  expect(existsSync(job)).toBe(true);
  await rm(job, { recursive: true });
});
