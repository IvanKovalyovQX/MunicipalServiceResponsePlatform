import { expect, test } from 'vitest';
import { readUnitsAgain, statisticsQuery } from './queries.ts';
import { listKey, queryClient } from './session.ts';

test.each([
  ['read', true],
  ['still unavailable', false],
])(
  'stage1-catalog AC-26: units %s after "Try again": people and requests are read again: %s',
  async (_, isRead) => {
    const keys = [listKey('accounts', 'me'), listKey('requests', 'me')];
    for (const key of keys) queryClient.setQueryData(key, []);
    const isStale = () => keys.map((key) => queryClient.getQueryState(key)?.isInvalidated);
    expect(isStale()).toEqual([false, false]);
    await readUnitsAgain(() => Promise.resolve(isRead));
    expect(isStale()).toEqual([isRead, isRead]);
    queryClient.clear();
  },
);

test('stage2-city-statistics AC-10 D-4 (options only): read on opening and on return, never by a timer', () => {
  const options = statisticsQuery('me', { period: '2026-01' });
  expect(options).toMatchObject({
    ...{ refetchOnMount: 'always', refetchOnWindowFocus: 'always' },
    ...{ refetchInterval: false, refetchOnReconnect: false },
  });
  expect(options).not.toHaveProperty('placeholderData');
  // One person, city and period have figures of their own.
  const keys = [
    options.queryKey,
    statisticsQuery('other', { period: '2026-01' }).queryKey,
    statisticsQuery('me', { period: '2026-02' }).queryKey,
    statisticsQuery('me', { period: '2026-01', cityId: 'a' }).queryKey,
    // stage2-statistics-breakdown AC-10: and so has each part of the city.
    statisticsQuery('me', { period: '2026-01', districtId: 'a' }).queryKey,
    statisticsQuery('me', { period: '2026-01', departmentId: 'a' }).queryKey,
  ];
  expect(new Set(keys.map((key) => JSON.stringify(key))).size).toBe(6);
});
