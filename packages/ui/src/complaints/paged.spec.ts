import { expect, test, vi } from 'vitest';
import { toPaged, withoutRepeats } from './paged.ts';

test('stage1-complaints AC-59: an entry on two pages is shown once, in its first place', () => {
  const items = [{ id: 'a' }, { id: 'b' }, { id: 'a' }, { id: 'c' }];
  expect(withoutRepeats(items).map(({ id }) => id)).toEqual(['a', 'b', 'c']);
});

const query = {
  ...{ data: undefined, error: null, hasNextPage: false },
  ...{ isFetchingNextPage: false, isFetchNextPageError: false },
};
test('stage1-queue AC-49 AC-51: loading, failed, and pages that stay when more of them fail', () => {
  const refetch = vi.fn();
  const fetchNextPage = vi.fn();
  const read = { ...query, refetch, fetchNextPage };
  expect(toPaged(read)).toEqual({ status: 'loading' });

  const error = new Error('No answer');
  const failed = toPaged({ ...read, error });
  expect(failed).toMatchObject({ status: 'error', error });
  if (failed.status === 'error') failed.retry?.();
  expect(refetch).toHaveBeenCalledOnce();

  const pages = [{ items: [{ id: 'a' }, { id: 'b' }] }, { items: [{ id: 'b' }, { id: 'c' }] }];
  const shown = toPaged({
    ...{ ...read, error, data: { pages } },
    ...{ hasNextPage: true, isFetchNextPageError: true },
  });
  expect(shown).toMatchObject({
    status: 'ready',
    data: { items: [{ id: 'a' }, { id: 'b' }, { id: 'c' }], hasMore: true, moreFailed: true },
  });
  if (shown.status === 'ready') shown.data.onMore();
  expect(fetchNextPage).toHaveBeenCalledOnce();
});
