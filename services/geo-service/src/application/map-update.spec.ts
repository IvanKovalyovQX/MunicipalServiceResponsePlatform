import { expect, test } from 'vitest';
import type { MapReport } from '../domain/map-report.ts';
import { isRunning } from '../domain/map-update.ts';
import {
  MapUpdates,
  type MapUpdateSnapshot,
  type StoredMapUpdate,
  type StoredPublication,
} from './map-update.ts';

const NOW = new Date('2027-01-10T10:00:00Z');
const minutesAgo = (minutes: number) => new Date(NOW.getTime() - minutes * 60_000);
const name = (en: string) => ({ uk: `Місто ${en}`, en });
const facts = { isStaged: true, newestReleaseId: 'release-1', dataVersion: 2 };

const update = (over: Partial<StoredMapUpdate> = {}): StoredMapUpdate => ({
  ...{ id: 'update-1', state: 'QUEUED', startedBy: 'staff-1', startedAt: minutesAgo(5) },
  ...{ finishedAt: null, leaseUntil: null, waitingForImport: false },
  ...{ failureCode: null, failureDistricts: null, report: null, notDrawn: null },
  ...{ confirmedAt: null, confirmedBy: null },
  ...{ releaseId: 'release-1', dataVersion: 2 },
  ...over,
});
const reportOf = (upToDate: boolean, hidden = 0): MapReport =>
  ({
    ...{ upToDate, districts: [], mapPublishedAt: '2026-12-01T06:00:00.000Z' },
    objects: [{ type: 'BUILDING', now: 100, hidden }],
  }) as unknown as MapReport;
