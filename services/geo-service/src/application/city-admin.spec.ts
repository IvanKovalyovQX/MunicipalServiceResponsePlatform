import { expect, test } from 'vitest';
import type { ManagedCity } from '../domain/city-change.ts';
import { CityAdmin, type CityRecord, type CityStore } from './city-admin.ts';

const NOW = new Date('2027-01-01T10:00:00Z');
const ACTOR = 'staff-pl';
const start: ManagedCity = {
  id: 'city-a',
  name: { uk: 'Старе', en: 'Old Town' },
  timezone: 'Europe/Kyiv',
  enabled: true,
  defaultLanguage: 'uk',
  version: 1,
};
const { name, timezone, enabled, defaultLanguage, version } = start;
const present = { name, timezone, enabled, defaultLanguage, version };

/** Keeps what a unit of work wrote only when it ended without an error, as a transaction does. */
function setUp({ failsToRecord = false, city = start } = {}) {
  const kept = { city, log: [] as CityRecord[], units: 0 };
  const store: CityStore = {
    list: () => Promise.resolve([kept.city]),
    async inCity(cityId, work) {
      if (cityId !== start.id) return null;
      kept.units += 1;
      let next = kept.city;
      const log: CityRecord[] = [];
      const result = await work({
        known: kept.city,
        otherNames: () => Promise.resolve([{ uk: 'Бета', en: 'Beta' }]),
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
      kept.log.push(...log);
      return result;
    },
  };
  return { kept, admin: new CityAdmin(store, { now: () => NOW }) };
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
