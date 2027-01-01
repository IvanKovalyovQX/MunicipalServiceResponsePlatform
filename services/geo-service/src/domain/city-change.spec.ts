import { expect, test } from 'vitest';
import { addCity, changeCity, type ManagedCity, type OtherCity } from './city-change.ts';

const known: ManagedCity = {
  id: 'city-a',
  name: { uk: 'Старе', en: 'Old Town' },
  timezone: 'Europe/Kyiv',
  enabled: true,
  defaultLanguage: 'uk',
  version: 4,
  awaitsOpening: false,
  hasMap: true,
};
const { name, timezone, enabled, defaultLanguage, version } = known;
const present = { name, timezone, enabled, defaultLanguage, version };
const beta = { uk: 'Бета', en: 'Beta' };
const named = (...names: OtherCity['name'][]) => ({
  others: names.map((name) => ({ name, relationId: null })),
  isUpdateBusy: false,
});

test.each([
  ['updated', { name: { uk: 'Нове', en: 'New Town' } }],
  ['updated', { timezone: 'Asia/Tokyo' }],
  ['disabled', { enabled: false }],
  ['disabled', { enabled: false, timezone: 'Asia/Tokyo' }],
] as const)('stage3-cities AC-09 (rule only) ADM-10: %s for %j', (action, over) => {
  const result = changeCity(known, { ...present, ...over }, named(beta));
  expect(result).toEqual({
    ...{ kind: 'changed', action, isNewSource: false },
    city: { ...known, ...over, version: 5 },
  });
});

test('stage3-cities AC-09 (rule only) ADM-10: a disabled city is enabled', () => {
  const result = changeCity({ ...known, enabled: false }, present, named());
  expect(result).toEqual({
    ...{ kind: 'changed', action: 'enabled', isNewSource: false },
    city: { ...known, version: 5 },
  });
});

test('stage3-cities AC-08 (rule only) ADM-01 D-07: a stale version is refused first, the present content is no change', () => {
  const wrong = { ...present, name: beta, timezone: 'UTC', enabled: false };
  expect(changeCity(known, { ...wrong, version: 3 }, named(beta))).toEqual({ kind: 'stale' });
  expect(changeCity(known, { ...present, version: 3 }, named())).toEqual({ kind: 'stale' });
  expect(changeCity(known, { ...present, version: 5 }, named())).toEqual({ kind: 'stale' });
  // Then the zone, then the names.
  expect(changeCity(known, { ...wrong, version: 4 }, named(beta))).toEqual({ kind: 'wrong-zone' });
  expect(changeCity(known, { ...present, name: beta }, named(beta))).toEqual({
    ...{ kind: 'reused', languages: ['uk', 'en'], isSourceReused: false },
  });
  expect(changeCity(known, present, named(known.name))).toEqual({ kind: 'same' });
});

test.each([
  ...['Europe/Kiev', 'UTC', 'Etc/GMT+2', '+02:00', 'EST', 'europe/kyiv', 'Mars/Base', ''],
  ' Asia/Tokyo',
])('stage3-cities AC-04 (rule only) ADM-01 D-09: the zone %j is refused', (timezone) => {
  expect(changeCity(known, { ...present, timezone }, named())).toEqual({ kind: 'wrong-zone' });
});

test('stage3-cities AC-04 (rule only) ADM-01 D-09: a stored old zone stays possible, and is left for good', () => {
  const old = { ...known, timezone: 'Europe/Kiev' };
  const name = { uk: 'Нове', en: 'New Town' };
  const renamed = changeCity(old, { ...present, timezone: 'Europe/Kiev', name }, named());
  expect(renamed).toMatchObject({ kind: 'changed', city: { timezone: 'Europe/Kiev', name } });
  expect(changeCity(old, present, named())).toMatchObject({ kind: 'changed', action: 'updated' });
});

test('stage3-city-language AC-07 (rule only) ADM-01 ADM-10: a language alone is a change', () => {
  const english: ManagedCity = { ...known, defaultLanguage: 'en', version: 5 };
  expect(changeCity(known, { ...present, defaultLanguage: 'en' }, named(beta))).toEqual({
    ...{ kind: 'changed', action: 'updated', city: english, isNewSource: false },
  });
  const again = { ...present, defaultLanguage: 'en', version: 5 } as const;
  expect(changeCity(english, again, named(beta))).toEqual({ kind: 'same' });
  expect(changeCity(english, { ...again, enabled: false }, named(beta))).toMatchObject({
    ...{ action: 'disabled', city: { defaultLanguage: 'en', enabled: false } },
  });
  expect(changeCity({ ...english, enabled: false }, again, named(beta))).toMatchObject({
    ...{ action: 'enabled', city: { defaultLanguage: 'en', enabled: true } },
  });
  // The version goes first, as for everything else.
  expect(changeCity(known, { ...again, version: 3 }, named())).toEqual({ kind: 'stale' });
});

