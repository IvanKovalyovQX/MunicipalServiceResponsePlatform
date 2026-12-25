import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, expect, test, vi } from 'vitest';
import { Discard } from '../../src/application/discard.ts';
import { Jobs } from '../../src/application/jobs.ts';
import { RefusedError, type MediaStore } from '../../src/application/ports.ts';
import { Harness, resident, type Instance } from './harness.ts';

let h: Harness;
let service: Instance;
beforeAll(async () => {
  h = await Harness.create();
  service = await h.instance();
});
afterAll(() => h.close());
afterEach(() => vi.restoreAllMocks());

const PNG = Buffer.from('\x89PNG\r\n\x1a\n\0\0\0\rIHDR', 'latin1');

/** Real storage and database, but the first answer to saving the final state gets lost. */
function jobsWithLostAnswer(isGood: boolean) {
  const { store, storage, workFolder } = service.service;
  let saves = 0;
  const forgetful = new Proxy(store, {
    get(target, name) {
      const value = Reflect.get(target, name) as unknown;
      if (typeof value !== 'function') return value;
      if (name !== 'finish') return value.bind(target) as unknown;
      return async (...args: Parameters<MediaStore['finish']>) => {
        const answer = await target.finish(...args);
        saves += 1;
        if (saves === 1) throw new Error('Connection lost after COMMIT');
        return answer;
      };
    },
  });
  const jobs = new Jobs({
    ...{ store: forgetful, storage, workFolder, clock: h.clock },
    ...{ leaseSeconds: 60, retrySeconds: 1, discard: new Discard(storage) },
    scanner: { scan: () => Promise.resolve('CLEAN') },
    processor: {
      async process(_kind, folder) {
        if (!isGood) throw new RefusedError('DAMAGED');
        await mkdir(join(folder, 'out'), { recursive: true });
        const file = join(folder, 'out', 'result');
        await writeFile(file, 'result');
        return { file, preview: file, contentType: 'image/jpeg' };
      },
    },
  });
  return { jobs, saves: () => saves };
}

test.each([
  [true, 'READY', 'media.ready.v1', 2],
  [false, 'FAILED', 'media.failed.v1', 0],
])('AC-46 DF-14: a lost answer to COMMIT (good file: %s)', async (isGood, status, type, count) => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  const id = await h.seed(resident(), { status: 'PROCESSING' });
  await h.put('upload', id, PNG);
  const { jobs, saves } = jobsWithLostAnswer(isGood);
  await jobs.processNext('PHOTO');
  expect(saves()).toBe(2);
  expect(await h.row(id)).toMatchObject({ status });
  expect(await h.objects('result', id)).toHaveLength(count);
  expect(await h.objects('upload', id)).toEqual([]);
  const events = (await h.events()).filter(({ payload }) => JSON.stringify(payload).includes(id));
  expect(events).toMatchObject([{ type }]);
});
