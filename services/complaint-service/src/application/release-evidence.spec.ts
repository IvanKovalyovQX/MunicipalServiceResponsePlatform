import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { OutageError } from './ports.ts';
import { releaseSpentEvidence } from './release-evidence.ts';

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
});
afterEach(() => void vi.restoreAllMocks());

const attempt = (id: string) => ({
  ...{ id, complaintId: `complaint-${id}`, resolutionNo: 1 },
  ...{ releasable: [`file-${id}`], wasReleased: false },
});
async function run(problem: Error) {
  const release = vi.fn(() => Promise.resolve()).mockRejectedValueOnce(problem);
  const markReleased = vi.fn(() => Promise.resolve());
  const store = {
    findSpentAttempts: () => Promise.resolve([attempt('1'), attempt('2')]),
    markReleased,
    forgetAttempt: () => Promise.resolve(),
  };
  await releaseSpentEvidence(store, { release }, 10);
  return { calls: release.mock.calls.length, marked: markReleased.mock.calls };
}

test('spec 4.3: files that media-service refuses to release do not hold up the others', async () => {
  const refused = new OutageError('media', new Error('status 500'), 500);
  expect(await run(refused)).toEqual({ calls: 2, marked: [['2']] });
});

test('spec 4.3: without an answer the rest waits for the next time', async () => {
  const silent = new OutageError('media', new TypeError('fetch failed'));
  expect(await run(silent)).toEqual({ calls: 1, marked: [] });
});
