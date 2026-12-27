import { expect, test, vi } from 'vitest';
import { filesToRemove, isExpired, setsToRemove, type StoredSet } from './retention.ts';

const NOW = new Date('2026-12-27T12:00:00Z');
const DAY = 24 * 60 * 60 * 1000;
const aged = (days: number): StoredSet => ({
  ...{ name: `${days}`, takenAt: new Date(NOW.getTime() - days * DAY) },
});
const names = (sets: readonly StoredSet[]) => sets.map(({ name }) => name).sort();
/** `good` have passed the check and still have all their files. */
const decide = async (ages: readonly number[], good: readonly number[]) => {
  const isGood = vi.fn(({ name }: StoredSet) => Promise.resolve(good.includes(Number(name))));
  const result = await setsToRemove(ages.map(aged), { now: NOW, days: 30 }, isGood);
  return { remove: names(result.remove), keptOld: names(result.keptOld), isGood };
};

test('AC-09 D-4: exactly 30 days is kept, one millisecond more is old', () => {
  const taken = new Date(NOW.getTime() - 30 * DAY);
  expect(isExpired(taken, NOW, 30)).toBe(false);
  expect(isExpired(new Date(taken.getTime() - 1), NOW, 30)).toBe(true);
});

test('AC-09 D-4: only sets older than the newest good one go', async () => {
  expect(await decide([45, 40, 35, 1], [45, 40])).toMatchObject({
    ...{ remove: ['45'], keptOld: ['35', '40'] },
  });
  expect(await decide([45, 40, 35, 1], [45, 40, 1])).toMatchObject({
    ...{ remove: ['35', '40', '45'], keptOld: [] },
  });
});

test('AC-09 NFR-07: an old set stays while nothing newer is good', async () => {
  expect(await decide([45, 40], [])).toMatchObject({ remove: [], keptOld: ['40', '45'] });
  // The same sets go once a newer one is good.
  expect(await decide([45, 40, 2], [2])).toMatchObject({ remove: ['40', '45'] });
});

test('AC-09 NFR-07: the newest good set stays at any age', async () => {
  expect(await decide([900, 400], [900, 400])).toMatchObject({ remove: ['900'], keptOld: ['400'] });
});

test('AC-09 NFR-07: a newer checked set that is no longer good does not count', async () => {
  // Good means both: its record opens, and every file still has its checksum.
  expect(await decide([45, 1], [45])).toMatchObject({ remove: [], keptOld: ['45'] });
});

test('AC-09 NFR-07: a set dated in the future removes nothing more', async () => {
  expect(await decide([45, -2], [-2])).toMatchObject({ remove: [], keptOld: ['45'] });
  expect(await decide([45, 1, -2], [1, -2])).toMatchObject({ remove: ['45'] });
});

test('AC-09: sets are read from the newest on, and not at all when none is old', async () => {
  const { isGood } = await decide([45, 40, 1], [45, 40, 1]);
  expect(isGood.mock.calls.map(([{ name }]) => name)).toEqual(['1']);
  expect((await decide([20, 1], [20, 1])).isGood).not.toHaveBeenCalled();
});

test('AC-09 NFR-07: stored files of kept sets stay, others go', () => {
  const kept = [
    { files: [{ storedName: 'a' }, { storedName: 'b' }] },
    { files: [{ storedName: 'b' }] },
  ];
  expect(filesToRemove(['a', 'b', 'c'], kept)).toEqual(['c']);
  expect(filesToRemove(['a'], [])).toEqual(['a']);
});

test('AC-09 NFR-07: with an unreadable kept manifest no stored file is deleted', () => {
  expect(filesToRemove(['a', 'c'], [{ files: [{ storedName: 'a' }] }])).toEqual(['c']);
  expect(filesToRemove(['a', 'c'], [{ files: [{ storedName: 'a' }] }, null])).toEqual([]);
});
