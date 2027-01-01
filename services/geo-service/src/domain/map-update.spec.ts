import { expect, test } from 'vitest';
import {
  isAnswering,
  stateOf,
  type MapFacts,
  type StoredState,
  type UpdateTimes,
} from './map-update.ts';

const START = Date.parse('2027-01-10T08:00:00Z');
const at = (seconds: number) => new Date(START + seconds * 1_000);
const HOUR = 3_600;

const facts: MapFacts = { isStaged: true, newestReleaseId: 'release-1', dataVersion: 2 };
const update = (state: StoredState, other: Partial<UpdateTimes> = {}): UpdateTimes => ({
  ...{ state, startedAt: at(0), finishedAt: null, leaseUntil: null },
  ...{ confirmedAt: null, failureCode: null, releaseId: 'release-1', dataVersion: 2 },
  ...other,
});
const found = (it: UpdateTimes, seconds: number, now: Partial<MapFacts> = {}) => {
  const { state, failureCode } = stateOf(it, { ...facts, ...now }, at(seconds));
  return failureCode ? `${state} ${failureCode}` : state;
};

test('stage3-map-prepare AC-06 (times only) ADM-01: 60 minutes, the lease, and the order of both', () => {
  const queued = update('QUEUED');
  expect(found(queued, HOUR - 1)).toBe('QUEUED');
  expect(found(queued, HOUR)).toBe('FAILED TIMED_OUT');

  const preparing = update('PREPARING', { leaseUntil: at(100) });
  expect(found(preparing, 99)).toBe('PREPARING');
  expect(found(preparing, 100)).toBe('FAILED INTERRUPTED');
  expect(found(update('PREPARING'), 1)).toBe('FAILED INTERRUPTED');
  expect(found(preparing, HOUR)).toBe('FAILED TIMED_OUT');
  const renewed = update('PREPARING', { leaseUntil: at(HOUR + 50) });
  expect(found(renewed, HOUR - 1)).toBe('PREPARING');
  expect(found(renewed, HOUR)).toBe('FAILED TIMED_OUT');

  expect(isAnswering(at(0), at(29))).toBe(true);
  expect(isAnswering(at(0), at(30))).toBe(false);
  expect(isAnswering(null, at(0))).toBe(false);
});

test('stage3-map-prepare AC-07 (rules only) ADM-01: a report expires at 168 hours and goes out of date', () => {
  const ready = update('READY', { finishedAt: at(HOUR) });
  const end = HOUR + 168 * HOUR;
  expect(found(ready, end - 1)).toBe('READY');
  expect(found(ready, end)).toBe('EXPIRED');

  expect(found(ready, 2 * HOUR, { isStaged: false })).toBe('OUT_OF_DATE');
  expect(found(ready, 2 * HOUR, { newestReleaseId: 'release-2' })).toBe('OUT_OF_DATE');
  expect(found(ready, 2 * HOUR, { dataVersion: 3 })).toBe('OUT_OF_DATE');

  const nothingLeft = { isStaged: false, newestReleaseId: 'release-2', dataVersion: 3 };
  const cancelled = update('CANCELLED', { finishedAt: at(10) });
  const failed = update('FAILED', { finishedAt: at(10), failureCode: 'NO_DISTRICTS' });
  for (const seconds of [20, 2 * end]) {
    expect(found(cancelled, seconds, nothingLeft)).toBe('CANCELLED');
    expect(found(failed, seconds, nothingLeft)).toBe('FAILED NO_DISTRICTS');
  }
});

test('stage3-map-publish AC-04 (times only) ADM-01: limits of a confirmed update', () => {
  // The report was prepared three days ago. The hour counts from the confirmation.
  const confirmedAt = at(72 * HOUR);
  const since = (seconds: number) => 72 * HOUR + seconds;
  const times = { confirmedAt, finishedAt: at(HOUR) };
  const confirmed = update('CONFIRMED', times);
  expect(found(confirmed, since(0))).toBe('CONFIRMED');
  expect(found(confirmed, since(299))).toBe('CONFIRMED');
  expect(found(confirmed, since(300))).toBe('FAILED INTERRUPTED');
  expect(found(confirmed, since(HOUR - 1))).toBe('FAILED INTERRUPTED');
  expect(found(confirmed, since(HOUR))).toBe('FAILED TIMED_OUT');

  const publishing = update('PUBLISHING', { ...times, leaseUntil: at(since(HOUR + 50)) });
  expect(found(publishing, since(300))).toBe('PUBLISHING');
  expect(found(publishing, since(HOUR - 1))).toBe('PUBLISHING');
  expect(found(publishing, since(HOUR))).toBe('FAILED TIMED_OUT');
  const lost = update('PUBLISHING', { ...times, leaseUntil: at(since(100)) });
  expect(found(lost, since(99))).toBe('PUBLISHING');
  expect(found(lost, since(100))).toBe('FAILED INTERRUPTED');
  expect(found(lost, since(HOUR))).toBe('FAILED TIMED_OUT');
  expect(found(update('PUBLISHING', times), since(1))).toBe('FAILED INTERRUPTED');

  // The rules of a report that waits no longer matter.
  const nothingLeft = { isStaged: false, newestReleaseId: 'release-2', dataVersion: 3 };
  const late = { finishedAt: at(0), confirmedAt: at(168 * HOUR - 1) };
  const leaseUntil = at(169 * HOUR);
  expect(found(update('CONFIRMED', late), 168 * HOUR + 10, nothingLeft)).toBe('CONFIRMED');
  expect(found(update('PUBLISHING', { ...late, leaseUntil }), 168 * HOUR, nothingLeft)).toBe(
    'PUBLISHING',
  );
  expect(found(update('PUBLISHED', late), 999 * HOUR, nothingLeft)).toBe('PUBLISHED');
});
