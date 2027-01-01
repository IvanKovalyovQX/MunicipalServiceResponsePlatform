import { expect, test } from 'vitest';
import type { Assignment } from './assignment.ts';
import type { AdminCity } from '@msrp/contracts';
import { citiesFor, roleBlock, unitSource } from './city-options.ts';

const city = (id: string, enabled?: boolean) => ({
  ...{ id, name: { uk: id, en: id } },
  ...(enabled !== undefined && { enabled }),
});
const [open, beta] = [[city('a'), city('o')], city('beta', false)];
const platformAdmin = { city: null };

test('stage3-disabled-city AC-07 (the choice only) O-3: a disabled city stands only where it is the present one', () => {
  expect(citiesFor(platformAdmin, open, { city: beta })).toEqual([...open, beta]);
  expect(citiesFor(platformAdmin, open, { city: city('o', true) })).toEqual(open);
  expect(citiesFor(platformAdmin, open, { city: null })).toEqual(open);
  expect(citiesFor(platformAdmin, open, undefined)).toEqual(open);
  // The public list was read before the city was disabled.
  expect(citiesFor(platformAdmin, [...open, city('beta')], { city: beta })).toEqual([
    ...open,
    beta,
  ]);
  expect(citiesFor({ city: beta }, open, { city: beta })).toEqual([beta]);
});

test('stage3-disabled-city AC-07 (the rule only) E-06: no role with a city is saved in a disabled one', () => {
  const at = (role: Assignment['role'], cityId: string) =>
    roleBlock({ role: 'PLATFORM_ADMIN' }, { role, cityId, unitIds: [] }, [...open, beta]);
  for (const role of ['EXECUTOR', 'CONTROLLER', 'PORTAL_ADMIN'] as const) {
    expect(at(role, 'beta'), role).toBe('noRole');
    expect(at(role, 'o'), role).toBeUndefined();
  }
  expect(at('PLATFORM_ADMIN', 'beta')).toBeUndefined();
  expect(at('EXECUTOR', '')).toBeUndefined();
});

const closed = (id: string, more: Partial<AdminCity> = {}): AdminCity => ({
  ...{ id, name: { uk: id, en: id }, timezone: 'Europe/Kyiv', enabled: false, version: 1 },
  ...more,
});
const waiting = closed('w', { awaitsOpening: true, hasMap: true });
const ids = (cities: readonly { id: string }[]) => cities.map(({ id }) => id);

test('stage3-new-city-staff AC-09 (the choice only) ADM-01 D-01: a platform admin is offered the cities with a map that wait to be opened', () => {
  const all = [
    ...[waiting, closed('no-map', { awaitsOpening: true }), closed('beta', { hasMap: true })],
    ...[closed('a', { enabled: true, hasMap: true }), closed('hidden', { enabled: true })],
  ];
  expect(citiesFor(platformAdmin, open, undefined, all)).toEqual([...open, waiting]);
  expect(ids(citiesFor(platformAdmin, open, { city: beta }, all))).toEqual(['a', 'o', 'w', 'beta']);
  // The present city is there once, and also while the list of every city is not known.
  const present = { ...city('w', false), awaitsOpening: true };
  expect(ids(citiesFor(platformAdmin, open, { city: present }, all))).toEqual(['a', 'o', 'w']);
  expect(ids(citiesFor(platformAdmin, open, { city: present }))).toEqual(['a', 'o', 'w']);
  // A city on the public list is open, whatever the other answers say.
  const opened = [...open, city('w')];
  expect(citiesFor(platformAdmin, opened, { city: present }, all)).toEqual(opened);
});

test('stage3-new-city-staff AC-09 AC-02 (the choice only) D-02: a portal admin gives no role in a city that waits, until it is public', () => {
  const own = { ...city('w', false), awaitsOpening: true };
  const wanted: Assignment = { role: 'CONTROLLER', cityId: 'w', unitIds: [] };
  const me = { role: 'PORTAL_ADMIN', city: own } as const;
  const before = citiesFor(me, open, { city: own }, [waiting]);
  expect(before).toEqual([own]);
  expect(roleBlock(me, wanted, before)).toBe('noRoleWaiting');
  expect(roleBlock({ role: 'PLATFORM_ADMIN' }, wanted, before)).toBeUndefined();
  const after = citiesFor(me, [...open, city('w')], { city: own });
  expect(after).toEqual([city('w')]);
  expect(roleBlock(me, wanted, after)).toBeUndefined();
});

test('stage3-new-city-staff AC-09 (the source only) D-01: only the units of a city that waits are read from the admin list', () => {
  const from = (cityId: string) => unitSource({ cityId }, [...open, waiting, beta]);
  expect(from('w')).toEqual({ cityId: 'w', isWaiting: true });
  for (const id of ['a', 'beta', '', 'gone']) expect(from(id).isWaiting, id).toBe(false);
});
