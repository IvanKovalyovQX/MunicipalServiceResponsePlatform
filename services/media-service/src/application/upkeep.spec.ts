import { afterEach, expect, test, vi } from 'vitest';
import { NOW } from '../domain/media.fixture.ts';
import { Discard } from './discard.ts';
import { OutageError, type MediaStore, type Storage } from './ports.ts';
import { Upkeep } from './upkeep.ts';

afterEach(() => vi.restoreAllMocks());

const nothing = async function* () {};

function upkeepWith(prepare: () => Promise<void>) {
  const calls: string[] = [];
  const store = {
    failOverdue: () => Promise.resolve(calls.push('failOverdue') === 1 ? ['m1', 'm2'] : []),
    forgetOwners: () => Promise.resolve(void calls.push('forgetOwners')),
  } as unknown as MediaStore;
  const storage = {
    prepare,
    uploadKeys: nothing,
    resultKeys: () => {
      calls.push('results');
      return nothing();
    },
  } as unknown as Storage;
  const discard = new Discard(storage);
  discard.mustCheckResults = false;
  return { calls, upkeep: new Upkeep(store, storage, discard, { now: () => NOW }) };
}

test('AC-NFR-04: each file ended by the sweep has a line with its ID and reason', async () => {
  const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
  await upkeepWith(() => Promise.resolve()).upkeep.sweep();
  const lines = log.mock.calls.map(([line]) => JSON.parse(String(line)) as object);
  for (const mediaId of ['m1', 'm2']) {
    expect(lines).toContainEqual(
      expect.objectContaining({ mediaId, status: 'FAILED', reason: 'PROCESSING_FAILED' }),
    );
  }
});

test('AC-38 AC-44: what needs only the database is done while storage is away', async () => {
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
  let isAway = true;
  const { calls, upkeep } = upkeepWith(() =>
    isAway ? Promise.reject(new OutageError('storage')) : Promise.resolve(),
  );
  await expect(upkeep.sweep()).rejects.toBeInstanceOf(OutageError);
  expect(calls).toEqual(['failOverdue', 'forgetOwners']);
  isAway = false;
  await upkeep.sweep();
  // The files that failed during the outage are not forgotten.
  expect(calls.at(-1)).toBe('results');
});
