import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import {
  markOverdueComplaints,
  type OverdueBatch,
  type OverdueCursor,
  type OverdueStore,
} from './mark-overdue.ts';

let lines: Record<string, unknown>[];
beforeEach(() => {
  lines = [];
  const keep = (line: string) => void lines.push(JSON.parse(line) as Record<string, unknown>);
  vi.spyOn(console, 'log').mockImplementation(keep);
  vi.spyOn(console, 'error').mockImplementation(keep);
});
afterEach(() => vi.restoreAllMocks());

/** `total` overdue complaints. The store finds what lies after the cursor, as the real one does. */
function storeOf(total: number, fails: (index: number) => boolean = () => false) {
  const waiting = new Set(Array.from({ length: total }, (_, index) => index));
  const calls: { limit: number; after: OverdueCursor | null }[] = [];
  const store: OverdueStore = {
    markBatch: (limit, after) => {
      calls.push({ limit, after });
      // A run that begins again and again would otherwise hang the test instead of failing it.
      if (calls.length > 10) throw new Error('The run does not end');
      const from = after ? Number(after.id) : -1;
      const met = [...waiting].filter((index) => index > from).slice(0, limit);
      const failed = met.filter(fails);
      for (const index of met) if (!fails(index)) waiting.delete(index);
      const last = met.at(-1);
      return Promise.resolve<OverdueBatch>({
        ...{ found: met.length, marked: met.length - failed.length },
        failed: failed.map((index) => ({ complaintId: `c${index}`, error: new Error('x') })),
        last: last === undefined ? null : { dueAt: new Date(last), id: String(last) },
      });
    },
  };
  return { store, calls, waiting };
}
const COUNTED = 'complaints became a priority';
const counted = () => lines.filter(({ message }) => message === COUNTED).map(({ count }) => count);

test.each([
  [0, 1, []],
  [99, 1, [99]],
  [100, 2, [100]],
  [250, 3, [250]],
])('AC-06 D-06: %i complaints take %i batches of at most 100', async (total, batches, counts) => {
  const { store, calls, waiting } = storeOf(total);
  await markOverdueComplaints(store);
  expect(waiting.size).toBe(0);
  expect(calls.map(({ limit }) => limit)).toEqual(Array(batches).fill(100));
  expect(calls[0]?.after).toBeNull();
  expect(counted()).toEqual(counts);
});

test('AC-06 D-06: a run ends and passes the ones that fail, however many they are', async () => {
  const { store, calls, waiting } = storeOf(250, (index) => index < 150);
  await markOverdueComplaints(store);
  expect(calls).toHaveLength(3);
  expect(waiting.size).toBe(150);
  expect(counted()).toEqual([100]);
  const errors = lines.filter(({ level }) => level === 'error');
  expect(errors).toHaveLength(150);
  expect(errors[0]).toMatchObject({
    ...{ message: 'complaint not marked as overdue', complaintId: 'c0' },
  });
});

test('AC-06 D-13: a batch that fails ends the run, which still tells what it has done', async () => {
  const { store, calls } = storeOf(250);
  const failing: OverdueStore = {
    markBatch: (limit, after) =>
      calls.length === 2 ? Promise.reject(new Error('gone')) : store.markBatch(limit, after),
  };
  await expect(markOverdueComplaints(failing)).rejects.toThrow('gone');
  expect(counted()).toEqual([200]);
});

test('AC-NFR-02: no further batch starts once the service is stopping', async () => {
  const { store, calls, waiting } = storeOf(250);
  const stopping = new AbortController();
  const stopped: OverdueStore = {
    markBatch: (limit, after) => {
      stopping.abort();
      return store.markBatch(limit, after);
    },
  };
  await markOverdueComplaints(stopped, stopping.signal);
  expect(calls).toHaveLength(1);
  expect(waiting.size).toBe(150);
  expect(counted()).toEqual([100]);
});