const source = { relationId: 5, districtLevel: 10 };
const fresh: ManagedCity = {
  ...{ ...known, enabled: false, awaitsOpening: true, hasMap: false, source },
};
const closed = { ...present, enabled: false };
const other = { relationId: 6, districtLevel: 10 };
const facts = (relationId: number | null = null, isUpdateBusy = false) => ({
  ...{ others: [{ name: beta, relationId }], isUpdateBusy },
});

test('stage3-new-city AC-05 (rule only) ADM-01 D-04: when a source changes', () => {
  for (const changed of [other, { ...source, districtLevel: 9 }]) {
    expect(changeCity(fresh, { ...closed, source: changed }, facts())).toEqual({
      ...{ kind: 'changed', action: 'updated', isNewSource: true },
      city: { ...fresh, source: changed, version: 5 },
    });
  }
  expect(changeCity(fresh, { ...closed, source: other }, facts(null, true))).toEqual({
    kind: 'update-busy',
  });
  // After the first map it is fixed, whatever the update does.
  for (const isBusy of [false, true]) {
    const city = { ...fresh, hasMap: true };
    expect(changeCity(city, { ...closed, source: other }, facts(null, isBusy))).toEqual({
      kind: 'source-fixed',
    });
    // The stored one sent again is no change, and lets another change through.
    for (const known of [fresh, city]) {
      expect(changeCity(known, { ...closed, source }, facts(null, isBusy))).toEqual({
        kind: 'same',
      });
      const renamed = { ...closed, source, name: { uk: 'Нове', en: 'New Town' } };
      expect(changeCity(known, renamed, facts(null, isBusy))).toMatchObject({
        ...{ kind: 'changed', isNewSource: false, city: { source, name: renamed.name } },
      });
    }
  }
  expect(changeCity(fresh, { ...closed, source: other, version: 3 }, facts(6, true))).toEqual({
    kind: 'stale',
  });
});

test('stage3-new-city AC-04 (rule only) ADM-01: no other city has the boundary or the name', () => {
  const reused = { kind: 'reused', languages: [], isSourceReused: true };
  const level = { ...other, districtLevel: 3 };
  expect(changeCity(fresh, { ...closed, source: level }, facts(6))).toEqual(reused);
  // Named before the city is asked for anything else.
  expect(changeCity(fresh, { ...closed, source: other }, facts(6, true))).toEqual(reused);
  // A boundary that two cities had before does not stand in the way of a name.
  const renamed = { ...closed, source, name: { uk: 'Нове', en: 'New Town' } };
  expect(changeCity(fresh, renamed, facts(5))).toMatchObject({ kind: 'changed' });

  const wanted = { name, timezone, defaultLanguage, source: other } as const;
  expect(addCity('city-n', wanted, facts(7).others)).toEqual({
    kind: 'added',
    city: {
      ...{ id: 'city-n', ...wanted, enabled: false, version: 1 },
      ...{ awaitsOpening: true, hasMap: false },
    },
  });
  expect(addCity('city-n', wanted, facts(6).others)).toEqual(reused);
  const both = { ...wanted, name: { uk: ' бета', en: 'City' } };
  expect(addCity('city-n', both, facts(6).others)).toEqual({ ...reused, languages: ['uk'] });
});

test('stage3-new-city AC-07 AC-08 (rule only) ADM-01 D-05: what opens a city', () => {
  const refused = { kind: 'no-map' };
  expect(changeCity(fresh, present, facts())).toEqual(refused);
  const renamed = { ...closed, name: { uk: 'Нове', en: 'New Town' } };
  const withMap = { ...fresh, hasMap: true };
  for (const city of [fresh, withMap]) {
    expect(changeCity(city, renamed, facts())).toMatchObject({
      ...{ action: 'updated', city: { awaitsOpening: true, enabled: false } },
    });
  }
  const opened = { ...withMap, enabled: true, awaitsOpening: false, version: 5 };
  expect(changeCity(withMap, present, facts())).toMatchObject({ action: 'opened', city: opened });
  const shut = { ...opened, enabled: false, version: 6 };
  expect(changeCity(opened, { ...closed, version: 5 }, facts())).toMatchObject({
    ...{ action: 'disabled', city: shut },
  });
  expect(changeCity(shut, { ...present, version: 6 }, facts())).toMatchObject({
    ...{ action: 'enabled', city: { awaitsOpening: false } },
  });
  // A city from before without a map can still be edited and disabled, and not enabled.
  const old = { ...known, hasMap: false };
  expect(changeCity(old, { ...renamed, enabled: true }, facts())).toMatchObject({
    action: 'updated',
  });
  expect(changeCity(old, closed, facts())).toMatchObject({ action: 'disabled' });
  expect(changeCity({ ...old, enabled: false }, present, facts())).toEqual(refused);
});
