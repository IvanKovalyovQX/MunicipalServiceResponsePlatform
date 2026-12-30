import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { InvalidEventError } from '@msrp/contracts/events';
import { EVENTS } from '../../test/fixtures/reference-dataset.ts';
import type { ComplaintEvent } from '../domain/complaint-facts.ts';
import { historyState } from '../domain/history-state.ts';
import { Completeness } from './completeness.ts';
import type { FactStore, HistoryPage } from './ports.ts';
import { keepReading, rebuild, toComplaintEvent } from './read-history.ts';

const NOW = new Date('2026-12-30T12:00:00Z');
const clock = { now: () => NOW };

class Store implements FactStore {
  readonly applied: ComplaintEvent[] = [];
  readonly finished: boolean[] = [];
  cleared = 0;
  failures = 0;
  apply(events: readonly ComplaintEvent[]) {
    if (this.failures-- > 0) return Promise.reject(new Error('down'));
    this.applied.push(...events);
    return Promise.resolve();
  }
  applyQueued = () => Promise.resolve();
  finishReading = (isComplete: boolean) => Promise.resolve(void this.finished.push(isComplete));
  clear = () => Promise.resolve(void this.cleared++);
  count = () => Promise.resolve({ complaints: 1, closings: 2 });
  alone = <T>(work: (check: () => void) => Promise<T>) => work(() => undefined);
  ping = () => Promise.resolve();
}
const [first, second] = EVENTS;
const pages: Record<string, HistoryPage> = {
  start: { events: [first], next: 'a' },
  a: { events: [second], next: null },
};
const twoPages = (after: string | null) => Promise.resolve(pages[after ?? 'start'] as HistoryPage);

