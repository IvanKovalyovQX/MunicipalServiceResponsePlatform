import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { Discard } from './discard.ts';
import { Jobs } from './jobs.ts';
import {
  OutageError,
  RefusedError,
  type MediaStore,
  type Outcome,
  type Storage,
  type Verdict,
} from './ports.ts';
import { NOW } from '../domain/media.fixture.ts';

let folder: string;
beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), 'msrp-attempts-'));
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(async () => {
  vi.restoreAllMocks();
  await rm(folder, { recursive: true, force: true });
});

interface Situation {
  readonly attempt?: number;
  readonly scan?: () => Promise<Verdict>;
  readonly convert?: () => Promise<void>;
  readonly isTooLong?: boolean;
  /** The service is stopped during the conversion. */
  readonly isShutdown?: boolean;
  readonly isStillOurs?: boolean;
  /** What the database says about results, whatever `finish` answered. */
  readonly resultKeys?: readonly string[];
}

/** Runs one job against stand-ins and returns what was saved and deleted. */
async function runJob(situation: Situation) {
  const { attempt = 1, isTooLong = false, isStillOurs = true, resultKeys = [] } = situation;
  const { scan = () => Promise.resolve('CLEAN' as const), convert } = situation;
  const job = {
    ...{ mediaId: 'm1', kind: 'PHOTO', limitBytes: 10, attempt },
    ...{ token: 't1', correlationId: 'x' },
  } as const;
  const outcomes: Outcome[] = [];
  const postponed: { next: Date; keepsAttempt: boolean }[] = [];
  const deleted: string[] = [];
  const stored: string[] = [];
  const order: string[] = [];
  const store = {
    claim: () => Promise.resolve(job),
    renew: () => Promise.resolve(true),
    finish: (_job: unknown, outcome: Outcome) => {
      outcomes.push(outcome);
      return Promise.resolve(isStillOurs);
    },
    storageStates: () => Promise.resolve(new Map([['m1', { needsUpload: false, resultKeys }]])),
    postpone: (_job: unknown, next: Date, keepsAttempt: boolean) =>
      Promise.resolve(void (order.push('postpone'), postponed.push({ next, keepsAttempt }))),
  } as unknown as MediaStore;
  const storage = {
    download: async (_id: string, path: string) => {
      await writeFile(path, Buffer.from([0xff, 0xd8, 0xff, 0xe0]));
      return { checksum: 'sum', isTooLong };
    },
    store: (key: string) => Promise.resolve(void stored.push(key)),
    deleteUpload: (id: string) => Promise.resolve(void deleted.push(`upload ${id}`)),
    deleteResults: (prefix: string) =>
      Promise.resolve(void (order.push('delete'), deleted.push(`results ${prefix}`))),
  } as unknown as Storage;
  const jobs = new Jobs({
    ...{ store, storage, discard: new Discard(storage), scanner: { scan } },
    processor: {
      process: async () => {
        await convert?.();
        if (situation.isShutdown) {
          jobs.stop();
          throw new Error('stopped');
        }
        return { file: 'file', preview: 'preview', contentType: 'image/jpeg' };
      },
    },
    ...{ clock: { now: () => NOW }, workFolder: folder, leaseSeconds: 60, retrySeconds: 30 },
  });
  expect(await jobs.processNext('PHOTO')).toBe(true);
  // Whatever happened, the copy of the file is gone.
  expect(await readdir(folder)).toEqual([]);
  return { outcomes, postponed, deleted, stored, order };
}
const inThirtySeconds = new Date(NOW.getTime() + 30_000);

test('AC-23: a good file gets its keys, and its upload is deleted', async () => {
  const { outcomes, deleted, stored } = await runJob({ attempt: 2 });
  expect(outcomes).toEqual([
    { status: 'READY', checksum: 'sum', fileKey: 'm1/2/file', previewKey: 'm1/2/preview' },
  ]);
  expect(stored).toEqual(['m1/2/file', 'm1/2/preview']);
  // A killed first attempt may have stored something as well (AC-39).
  expect(deleted).toEqual(['results m1/1/', 'upload m1']);
});

test.each([
  ['the scanner', { scan: () => Promise.reject(new OutageError('scanner')) }],
  ['the converter', { convert: () => Promise.reject(new OutageError('converter')) }],
])('AC-36 AC-37 DF-14: an outage of %s uses up no attempt, not even the last', async (_, it) => {
  const { outcomes, postponed, deleted } = await runJob({ attempt: 3, ...it });
  expect(outcomes).toEqual([]);
  expect(postponed).toEqual([{ next: inThirtySeconds, keepsAttempt: false }]);
  expect(deleted).toEqual(['results m1/3/']);
});

test('AC-40 DF-14: other failures use attempts up, and the third is the last', async () => {
  const convert = () => Promise.reject(new Error('killed'));
  for (const attempt of [1, 2]) {
    const { outcomes, postponed } = await runJob({ attempt, convert });
    expect(outcomes).toEqual([]);
    expect(postponed).toEqual([{ next: inThirtySeconds, keepsAttempt: true }]);
  }
  const last = await runJob({ attempt: 3, convert });
  expect(last.postponed).toEqual([]);
  expect(last.outcomes).toEqual([{ status: 'FAILED', reason: 'PROCESSING_FAILED' }]);
  expect(last.deleted).toEqual(['results m1/3/', 'results m1/1/', 'results m1/2/', 'upload m1']);
});

test('DF-05: a file that is at fault fails at once, and is never converted when unsafe', async () => {
  const convert = vi.fn(() => Promise.reject(new RefusedError('DAMAGED')));
  const damaged = await runJob({ convert });
  expect(damaged.outcomes).toEqual([{ status: 'FAILED', reason: 'DAMAGED' }]);
  convert.mockClear();
  const unsafe = await runJob({ convert, scan: () => Promise.resolve('UNSAFE') });
  expect(unsafe.outcomes).toEqual([{ status: 'FAILED', reason: 'UNSAFE' }]);
  const partly = await runJob({ convert, scan: () => Promise.resolve('LIMIT_EXCEEDED') });
  expect(partly.outcomes).toEqual([{ status: 'FAILED', reason: 'PROCESSING_FAILED' }]);
  const long = await runJob({ convert, isTooLong: true });
  expect(long.outcomes).toEqual([{ status: 'FAILED', reason: 'TOO_LARGE' }]);
  expect(convert).not.toHaveBeenCalled();
});

test('AC-42 DF-14: results of a job that lost its lease are thrown away', async () => {
  const { deleted } = await runJob({ isStillOurs: false });
  // The upload may still be needed by the instance that took over.
  expect(deleted).toEqual(['results m1/1/']);
});

test('AC-42 AC-46: results that the database refers to are never thrown away', async () => {
  const { deleted } = await runJob({
    isStillOurs: false,
    resultKeys: ['m1/1/file', 'm1/1/preview'],
  });
  expect(deleted).toEqual([]);
});

test.each<[string, Situation]>([
  ['an outage', { convert: () => Promise.reject(new OutageError('converter')) }],
  ['a failure', { convert: () => Promise.reject(new Error('killed')) }],
  ['a shutdown', { isShutdown: true }],
])('AC-42 DF-14: after %s results go before the job is released', async (_, situation) => {
  // Another instance may take the same attempt number, and with it the same keys, at once.
  const { order } = await runJob(situation);
  expect(order).toEqual(['delete', 'postpone']);
});
