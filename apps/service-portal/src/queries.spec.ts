import { expect, test } from 'vitest';
import { readUnitsAgain } from './queries.ts';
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
