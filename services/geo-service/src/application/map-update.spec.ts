import { expect, test } from 'vitest';
import type { MapReport } from '../domain/map-report.ts';
import { MapUpdates, type MapUpdateSnapshot, type StoredMapUpdate } from './map-update.ts';

const NOW = new Date('2027-01-10T10:00:00Z');
const minutesAgo = (minutes: number) => new Date(NOW.getTime() - minutes * 60_000);
const name = (en: string) => ({ uk: `Місто ${en}`, en });
const facts = { isStaged: true, newestReleaseId: 'release-1', dataVersion: 2 };

const update = (over: Partial<StoredMapUpdate> = {}): StoredMapUpdate => ({
  ...{ id: 'update-1', state: 'QUEUED', startedBy: 'staff-1', startedAt: minutesAgo(5) },
  ...{ finishedAt: null, leaseUntil: null, waitingForImport: false },
  ...{ failureCode: null, failureDistricts: null, report: null },
  ...{ releaseId: 'release-1', dataVersion: 2 },
  ...over,
});
const ready = (upToDate: boolean, over: Partial<StoredMapUpdate> = {}) =>
  update({
    ...{ state: 'READY', finishedAt: minutesAgo(1), report: { upToDate } as MapReport },
    ...over,
  });
const preparing = (over: Partial<StoredMapUpdate> = {}) =>
  update({ state: 'PREPARING', leaseUntil: new Date(NOW.getTime() + 30_000), ...over });

function setUp(
  own: StoredMapUpdate | null,
  { elsewhere, ...over }: { elsewhere?: StoredMapUpdate } & Partial<MapUpdateSnapshot> = {},
  hasSource = true,
) {
  const writes: string[] = [];
  const isStoredRunning = own?.state === 'QUEUED' || own?.state === 'PREPARING';
  const running = elsewhere
    ? { ...elsewhere, cityId: 'city-b', cityName: name('Beta') }
    : isStoredRunning
      ? { ...own, cityId: 'city-a', cityName: name('Alpha') }
      : null;
  const city = { id: 'city-a', name: name('Alpha'), enabled: false, mapPublishedAt: null };
  const found: MapUpdateSnapshot = {
    ...{ city: { ...city, hasSource }, facts, update: own, running, seenAt: NOW },
    ...over,
  };
  const updates = new MapUpdates(
    {
      read: (id) => Promise.resolve(id === 'city-a' ? found : null),
      async inCity(id, work) {
        if (id !== 'city-a') return null;
        const pending: string[] = [];
        const result = await work({
          found,
          fail: (updateId, code) => Promise.resolve(void pending.push(`fail ${updateId} ${code}`)),
          start: ({ startedBy }) => Promise.resolve(void pending.push(`start ${startedBy}`)),
          cancel: (updateId) => Promise.resolve(void pending.push(`cancel ${updateId}`)),
        });
        writes.push(...pending);
        return result;
      },
    },
    { now: () => NOW },
  );
  return { updates, writes };
}
const CONFLICT = { status: 409, code: 'CONFLICT' };
const NOT_FOUND = { status: 404, code: 'NOT_FOUND' };

test('stage3-map-prepare AC-02 AC-01 (rules only) ADM-01: when a start is refused, and when not', async () => {
  const refused: Parameters<typeof setUp>[] = [
    [null, {}, false],
    [update()],
    [preparing()],
    [null, { elsewhere: update({ id: 'other' }) }],
    [null, { elsewhere: preparing({ id: 'other' }) }],
    [ready(false)],
    // The dead update elsewhere does not open a city whose own report waits.
    [ready(false), { elsewhere: update({ id: 'other', startedAt: minutesAgo(60) }) }],
  ];
  for (const setting of refused) {
    const { updates, writes } = setUp(...setting);
    await expect(updates.start('city-a', 'staff-2')).rejects.toMatchObject(CONFLICT);
    expect(writes).toEqual([]);
  }

  const old = 7 * 24 * 60 + 1;
  const open: [Parameters<typeof setUp>, string[]][] = [
    [[null], []],
    [[ready(true)], []],
    [[ready(false, { finishedAt: minutesAgo(old) })], []],
    [[ready(false, { releaseId: 'release-0' })], []],
    [[update({ state: 'CANCELLED' })], []],
    [[update({ state: 'FAILED', failureCode: 'INTERNAL' })], []],
    // What already counts as failed is saved so first, or it would hold the only place.
    [[update({ startedAt: minutesAgo(60) })], ['fail update-1 TIMED_OUT']],
    [[preparing({ leaseUntil: minutesAgo(1) })], ['fail update-1 INTERRUPTED']],
    [
      [null, { elsewhere: preparing({ id: 'other', leaseUntil: minutesAgo(1) }) }],
      ['fail other INTERRUPTED'],
    ],
  ];
  for (const [setting, first] of open) {
    const { updates, writes } = setUp(...setting);
    await updates.start('city-a', 'staff-2');
    expect(writes).toEqual([...first, 'start staff-2']);
  }
  await expect(setUp(null).updates.start('city-x', 'staff-2')).rejects.toMatchObject(NOT_FOUND);
});

test('stage3-map-prepare AC-06 (rules only) ADM-01: which update can be cancelled', async () => {
  // Also when the import process is silent.
  for (const own of [update(), preparing(), ready(false)]) {
    const { updates, writes } = setUp(own, { seenAt: null });
    await updates.cancel('city-a', 'update-1');
    expect(writes).toEqual(['cancel update-1']);
  }
  for (const own of [
    ...[update({ state: 'CANCELLED' }), update({ state: 'FAILED', failureCode: 'INTERNAL' })],
    ...[update({ startedAt: minutesAgo(60) }), preparing({ leaseUntil: minutesAgo(1) })],
    ready(false, { dataVersion: 1 }),
  ]) {
    const { updates, writes } = setUp(own);
    await expect(updates.cancel('city-a', 'update-1')).rejects.toMatchObject(CONFLICT);
    expect(writes).toEqual([]);
  }
  for (const own of [null, update({ id: 'update-2' })]) {
    await expect(setUp(own).updates.cancel('city-a', 'update-1')).rejects.toMatchObject(NOT_FOUND);
  }
  await expect(setUp(null).updates.cancel('city-x', 'update-1')).rejects.toMatchObject(NOT_FOUND);
});

test('stage3-map-prepare AC-02 AC-06 (reading only) ADM-01: a read says what is true now and saves nothing', async () => {
  const elsewhere = preparing({ id: 'other' });
  const busy = setUp(ready(false), { elsewhere, seenAt: minutesAgo(1) });
  expect(await busy.updates.read('city-a')).toMatchObject({
    ...{ state: 'READY', processAnswers: false },
    runningElsewhere: { cityId: 'city-b', name: name('Beta') },
  });
  const dead = setUp(update({ startedAt: minutesAgo(60) }));
  expect(await dead.updates.read('city-a')).toMatchObject({
    ...{ state: 'FAILED', failureCode: 'TIMED_OUT', runningElsewhere: null, processAnswers: true },
  });
  const gone = setUp(null, { elsewhere: update({ id: 'other', startedAt: minutesAgo(60) }) });
  expect(await gone.updates.read('city-a')).toMatchObject({ state: null, runningElsewhere: null });
  expect([...busy.writes, ...dead.writes, ...gone.writes]).toEqual([]);
});
