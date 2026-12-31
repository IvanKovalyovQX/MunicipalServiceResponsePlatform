import type { CityStructure } from '@msrp/contracts/internal';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import {
  keepCheckingThresholds,
  ThresholdCheck,
  type ThresholdChange,
  type ThresholdFacts,
  type ThresholdStore,
} from './check-thresholds.ts';
import { CityStructures } from './city-structure.ts';
import { Summaries, type CityFacts } from './summary.ts';

const NOW = Date.parse('2026-03-30T12:00:00Z');
let now = NOW;
const clock = { now: () => new Date(now) };
const [CITY, OTHER] = ['city', 'other'];
const part = (id: string, active = true) => ({ id, name: { uk: id, en: id }, active });
const unit = (id: string, districtId = 'N', departmentId = 'roads', percent = 20) => ({
  ...{ id, districtId, departmentId, overdueThresholdPercent: percent },
});
/** `reported` is remembered as above and is normal by its counts. `rising` is the opposite. */
const structure = (percent = 20): CityStructure => ({
  districts: [part('N'), part('hidden', false)],
  departments: [part('roads'), part('gone', false)],
  units: [unit('reported'), unit('rising', 'N', 'roads', percent)],
});
const count = (unitId: string | null, overdue: number, active: number, cityId = CITY) => ({
  ...{ cityId, unitId, overdue, active },
});

/** Keeps what the database would keep. */
class Memory implements ThresholdStore {
  lastReadAt: Date | null = new Date(NOW);
  counts: ThresholdFacts['counts'] = [count('reported', 0, 3), count('rising', 1, 4)];
  exceeded = new Set(['reported']);
  events: ThresholdChange[] = [];
  isTaken = false;
  among = [CITY];
  cities = () => Promise.resolve(this.among);
  update = (cityIds: readonly string[], decide: (facts: ThresholdFacts) => ThresholdChange[]) => {
    if (this.isTaken) return Promise.resolve([]);
    const counts = this.counts.filter(({ cityId }) => cityIds.includes(cityId));
    const { lastReadAt, exceeded } = this;
    const changes = decide({ lastReadAt, counts, exceeded });
    for (const change of changes) {
      if (change.isExceeded) this.exceeded.add(change.unitId);
      else this.exceeded.delete(change.unitId);
    }
    this.events.push(...changes.filter(({ isExceeded }) => isExceeded));
    return Promise.resolve(changes);
  };
}
let memory: Memory;
let directory: (cityId: string) => Promise<CityStructure>;
let upToDateAt: Date | null;
const start = () => {
  const structures = new CityStructures({ structureOf: (id) => directory(id) }, clock);
  return new ThresholdCheck(memory, structures, { upToDateAt }, clock);
};
const written = vi.spyOn(console, 'log');
const failed = vi.spyOn(console, 'error');
const linesOf = (spy: typeof written) =>
  spy.mock.calls.map(([text]) => JSON.parse(String(text)) as Record<string, unknown>);

beforeEach(() => {
  now = NOW;
  memory = new Memory();
  directory = () => Promise.resolve(structure());
  upToDateAt = new Date(NOW);
  written.mockReset().mockReturnValue(undefined);
  failed.mockReset().mockReturnValue(undefined);
});
afterEach(() => vi.useRealTimers());

const without = (change: Partial<CityStructure>) => () => {
  directory = () => Promise.resolve({ ...structure(), ...change });
};
test.each<readonly [string, () => void]>([
  ['the history was not read yet', () => (memory.lastReadAt = null)],
  ['the update time is not known', () => (upToDateAt = null)],
  ['the queue was empty 300,001 ms ago', () => (upToDateAt = new Date(NOW - 300_001))],
  ['no structure is known', () => (directory = () => Promise.reject(new Error('down')))],
  ['the structure has no such units', without({ units: [unit('new')] })],
  ['the structure has no such district', without({ districts: [part('hidden', false)] })],
  ['the structure has no such department', without({ departments: [part('gone', false)] })],
])('stage2-threshold-state AC-04 D-05 ANL-08: nothing changes while %s', async (_name, arrange) => {
  arrange();
  await start().run();
  expect([...memory.exceeded]).toEqual(['reported']);
  expect(memory.events).toEqual([]);
  expect(written).not.toHaveBeenCalled();
});

// Whether the figures are complete is not asked: `ThresholdFacts` does not even have it.
test('stage2-threshold-state AC-04 (judged) D-05 ANL-08: 300,000 ms are not late', async () => {
  upToDateAt = new Date(NOW - 300_000);
  await start().run();
  expect([...memory.exceeded]).toEqual(['rising']);
  expect(memory.events.map(({ unitId }) => unitId)).toEqual(['rising']);
});

test('stage2-threshold-state AC-05 D-06 ADM-04 ADM-06: hidden, deleted, two districts, no department and an emptied city', async () => {
  memory.among = [CITY, OTHER];
  memory.exceeded = new Set(['last']);
  memory.counts = [
    ...[count('off', 1, 2), count('hidden', 1, 2), count('deleted', 1, 2)],
    ...[count('two', 1, 4), count('two', 0, 1), count(null, 1, 1)],
  ];
  directory = (cityId) =>
    Promise.resolve({
      ...structure(),
      units:
        cityId === OTHER
          ? [unit('last')]
          : [unit('off'), unit('hidden', 'hidden'), unit('deleted', 'N', 'gone'), unit('two')],
    });
  await start().run();
  expect(memory.events.map(({ unitId }) => unitId)).toEqual(['off', 'hidden', 'deleted']);
  expect(memory.exceeded).toEqual(new Set(['off', 'hidden', 'deleted']));
});

