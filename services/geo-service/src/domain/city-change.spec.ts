import { expect, test } from 'vitest';
import { changeCity, type ManagedCity } from './city-change.ts';

const known: ManagedCity = {
  id: 'city-a',
  name: { uk: 'Старе', en: 'Old Town' },
  timezone: 'Europe/Kyiv',
  enabled: true,
  defaultLanguage: 'uk',
  version: 4,
};
const { name, timezone, enabled, defaultLanguage, version } = known;
const present = { name, timezone, enabled, defaultLanguage, version };
const beta = { uk: 'Бета', en: 'Beta' };

test.each([
  ['updated', { name: { uk: 'Нове', en: 'New Town' } }],
  ['updated', { timezone: 'Asia/Tokyo' }],
  ['disabled', { enabled: false }],
  ['disabled', { enabled: false, timezone: 'Asia/Tokyo' }],
] as const)('stage3-cities AC-09 (rule only) ADM-10: %s for %j', (action, over) => {
  const result = changeCity(known, { ...present, ...over }, [beta]);
  expect(result).toEqual({ kind: 'changed', action, city: { ...known, ...over, version: 5 } });
});

test('stage3-cities AC-09 (rule only) ADM-10: a disabled city is enabled', () => {
  const result = changeCity({ ...known, enabled: false }, present, []);
  expect(result).toEqual({
    ...{ kind: 'changed', action: 'enabled' },
    city: { ...known, version: 5 },
  });
});

test('stage3-cities AC-08 (rule only) ADM-01 D-07: a stale version is refused first, the present content is no change', () => {
  const wrong = { ...present, name: beta, timezone: 'UTC', enabled: false };
  expect(changeCity(known, { ...wrong, version: 3 }, [beta])).toEqual({ kind: 'stale' });
  expect(changeCity(known, { ...present, version: 3 }, [])).toEqual({ kind: 'stale' });
  expect(changeCity(known, { ...present, version: 5 }, [])).toEqual({ kind: 'stale' });
  // Then the zone, then the names.
  expect(changeCity(known, { ...wrong, version: 4 }, [beta])).toEqual({ kind: 'wrong-zone' });
  expect(changeCity(known, { ...present, name: beta }, [beta])).toEqual({
    ...{ kind: 'reused', languages: ['uk', 'en'] },
  });
  expect(changeCity(known, present, [known.name])).toEqual({ kind: 'same' });
});

test.each([
  ...['Europe/Kiev', 'UTC', 'Etc/GMT+2', '+02:00', 'EST', 'europe/kyiv', 'Mars/Base', ''],
  ' Asia/Tokyo',
])('stage3-cities AC-04 (rule only) ADM-01 D-09: the zone %j is refused', (timezone) => {
  expect(changeCity(known, { ...present, timezone }, [])).toEqual({ kind: 'wrong-zone' });
});

test('stage3-cities AC-04 (rule only) ADM-01 D-09: a stored old zone stays possible, and is left for good', () => {
  const old = { ...known, timezone: 'Europe/Kiev' };
  const name = { uk: 'Нове', en: 'New Town' };
  const renamed = changeCity(old, { ...present, timezone: 'Europe/Kiev', name }, []);
  expect(renamed).toMatchObject({ kind: 'changed', city: { timezone: 'Europe/Kiev', name } });
  expect(changeCity(old, present, [])).toMatchObject({ kind: 'changed', action: 'updated' });
});

test('stage3-city-language AC-07 (rule only) ADM-01 ADM-10: a language alone is a change', () => {
  const english: ManagedCity = { ...known, defaultLanguage: 'en', version: 5 };
  expect(changeCity(known, { ...present, defaultLanguage: 'en' }, [beta])).toEqual({
    ...{ kind: 'changed', action: 'updated', city: english },
  });
  const again = { ...present, defaultLanguage: 'en', version: 5 } as const;
  expect(changeCity(english, again, [beta])).toEqual({ kind: 'same' });
  expect(changeCity(english, { ...again, enabled: false }, [beta])).toMatchObject({
    ...{ action: 'disabled', city: { defaultLanguage: 'en', enabled: false } },
  });
  expect(changeCity({ ...english, enabled: false }, again, [beta])).toMatchObject({
    ...{ action: 'enabled', city: { defaultLanguage: 'en', enabled: true } },
  });
  // The version goes first, as for everything else.
  expect(changeCity(known, { ...again, version: 3 }, [])).toEqual({ kind: 'stale' });
});
