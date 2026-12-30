import { afterEach, expect, test, vi } from 'vitest';
import { CHECK_EVERY_MS, Completeness } from './completeness.ts';

let now = new Date('2026-03-30T12:00:00Z');
const clock = { now: () => now };
const yes = () => Promise.resolve(true);
const no = () => Promise.resolve(false);
afterEach(() => vi.useRealTimers());

test('stage2-city-statistics AC-06 D-1: the update time never passes a waiting event', async () => {
  const completeness = new Completeness(clock);
  expect(completeness.upToDateAt).toBeNull();
  await completeness.check(no);
  expect(completeness.upToDateAt).toBeNull();
  const asked = now;
  await completeness.check(() => {
    // The answer takes time, and an event may arrive meanwhile.
    now = new Date('2026-03-30T12:00:03Z');
    return yes();
  });
  expect(completeness.upToDateAt).toEqual(asked);
  await completeness.check(no);
  await completeness.check(() => Promise.reject(new Error('the channel is closed')));
  expect(completeness.upToDateAt).toEqual(asked);
});

test('stage2-city-statistics AC-06 D-1 (schedule only): asks at once, then every 30 s or less', async () => {
  vi.useFakeTimers();
  expect(CHECK_EVERY_MS).toBeLessThanOrEqual(30_000);
  const isDrained = vi.fn(yes);
  const stopping = new AbortController();
  const checking = new Completeness(clock).keepChecking(isDrained, stopping.signal);
  await vi.advanceTimersByTimeAsync(0);
  expect(isDrained).toHaveBeenCalledTimes(1);
  await vi.advanceTimersByTimeAsync(CHECK_EVERY_MS);
  expect(isDrained).toHaveBeenCalledTimes(2);
  stopping.abort();
  await checking;
  expect(isDrained).toHaveBeenCalledTimes(2);
});