test('stage2-threshold-state AC-06 (the stored state) D-02 D-11: every unit above once, also after a new start', async () => {
  memory.exceeded.clear();
  memory.counts = [count('reported', 1, 1), count('rising', 1, 4)];
  await start().run();
  expect(memory.events.map(({ unitId }) => unitId)).toEqual(['reported', 'rising']);
  await start().run();
  // A rebuild: the facts go, and come again.
  Object.assign(memory, { lastReadAt: null, counts: [] });
  await start().run();
  memory.lastReadAt = new Date(NOW);
  memory.counts = [count('reported', 1, 1), count('rising', 1, 4)];
  await start().run();
  expect(memory.events).toHaveLength(2);
  expect(memory.exceeded.size).toBe(2);
});

test('stage2-threshold-state AC-03 (a silent catalog) D-04 D-07: asked at each check, judged by the last threshold', async () => {
  memory.exceeded.clear();
  const structureOf = vi.fn(() => Promise.resolve(structure(25)));
  const structures = new CityStructures({ structureOf }, clock);
  const check = new ThresholdCheck(memory, structures, { upToDateAt }, clock);
  const facts: CityFacts = {
    ...{ lastReadAt: clock.now(), completedAt: clock.now(), firstSubmittedAt: clock.now() },
    pairs: [],
  };
  const zeros = {
    ...{ submitted: 0, closed: 0, rejected: 0, onTime: 0, reopened: 0, resolutionMs: 0 },
  };
  const periods = { current: zeros, previous: zeros };
  const pairs = [{ districtId: 'N', unitId: 'rising', overdue: 1, active: 4, ...periods }];
  const summaries = new Summaries(
    ...([
      { read: () => Promise.resolve({ ...facts, pairs }) },
      { zoneOf: () => Promise.resolve({ timeZone: 'Europe/Kyiv' }) },
      ...([structures, { upToDateAt, wasRefused: false }, clock] as const),
    ] as const),
  );
  const shown = async () =>
    (await summaries.read({ cityId: CITY, isChosen: false })).breakdown?.alerts;
  await check.run();
  expect(memory.events).toEqual([]);
  structureOf.mockResolvedValue(structure(24));
  now += 5_000;
  await check.run();
  expect(structureOf).toHaveBeenCalledTimes(2);
  expect(memory.events).toMatchObject([{ unitId: 'rising', thresholdPercent: 24 }]);

  structureOf.mockRejectedValue(new Error('down'));
  now += 5_000;
  memory.counts = [count('rising', 0, 4)];
  await check.run();
  expect(structureOf).toHaveBeenCalledTimes(3);
  expect(memory.exceeded.size).toBe(0);
  memory.counts = [count('rising', 1, 4)];
  await check.run();
  expect(memory.events).toHaveLength(2);
  expect(memory.events[1]).toMatchObject({ thresholdPercent: 24 });
  expect(await shown()).toMatchObject([{ overdue: 1, active: 4, thresholdPercent: 24 }]);
});

test('stage2-threshold-state AC-08 (the log) D-12 invariant 8: one line for each change, with IDs and numbers only', async () => {
  const check = start();
  await check.run();
  await check.run();
  const line = { service: 'analytics-service', level: 'info', cityId: CITY, thresholdPercent: 20 };
  expect(linesOf(written)).toEqual([
    {
      ...{ ...line, message: 'a unit is no longer above its overdue threshold' },
      ...{ unitId: 'reported', active: 3, overdue: 0 },
    },
    {
      ...{ ...line, message: 'a unit is above its overdue threshold' },
      ...{ unitId: 'rising', active: 4, overdue: 1 },
    },
  ]);
});

test('stage2-threshold-state D-08: nothing is said when another check has the lock', async () => {
  memory.isTaken = true;
  await start().run();
  expect(memory.events).toEqual([]);
  expect(written).not.toHaveBeenCalled();
});

test('stage2-threshold-state AC-07 (the loop) D-01: the next check starts a pause after the end of the last one', async () => {
  vi.useFakeTimers();
  const stopping = new AbortController();
  const ends: (() => void)[] = [];
  const run = vi.fn(() => new Promise<void>((resolve) => ends.push(resolve)));
  const loop = keepCheckingThresholds({ run }, 60_000, stopping.signal);
  expect(run).toHaveBeenCalledOnce();
  await vi.advanceTimersByTimeAsync(200_000);
  expect(run).toHaveBeenCalledOnce();
  ends[0]?.();
  await vi.advanceTimersByTimeAsync(59_999);
  expect(run).toHaveBeenCalledOnce();
  await vi.advanceTimersByTimeAsync(1);
  expect(run).toHaveBeenCalledTimes(2);
  ends[1]?.();
  stopping.abort();
  await loop;
  await vi.advanceTimersByTimeAsync(200_000);
  expect(run).toHaveBeenCalledTimes(2);
});

test('stage2-threshold-state AC-07 (a failure) AC-09 (b) (the loop) NFR-06: a failed check is one line, and the next one runs', async () => {
  vi.useFakeTimers();
  const stopping = new AbortController();
  vi.spyOn(memory, 'cities').mockRejectedValueOnce(new Error('text of an error'));
  const loop = keepCheckingThresholds(start(), 5_000, stopping.signal);
  await vi.advanceTimersByTimeAsync(4_999);
  expect(linesOf(failed)).toMatchObject([
    { level: 'error', message: 'the overdue thresholds could not be checked' },
  ]);
  expect(memory.events).toEqual([]);
  await vi.advanceTimersByTimeAsync(1);
  expect(memory.events).toHaveLength(1);
  expect(failed).toHaveBeenCalledOnce();
  stopping.abort();
  await loop;
});