let log: string[] = [];
beforeEach(() => {
  log = [];
  vi.useFakeTimers();
  vi.spyOn(console, 'error').mockImplementation((line: string) => void log.push(line));
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

test('AC-04 (delays only): a page that fails is asked for again, at most 30 s later', async () => {
  const store = new Store();
  const times: number[] = [];
  const source = {
    page: (after: string | null) => {
      times.push(Date.now());
      return times.length < 9 ? Promise.reject(new Error('down')) : twoPages(after);
    },
  };
  const reading = keepReading({ source, store, clock }, new AbortController().signal);
  await vi.advanceTimersByTimeAsync(180_000);
  await reading;
  const waits = times.slice(1, 9).map((time, index) => (time - (times[index] ?? 0)) / 1000);
  expect(waits).toEqual([1, 2, 4, 8, 16, 30, 30, 30]);
  expect(store.applied).toEqual([first, second]);
  expect(store.finished).toEqual([true]);
  expect(log[0]).toContain('could not be read');
});

test('spec 4.3: a failure of the database starts the reading again', async () => {
  const store = new Store();
  store.failures = 1;
  const reading = keepReading(
    { source: { page: twoPages }, store, clock },
    new AbortController().signal,
  );
  await vi.advanceTimersByTimeAsync(2_000);
  await reading;
  expect(store.applied).toEqual([first, second]);
  expect(store.finished).toEqual([true]);
});

test('spec 4.3: a wrong event is named by its ID, and the history is not complete', async () => {
  const store = new Store();
  const wrong = { ...first, data: { comment: 'MARKER-4471' } };
  const source = { page: () => Promise.resolve({ events: [wrong, second], next: null }) };
  await keepReading({ source, store, clock }, new AbortController().signal);
  expect(store.applied).toEqual([second]);
  expect(store.finished).toEqual([false]);
  expect(log).toHaveLength(1);
  expect(log[0]).toContain(first?.eventId);
  expect(log[0]).not.toContain('MARKER-4471');
});

test('a stopping service does not wait for the next attempt', async () => {
  const stopping = new AbortController();
  const source = { page: () => Promise.reject(new Error('down')) };
  const reading = keepReading({ source, store: new Store(), clock }, stopping.signal);
  await vi.advanceTimersByTimeAsync(100);
  stopping.abort();
  await expect(reading).resolves.toBeUndefined();
});

test('AC-05 (order only): a rebuild removes nothing before the first answer', async () => {
  const store = new Store();
  const source = { page: () => Promise.reject(new Error('down')) };
  await expect(rebuild({ source, store, clock })).rejects.toThrow('down');
  expect(store.cleared).toBe(0);
  expect(await rebuild({ source: { page: twoPages }, store, clock })).toEqual({
    ...{ isComplete: true, complaints: 1, closings: 2 },
  });
  expect(store.cleared).toBe(1);
});

const closed = EVENTS.find(({ type }) => type === 'complaint.closed.v1') as ComplaintEvent;
const at = (field: string, time: string) =>
  field === 'occurredAt'
    ? { ...closed, occurredAt: time }
    : { ...closed, data: { ...closed.data, [field]: time } };
const FIELDS = ['occurredAt', 'slaStartedAt', 'dueAt', 'closedAt'];

test.each(
  [
    '2026-13-01T00:00:00Z',
    '2026-02-30T00:00:00Z',
    '2026-02-29T00:00:00.000Z',
    '2026-01-01T24:00:00Z',
    '2026-01-01T23:60:00Z',
    '2026-01-01T23:59:60Z',
    '0000-01-01T00:00:00Z',
    '2026-01-01T1.5:00Z',
  ].flatMap((time) => FIELDS.map((field) => [time, field] as const)),
)('AC-10 D-11 (which values): %s in %s is refused', (time, field) => {
  expect(() => toComplaintEvent(at(field, time))).toThrow(InvalidEventError);
});

test.each(
  [
    '2028-02-29T23:59:59Z',
    '2028-02-29T23:59:59.999999Z',
    '2026-12-31T00:00:00.000Z',
    '0001-01-01T00:00:00Z',
  ].flatMap((time) => FIELDS.map((field) => [time, field] as const)),
)('AC-10 D-11 (which values): %s in %s is taken as it is', (time, field) => {
  expect(toComplaintEvent(at(field, time))).toEqual(at(field, time));
});

test('only events about complaints are facts', () => {
  const { eventId, occurredAt, correlationId } = EVENTS[0] as ComplaintEvent;
  const other = { type: 'media.ready.v1', data: { mediaId: eventId } };
  expect(() => toComplaintEvent({ eventId, occurredAt, correlationId, ...other })).toThrow(
    'not about a complaint',
  );
});

test('stage2-city-statistics AC-07 D-1: preparing, incomplete, complete, from start to start', async () => {
  const wrong = { ...first, data: {} };
  const known = { lastReadAt: null as Date | null, completedAt: null as Date | null };
  const store = new Store();
  store.finishReading = (isComplete) => {
    // As the database does it: once complete, the time stays.
    Object.assign(known, {
      lastReadAt: NOW,
      completedAt: known.completedAt ?? (isComplete ? NOW : null),
    });
    return Promise.resolve(undefined);
  };
  /** A start of the service that reads these events. */
  const start = async (events: readonly unknown[]) => {
    const completeness = new Completeness(clock);
    const source = { page: () => Promise.resolve({ events, next: null }) };
    const history = { source, store, clock, onRefused: completeness.noteRefused };
    await keepReading(history, new AbortController().signal);
    return completeness;
  };
  const stateOf = ({ wasRefused }: Completeness) => historyState(known, wasRefused);

  // (a)
  expect(stateOf(new Completeness(clock))).toBe('PREPARING');
  // (b)
  expect(stateOf(await start([wrong, second]))).toBe('INCOMPLETE');
  // (c)
  const running = await start([first, second]);
  expect(stateOf(running)).toBe('COMPLETE');
  running.noteRefused();
  expect(stateOf(running)).toBe('INCOMPLETE');
  // (d) The refused message is not in the history; then it is.
  expect(stateOf(await start([first, second]))).toBe('COMPLETE');
  expect(stateOf(await start([first, wrong]))).toBe('INCOMPLETE');
  // (a) again: `facts:rebuild` empties the facts first.
  Object.assign(known, { lastReadAt: null, completedAt: null });
  expect(stateOf(running)).toBe('PREPARING');
});
