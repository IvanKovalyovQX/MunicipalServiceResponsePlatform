import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { MediaKind } from '@msrp/contracts';
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { Jobs } from '../../src/application/jobs.ts';
import { Harness, resident, type Instance } from './harness.ts';

let h: Harness;
let service: Instance;
beforeAll(async () => {
  h = await Harness.create();
  service = await h.instance();
});
afterAll(() => h.close());
beforeEach(() => h.rows('DELETE FROM media'));

const MP4 = Buffer.from('\0\0\0\x10ftypisom\0\0\0\0\0\0\0\x08moov', 'latin1');

/** The real order of jobs, with a conversion that the test holds back. */
function gated() {
  const { store, storage, workFolder } = service.service;
  let open: (() => void) | undefined;
  const jobs = new Jobs({
    ...{ store, storage, workFolder, clock: h.clock, leaseSeconds: 60, retrySeconds: 1 },
    discard: {
      files: vi.fn(),
      upload: vi.fn(),
      results: vi.fn(),
      mustCheckResults: false,
    } as never,
    scanner: { scan: () => Promise.resolve('CLEAN') },
    processor: {
      async process(kind: MediaKind, folder: string) {
        await new Promise<void>((resolve) => (open = resolve));
        const file = join(folder, 'out', 'result');
        await writeFile(file, kind);
        return { file, preview: file, contentType: 'video/mp4' };
      },
    },
  });
  const pass = async () => {
    await vi.waitUntil(() => open !== undefined, { timeout: 10_000, interval: 10 });
    open?.();
    open = undefined;
  };
  return { jobs, pass };
}
async function videoOf(actor: ReturnType<typeof resident>): Promise<string> {
  const id = await h.seed(actor, { status: 'PROCESSING', kind: 'VIDEO' });
  await h.put('upload', id, MP4);
  return id;
}

test('AC-47 DF-15: one account cannot hold up the others', async () => {
  const [first, second] = [resident(), resident()];
  const mine: string[] = [];
  for (let count = 0; count < 5; count++) mine.push(await videoOf(first));
  const { jobs, pass } = gated();
  let running = jobs.processNext('VIDEO');
  await vi.waitUntil(
    async () => (await h.rows('SELECT 1 FROM media WHERE lease_token IS NOT NULL')).length === 1,
  );
  const other = await videoOf(second);
  for (let count = 0; count < 6; count++) {
    await pass();
    await running;
    if (count < 5) running = jobs.processNext('VIDEO');
  }
  const order = await h.rows<{ id: string }>('SELECT id FROM media ORDER BY finished_at');
  expect(order.map(({ id }) => id)).toEqual([mine[0], other, ...mine.slice(1)]);
});

describe('AC-47 DF-15: a turn is over however it ended', () => {
  const claim = () => service.service.store.claim('VIDEO', h.clock.now());

  test.each(['fails', 'waits for an outage', 'is removed'])('when the file %s', async (end) => {
    const { store } = service.service;
    const [first, second] = [resident(), resident()];
    // Served before, so it does not go first only for being new.
    const earlier = await h.seed(second, { kind: 'VIDEO' });
    await h.set(earlier, 'finished_at', new Date(h.clock.now().getTime() - 60_000));
    const mine = [await videoOf(first), await videoOf(first), await videoOf(first)];
    const other = await videoOf(second);

    const job = await claim();
    if (!job) throw new Error('Nothing was claimed');
    expect(job.mediaId).toBe(mine[0]);
    if (end === 'is removed') expect((await service.remove(first, job.mediaId)).status).toBe(204);
    else await store.postpone(job, h.clock.now(), end === 'fails');
    expect((await claim())?.mediaId).toBe(other);
  });
});
