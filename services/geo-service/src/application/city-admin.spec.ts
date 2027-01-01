import { expect, test } from 'vitest';
import type { ManagedCity } from '../domain/city-change.ts';
import { REPORT_LIFE_MS, type StoredState, type UpdateTimes } from '../domain/map-update.ts';
import { CityAdmin, type CityRecord, type CityStore } from './city-admin.ts';

const NOW = new Date('2027-01-01T10:00:00Z');
const ACTOR = 'staff-pl';
const FACTS = { isStaged: true, newestReleaseId: null, dataVersion: 1 };
const start: ManagedCity = {
  id: 'city-a',
  name: { uk: 'Старе', en: 'Old Town' },
  timezone: 'Europe/Kyiv',
  enabled: true,
  defaultLanguage: 'uk',
  version: 1,
  awaitsOpening: false,
  hasMap: true,
};
const { name, timezone, enabled, defaultLanguage, version } = start;
const present = { name, timezone, enabled, defaultLanguage, version };

/** Keeps what a unit of work wrote only when it ended without an error, as a transaction does. */
function setUp({
  failsToRecord = false,
  city = start,
  update = null as UpdateTimes | null,
  now = NOW,
} = {}) {
  const kept = { city, log: [] as CityRecord[], units: 0 };
  const looked = { updates: 0, hasUpdate: update !== null };
  const store: CityStore = {
    list: () => Promise.resolve([kept.city]),
    async adding(work) {
      let added: ManagedCity | undefined;
      const log: CityRecord[] = [];
      const result = await work({
        others: () => Promise.resolve([{ name: start.name, relationId: 5 }]),
        add: (city) => {
          added = city;
          return Promise.resolve();
        },
        record: (entry) => {
          if (failsToRecord) return Promise.reject(new Error('the log is full'));
          log.push(entry);
          return Promise.resolve();
        },
      });
      if (added) kept.city = added;
      kept.log.push(...log);
      return result;
    },
    async inCity(cityId, work) {
      if (cityId !== start.id) return null;
      kept.units += 1;
      let next = kept.city;
      let isDropped = false;
      const log: CityRecord[] = [];
      const result = await work({
        known: kept.city,
        others: () => Promise.resolve([{ name: { uk: 'Бета', en: 'Beta' }, relationId: 9 }]),
        mapUpdate: () => {
          looked.updates += 1;
          return Promise.resolve({ update, facts: FACTS });
        },
        dropMapUpdate: () => {
          isDropped = true;
          return Promise.resolve();
        },
        save: (city) => {
          next = city;
          return Promise.resolve();
        },
        record: (entry) => {
          if (failsToRecord) return Promise.reject(new Error('the log is full'));
          log.push(entry);
          return Promise.resolve();
        },
      });
      kept.city = next;
      if (isDropped) looked.hasUpdate = false;
      kept.log.push(...log);
      return result;
    },
  };
  return { kept, looked, admin: new CityAdmin(store, { now: () => now }) };
}

test('stage3-cities AC-09 (use case only) ADM-10: a saved change is recorded once, in the same unit of work', async () => {
  const { kept, admin } = setUp();
  const changed = await admin.change('city-a', { ...present, enabled: false }, ACTOR);
  expect(changed).toEqual({ ...start, enabled: false, version: 2 });
  expect(kept).toEqual({
    units: 1,
    city: changed,
    log: [
      {
        ...{ actorId: ACTOR, cityId: 'city-a', action: 'disabled', at: NOW },
        before: { name: start.name, timezone: 'Europe/Kyiv', enabled: true, defaultLanguage: 'uk' },
        after: { name: start.name, timezone: 'Europe/Kyiv', enabled: false, defaultLanguage: 'uk' },
      },
    ],
  });
});

test('stage3-cities AC-09 (use case only) ADM-10: without a record nothing is saved', async () => {
  const { kept, admin } = setUp({ failsToRecord: true });
  const change = admin.change('city-a', { ...present, timezone: 'Asia/Tokyo' }, ACTOR);
  await expect(change).rejects.toThrow('the log is full');
  expect(kept).toEqual({ units: 1, city: start, log: [] });
});

