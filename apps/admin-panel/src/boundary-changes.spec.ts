import type { BoundaryChanges } from '@msrp/contracts';
import { ApiError } from '@msrp/ui/http';
import { focusManager, onlineManager, QueryClient, QueryObserver } from '@tanstack/react-query';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { changesQuery, obstaclesOf, outlineOfBox } from './boundary-changes.ts';
import { cityOf, savedCity } from './boundary-example.ts';
import { TASK_LIMIT_MS } from './in-time.ts';
import { queryClient } from './session.ts';

const data = savedCity(4, {});
beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

test('stage3-boundary-preview AC-07 AC-NFR-02 (the request only) ADM-11 G-2 G-5: a failed count is not repeated by itself', async () => {
  const client = new QueryClient({ defaultOptions: queryClient.getDefaultOptions() });
  client.mount();
  const getBoundaryChanges = vi.fn(() =>
    Promise.reject<BoundaryChanges>(new ApiError(503, 'SERVICE_UNAVAILABLE')),
  );
  const options = changesQuery({ getBoundaryChanges }, data, 0);
  const end = new QueryObserver(client, options).subscribe(() => undefined);
  // The same client repeats what does not forbid it.
  const other = vi.fn(() => Promise.reject(new ApiError(503, 'SERVICE_UNAVAILABLE')));
  const endOther = new QueryObserver(client, { queryKey: ['x'], queryFn: other }).subscribe(
    () => undefined,
  );
  await vi.advanceTimersByTimeAsync(60_000);
  focusManager.setFocused(false);
  focusManager.setFocused(true);
  onlineManager.setOnline(false);
  onlineManager.setOnline(true);
  await vi.advanceTimersByTimeAsync(60_000);
  expect(other.mock.calls.length).toBeGreaterThan(1);
  expect(getBoundaryChanges).toHaveBeenCalledExactlyOnceWith(
    data.cityId,
    { version: 4, base: data.base },
    expect.any(AbortSignal),
  );
  end();
  endOther();
  focusManager.setFocused(undefined);
  // Nothing is kept for a page that opens later.
  await vi.advanceTimersByTimeAsync(1);
  expect(client.getQueryCache().find({ queryKey: options.queryKey })).toBeUndefined();
  client.clear();
  client.unmount();
});

test('stage3-boundary-preview AC-07 (the request only) ADM-11 G-2: every draft and every reading has a request of its own', () => {
  const api = { getBoundaryChanges: () => Promise.reject<BoundaryChanges>(new Error()) };
  const keys = [
    changesQuery(api, data, 0),
    changesQuery(api, data, 1),
    changesQuery(api, { ...data, version: 5 }, 0),
    changesQuery(api, { ...data, base: 'c'.repeat(64) }, 0),
    changesQuery(api, { ...data, cityId: 'other' }, 0),
  ].map(({ queryKey }) => JSON.stringify(queryKey));
  expect(new Set(keys).size).toBe(keys.length);
  for (const key of keys) expect(key).toMatch(/^\["admin",/);
});

test('stage3-boundary-preview AC-03 AC-04 AC-05 (the rule only) ADM-11 D-03 G-3: nothing prevents publishing only when everything is known', () => {
  const nothing = { total: 0, groups: [], items: [] };
  const answer: BoundaryChanges = {
    ...{ version: 4, base: data.base, releaseId: 'r', moved: nothing, outside: nothing },
    ...{ emptiedDistrictIds: [], openComplaints: 0 },
  };
  const ready = { isUnchecked: false, prevents: false, isReady: true };
  expect(obstaclesOf(data, answer)).toEqual(ready);
  // Other overlaps and gaps do not prevent it.
  const withNew = { ...data, problems: { total: 3, newTotal: 3, items: [] } };
  expect(obstaclesOf(withNew, answer)).toEqual(ready);
  const prevented = { isUnchecked: false, prevents: true, isReady: false };
  expect(obstaclesOf(data, { ...answer, outside: { ...nothing, total: 1 } })).toEqual(prevented);
  expect(obstaclesOf(data, { ...answer, emptiedDistrictIds: ['east'] })).toEqual(prevented);
  const unchecked = { ...cityOf() };
  Reflect.deleteProperty(unchecked, 'problems');
  expect(obstaclesOf(unchecked, answer)).toEqual({
    ...{ isUnchecked: true, prevents: true, isReady: false },
  });
  const uncounted = { ...answer };
  Reflect.deleteProperty(uncounted, 'openComplaints');
  expect(obstaclesOf(data, uncounted)).toEqual({
    ...{ isUnchecked: false, prevents: false, isReady: false },
  });
});

test('stage3-boundary-preview AC-01 (the rectangle only) ADM-11 D-05: an object is marked by its box', () => {
  expect(outlineOfBox([30, 50, 31, 52]).coordinates).toEqual([
    [
      [
        ...[
          [30, 50],
          [31, 50],
          [31, 52],
        ],
        ...[
          [30, 52],
          [30, 50],
        ],
      ],
    ],
  ]);
});

test('stage3-boundary-publish AC-09 (the request only) ADM-11 (12c-3b backlog 4): the reading is given up after 30 s', async () => {
  const client = new QueryClient({ defaultOptions: queryClient.getDefaultOptions() });
  let signal: AbortSignal | undefined;
  const getBoundaryChanges = vi.fn((_id: string, _seen: unknown, given?: AbortSignal) => {
    signal = given;
    return new Promise<BoundaryChanges>(() => undefined);
  });
  const observer = new QueryObserver(client, changesQuery({ getBoundaryChanges }, data, 0));
  const end = observer.subscribe(() => undefined);
  await vi.advanceTimersByTimeAsync(TASK_LIMIT_MS - 1);
  expect([observer.getCurrentResult().status, signal?.aborted]).toEqual(['pending', false]);
  await vi.advanceTimersByTimeAsync(1);
  expect([observer.getCurrentResult().status, signal?.aborted]).toEqual(['error', true]);
  expect(getBoundaryChanges).toHaveBeenCalledOnce();
  end();
  client.clear();
});