const ready = (upToDate: boolean, over: Partial<StoredMapUpdate> = {}) =>
  update({
    ...{ state: 'READY', finishedAt: minutesAgo(1), report: reportOf(upToDate) },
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
  const isStoredRunning = own !== null && isRunning(own.state);
  const running = elsewhere
    ? { ...elsewhere, cityId: 'city-b', cityName: name('Beta') }
    : isStoredRunning
      ? { ...own, cityId: 'city-a', cityName: name('Alpha') }
      : null;
  const city = {
    ...{ id: 'city-a', name: name('Alpha'), enabled: false, mapPublishedAt: null },
    isMapOutdated: false,
  };
  const found: MapUpdateSnapshot = {
    ...{ city: { ...city, hasSource }, facts, update: own, running, seenAt: NOW },
    borders: { last: null, running: null },
    ...over,
  };
  const updates = new MapUpdates(
    {
      read: (id) => Promise.resolve(id === 'city-a' ? found : null),
      effects: () => Promise.resolve(null),
      async inCity(id, work) {
        if (id !== 'city-a') return null;
        const pending: string[] = [];
        const result = await work({
          found,
          fail: (updateId, code) => Promise.resolve(void pending.push(`fail ${updateId} ${code}`)),
          failBorders: (id, code) =>
            Promise.resolve(void pending.push(`fail borders ${id} ${code}`)),
          start: ({ startedBy }) => Promise.resolve(void pending.push(`start ${startedBy}`)),
          cancel: (updateId) => Promise.resolve(void pending.push(`cancel ${updateId}`)),
          confirm: (updateId, { actorId, at }) =>
            Promise.resolve(
              void pending.push(`confirm ${updateId} ${actorId} ${at.toISOString()}`),
            ),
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

const WARNED = { report: reportOf(false, 11) };
const DAY = 24 * 60;
const confirmed = (over: Partial<StoredMapUpdate> = {}) =>
  ready(false, {
    state: 'CONFIRMED',
    confirmedAt: minutesAgo(1),
    startedAt: minutesAgo(DAY),
    ...over,
  });
const publishing = (over: Partial<StoredMapUpdate> = {}) =>
  confirmed({ state: 'PUBLISHING', leaseUntil: new Date(NOW.getTime() + 30_000), ...over });

test('stage3-map-publish AC-04 AC-06 (rules only) ADM-01: when a confirmation is refused', async () => {
  const confirm = (setting: Parameters<typeof setUp>, isReviewed = false, id = 'update-1') => {
    const { updates, writes } = setUp(...setting);
    const answer = updates.confirm('city-a', id, { actorId: 'staff-2', isReviewed });
    return { answer, writes };
  };
  const written = 'confirm update-1 staff-2 2027-01-10T10:00:00.000Z';
  const silent = { seenAt: minutesAgo(0.5) };
  const busy = { elsewhere: publishing({ id: 'other' }) };

  // Each of them alone, with the warnings reviewed.
  for (const setting of [
    ...[[update()], [preparing()], [confirmed()], [publishing()]],
    ...[[update({ state: 'CANCELLED' })], [ready(false, { state: 'PUBLISHED' })]],
    ...[[ready(false, { dataVersion: 1 })], [ready(false, { finishedAt: minutesAgo(7 * DAY) })]],
    ...[[ready(true)], [ready(false), silent], [ready(false), { seenAt: null }]],
    ...[
      [ready(false), busy],
      [ready(false), { elsewhere: update({ id: 'other' }) }],
    ],
  ] as Parameters<typeof setUp>[]) {
    const { answer, writes } = confirm(setting, true);
    await expect(answer).rejects.toMatchObject(CONFLICT);
    expect(writes).toEqual([]);
  }
  for (const own of [null, update({ id: 'update-2' })]) {
    await expect(confirm([own]).answer).rejects.toMatchObject(NOT_FOUND);
  }
  const unknown = setUp(ready(false)).updates.confirm('city-x', 'update-1', {
    ...{ actorId: 'staff-2', isReviewed: true },
  });
  await expect(unknown).rejects.toMatchObject(NOT_FOUND);

  // With two reasons the first one of the order is told.
  const reasonOf = async (setting: Parameters<typeof setUp>) =>
    confirm(setting).answer.then(
      () => 'none',
      (error: unknown) => (error as { detail?: string }).detail,
    );
  const upToDate = ready(true, { report: { ...reportOf(true, 11) } });
  expect(await reasonOf([ready(true, { dataVersion: 1 })])).toMatch(/no report that waits/);
  expect(await reasonOf([upToDate, busy])).toMatch(/no changes/);
  expect(await reasonOf([ready(false, WARNED), { ...busy, ...silent }])).toMatch(/is running/);
  expect(await reasonOf([ready(false, WARNED), silent])).toMatch(/does not answer/);
  expect(await reasonOf([ready(false, WARNED)])).toMatch(/not reviewed/);

  const warned = confirm([ready(false, WARNED)], true);
  await warned.answer;
  expect(warned.writes).toEqual([written]);
  for (const isReviewed of [false, true]) {
    const { answer, writes } = confirm(
      [ready(false, { report: reportOf(false, 10) }), { seenAt: minutesAgo(29 / 60) }],
      isReviewed,
    );
    await answer;
    expect(writes).toEqual([written]);
  }
  // A dead one in another city would hold the only place.
  for (const [dead, code] of [
    [publishing({ id: 'other', leaseUntil: minutesAgo(1) }), 'INTERRUPTED'],
    [confirmed({ id: 'other', confirmedAt: minutesAgo(5) }), 'INTERRUPTED'],
    [publishing({ id: 'other', confirmedAt: minutesAgo(60) }), 'TIMED_OUT'],
  ] as const) {
    const { answer, writes } = confirm([ready(false), { elsewhere: dead }]);
    await answer;
    expect(writes).toEqual([`fail other ${code}`, written]);
  }
});

test('stage3-new-city AC-06 (rule only) ADM-01 D-06: a first map is not confirmed without the tick', async () => {
  // Nothing else in this report needs a look.
  const first = ready(false, {
    report: { ...reportOf(false), mapPublishedAt: undefined } as unknown as MapReport,
  });
  const confirm = (isReviewed: boolean) => {
    const { updates, writes } = setUp(first);
    const by = { actorId: 'staff-2', isReviewed };
    return { answer: updates.confirm('city-a', 'update-1', by), writes };
  };
  const refused = confirm(false);
  await expect(refused.answer).rejects.toMatchObject(CONFLICT);
  expect(refused.writes).toEqual([]);
  const reviewed = confirm(true);
  await reviewed.answer;
  expect(reviewed.writes).toHaveLength(1);
});

test('stage3-map-publish AC-04 (rules only) ADM-01: no cancel and no start while one publishes', async () => {
  const published = ready(false, { state: 'PUBLISHED', confirmedAt: minutesAgo(3) });
  for (const own of [confirmed(), publishing(), published]) {
    const { updates, writes } = setUp(own);
    await expect(updates.cancel('city-a', 'update-1')).rejects.toMatchObject(CONFLICT);
    expect(writes).toEqual([]);
  }
  for (const own of [confirmed(), publishing()]) {
    const settings: Parameters<typeof setUp>[] = [
      [own],
      [null, { elsewhere: { ...own, id: 'other' } }],
    ];
    for (const setting of settings) {
      const { updates, writes } = setUp(...setting);
      await expect(updates.start('city-a', 'staff-2')).rejects.toMatchObject(CONFLICT);
      expect(writes).toEqual([]);
    }
  }
  const failed = confirmed({ state: 'FAILED', failureCode: 'MAP_CHANGED' });
  const dead = publishing({ leaseUntil: minutesAgo(1) });
  for (const [own, first] of [
    ...[[published, []] as const, [failed, []] as const],
    [dead, ['fail update-1 INTERRUPTED']] as const,
  ]) {
    const { updates, writes } = setUp(own);
    await updates.start('city-a', 'staff-2');
    expect(writes).toEqual([...first, 'start staff-2']);
  }
});

const bordersOf = (cityId: string, over: Partial<StoredPublication> = {}) => ({
  ...{ id: 'borders-1', state: 'PUBLISHING' as const, confirmedBy: 'staff-2' },
  ...{ confirmedAt: minutesAgo(5), leaseUntil: new Date(NOW.getTime() + 30_000) },
  ...{ waitingForImport: false, failureCode: null, finishedAt: null, notDrawn: null },
  ...{ cityId, cityName: name(cityId), ...over },
});

test('stage3-boundary-publish AC-06 (the cases only) ADM-11 D-11 G-3: no update starts or is published while borders are, in any city', async () => {
  for (const cityId of ['city-a', 'city-b']) {
    const living = { last: null, running: bordersOf(cityId) };
    const idle = setUp(null, { borders: living });
    await expect(idle.updates.start('city-a', 'staff-1')).rejects.toMatchObject({ status: 409 });
    const waiting = setUp(ready(false), { borders: living });
    const by = { actorId: 'staff-1', isReviewed: true };
    await expect(waiting.updates.confirm('city-a', 'update-1', by)).rejects.toMatchObject({
      status: 409,
    });
    expect([idle.writes, waiting.writes]).toEqual([[], []]);
    const view = await idle.updates.read('city-a');
    expect(view.bordersPublishing).toBe(cityId === 'city-a');
    expect(view.runningElsewhere).toEqual(
      cityId === 'city-a' ? null : { cityId, name: name(cityId) },
    );
  }
});

test.each([
  ['its lease was lost', { leaseUntil: NOW }, 'INTERRUPTED'],
  ['nobody took it', { state: 'CONFIRMED', confirmedAt: minutesAgo(5) }, 'INTERRUPTED'],
  ['it took an hour', { confirmedAt: minutesAgo(60) }, 'TIMED_OUT'],
] as const)(
  'stage3-boundary-publish AC-06 (the cases only) ADM-11 G-3: a dead publication of borders stops no update: %s',
  async (_case, over, code) => {
    const borders = { last: null, running: bordersOf('city-b', over) };
    const { updates, writes } = setUp(null, { borders });
    expect(await updates.read('city-a')).toMatchObject({
      ...{ runningElsewhere: null, bordersPublishing: false },
    });
    await updates.start('city-a', 'staff-1');
    expect(writes).toEqual([`fail borders borders-1 ${code}`, 'start staff-1']);
  },
);