test('stage3-cities AC-09 AC-08 (use case only) ADM-01: what changes nothing or is refused is not recorded', async () => {
  const { kept, admin } = setUp();
  expect(await admin.change('city-a', present, ACTOR)).toEqual(start);
  const refused = [
    [
      { ...present, version: 2 },
      { status: 409, code: 'VERSION_CONFLICT', errors: undefined },
    ],
    [
      { ...present, timezone: 'UTC' },
      { status: 400, errors: [{ field: 'timezone', reason: 'INVALID' }] },
    ],
    [
      { ...present, name: { uk: 'Нове', en: 'beta' } },
      { status: 409, code: 'CONFLICT', errors: [{ field: 'name.en', reason: 'REUSED' }] },
    ],
  ] as const;
  for (const [wanted, problem] of refused) {
    await expect(admin.change('city-a', wanted, ACTOR)).rejects.toMatchObject(problem);
  }
  await expect(admin.change('city-x', present, ACTOR)).rejects.toMatchObject({
    ...{ status: 404, code: 'NOT_FOUND' },
  });
  expect(kept).toEqual({ units: 4, city: start, log: [] });
});

test('stage3-city-language AC-07 (use case only) ADM-01 ADM-10: an absent language keeps the stored one', async () => {
  const { kept, admin } = setUp({ city: { ...start, defaultLanguage: 'en' } });
  const older = { name, timezone, version };
  const changed = await admin.change('city-a', { ...older, enabled: false }, ACTOR);
  expect(changed).toMatchObject({ enabled: false, defaultLanguage: 'en', version: 2 });
  expect(kept.log).toMatchObject([
    { action: 'disabled', before: { defaultLanguage: 'en' }, after: { defaultLanguage: 'en' } },
  ]);
  // A stale version saves no language either, and the same once more is no change.
  const stale = admin.change('city-a', { ...present, defaultLanguage: 'uk' }, ACTOR);
  await expect(stale).rejects.toMatchObject({ status: 409, code: 'VERSION_CONFLICT' });
  await admin.change('city-a', { ...older, enabled: false, version: 2 }, ACTOR);
  expect(kept.city).toEqual(changed);
  expect(kept.log).toHaveLength(1);
});

const source = { relationId: 5, districtLevel: 10 };
const other = { relationId: 6, districtLevel: 10 };
const fresh: ManagedCity = {
  ...{ ...start, enabled: false, awaitsOpening: true, hasMap: false, source },
};
const closed = { ...present, enabled: false };
const updateIn = (state: StoredState, over: Partial<UpdateTimes> = {}): UpdateTimes => ({
  ...{ state, startedAt: NOW, finishedAt: NOW, confirmedAt: NOW, failureCode: null },
  ...{ leaseUntil: new Date(NOW.getTime() + 1_000), releaseId: null, dataVersion: 1 },
  ...over,
});

test('stage3-new-city AC-02 (use case only) ADM-01 ADM-10: an added city is recorded with its source', async () => {
  const wanted = { name: { uk: 'Нове', en: 'New Town' }, timezone, defaultLanguage, source: other };
  const { kept, admin } = setUp();
  const added = await admin.add(wanted, ACTOR);
  expect(added).toEqual({
    ...{ ...wanted, id: added.id, enabled: false, version: 1, awaitsOpening: true, hasMap: false },
  });
  expect(added.id).toMatch(/^[0-9a-f-]{36}$/);
  expect(kept.city).toEqual(added);
  expect(kept.log).toEqual([
    {
      ...{ actorId: ACTOR, cityId: added.id, action: 'created', at: NOW, before: null },
      after: { ...wanted, enabled: false },
    },
  ]);

  const unlogged = setUp({ failsToRecord: true });
  await expect(unlogged.admin.add(wanted, ACTOR)).rejects.toThrow('the log is full');
  expect(unlogged.kept).toMatchObject({ city: start, log: [] });
  const used = setUp();
  await expect(used.admin.add({ ...wanted, name, source }, ACTOR)).rejects.toMatchObject({
    ...{ status: 409, code: 'CONFLICT' },
    errors: ['name.uk', 'name.en', 'source.boundary'].map((field) => ({ field, reason: 'REUSED' })),
  });
  expect(used.kept).toMatchObject({ city: start, log: [] });
});

