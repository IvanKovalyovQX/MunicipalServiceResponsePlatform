import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { video } from './files.ts';
import { executor, Harness, problem, resident, type Instance } from './harness.ts';
import { docker } from './own-scanner.ts';

let h: Harness;
let service: Instance;
beforeAll(async () => {
  h = await Harness.create();
  // The lease is renewed every second, which is when a job notices the removal.
  service = await h.instance({ settings: { leaseSeconds: 3 } });
});
afterAll(() => h.close());

test.each([
  ['a resident', () => resident()],
  ['an executor', () => executor()],
])('AC-56 CMP-04 DF-11: %s removes own files in every status', async (_name, make) => {
  const actor = make();
  for (const status of ['UPLOADING', 'PROCESSING', 'READY', 'FAILED'] as const) {
    const id = await h.seed(actor, { status });
    expect((await service.remove(actor, id)).status).toBe(204);
    expect((await service.remove(actor, id)).status).toBe(404);
    expect((await service.get(actor, id)).status).toBe(404);
    expect(await h.objectsOf(id)).toEqual([]);
  }
  const attached = await h.seed(actor);
  await service.attach(actor, [attached], randomUUID());
  const refused = await service.remove(actor, attached);
  expect([refused.status, problem(refused).code]).toEqual([409, 'CONFLICT']);
  expect(await h.objectsOf(attached)).toHaveLength(2);
});

test('AC-56: removal stops a running conversion, which leaves nothing and says nothing', async () => {
  const actor = resident();
  const long = await video({ name: 'long.mp4', width: 1920, height: 1080, seconds: 60, rate: 30 });
  const id = await service.upload(actor, 'VIDEO', long);
  const work = service.work('VIDEO');
  const running = () =>
    docker('ps', '-q', '--filter', `label=msrp.media.job=${service.settings.port}`);
  await vi.waitUntil(async () => (await running()) !== '', { timeout: 30_000 });
  const removedAt = Date.now();
  expect((await service.remove(actor, id)).status).toBe(204);
  await work;
  // Far less than the conversion of this video needs.
  expect(Date.now() - removedAt).toBeLessThan(5_000);
  expect(await running()).toBe('');
  expect(await h.objectsOf(id)).toEqual([]);
  expect(await h.events()).toEqual([]);
});