test('stage3-new-city AC-05 (use case only) ADM-01 ADM-10: a new source takes the update with it, in one unit', async () => {
  const wanted = { ...closed, source: other };
  const ended = new Date(NOW.getTime() - REPORT_LIFE_MS);
  const allowed: [string, UpdateTimes | null][] = [
    ['none', null],
    ['cancelled', updateIn('CANCELLED')],
    ['failed', updateIn('FAILED', { failureCode: 'NO_DISTRICTS' })],
    ['lost its lease', updateIn('PREPARING', { leaseUntil: NOW })],
    ['expired', updateIn('READY', { finishedAt: ended })],
    ['out of date', updateIn('READY', { dataVersion: 0 })],
  ];
  for (const [what, update] of allowed) {
    const { kept, looked, admin } = setUp({ city: fresh, update });
    const changed = await admin.change('city-a', wanted, ACTOR);
    expect(changed, what).toEqual({ ...fresh, source: other, version: 2 });
    expect(looked.hasUpdate, what).toBe(false);
    expect(kept.log, what).toMatchObject([
      { action: 'updated', before: { source }, after: { source: other } },
    ]);
  }

  const refused = { status: 409, code: 'CONFLICT' };
  const busy: [string, UpdateTimes][] = [
    ...(['QUEUED', 'PREPARING', 'CONFIRMED', 'PUBLISHING', 'READY'] as const).map(
      (state): [string, UpdateTimes] => [state, updateIn(state)],
    ),
    [
      'a moment before it expires',
      updateIn('READY', { finishedAt: new Date(ended.getTime() + 1) }),
    ],
  ];
  for (const [what, update] of busy) {
    const { kept, looked, admin } = setUp({ city: fresh, update });
    await expect(admin.change('city-a', wanted, ACTOR), what).rejects.toMatchObject({
      ...{ ...refused, errors: [{ field: 'mapUpdate', reason: 'INVALID' }] },
    });
    expect(kept, what).toMatchObject({ city: fresh, log: [] });
    expect(looked.hasUpdate, what).toBe(true);
    // Another change does not look at the update at all.
    const renamed = { ...closed, source, timezone: 'Asia/Tokyo' };
    await admin.change('city-a', renamed, ACTOR);
    expect(looked, what).toEqual({ updates: 1, hasUpdate: true });
    expect(kept.log[0]?.after, what).not.toHaveProperty('source');
  }

  const fixed = setUp({ city: { ...fresh, hasMap: true } });
  await expect(fixed.admin.change('city-a', wanted, ACTOR)).rejects.toMatchObject({
    ...{ ...refused, errors: [{ field: 'source', reason: 'INVALID' }] },
  });
  const unlogged = setUp({ city: fresh, update: updateIn('CANCELLED'), failsToRecord: true });
  await expect(unlogged.admin.change('city-a', wanted, ACTOR)).rejects.toThrow('the log is full');
  expect(unlogged.looked.hasUpdate).toBe(true);
  expect(unlogged.kept.city).toEqual(fresh);
});

test('stage3-new-city AC-07 AC-08 (use case only) ADM-01 ADM-10: opening is recorded with the source', async () => {
  const early = setUp({ city: fresh });
  await expect(early.admin.change('city-a', present, ACTOR)).rejects.toMatchObject({
    ...{ status: 409, code: 'CONFLICT', errors: [{ field: 'enabled', reason: 'INVALID' }] },
  });
  expect(early.kept.log).toEqual([]);
  const { kept, admin } = setUp({ city: { ...fresh, hasMap: true } });
  await admin.change('city-a', present, ACTOR);
  expect(kept.log).toMatchObject([
    {
      action: 'opened',
      before: { enabled: false, source },
      after: { enabled: true, source },
    },
  ]);
});
