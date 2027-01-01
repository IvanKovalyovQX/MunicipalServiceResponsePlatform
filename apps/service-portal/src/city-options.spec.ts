import { expect, test } from 'vitest';
import type { Assignment } from './assignment.ts';
import { citiesFor, isCityDisabled } from './city-options.ts';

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
    isCityDisabled({ role, cityId, unitIds: [] }, [...open, beta]);
  for (const role of ['EXECUTOR', 'CONTROLLER', 'PORTAL_ADMIN'] as const) {
    expect(at(role, 'beta'), role).toBe(true);
    expect(at(role, 'o'), role).toBe(false);
  }
  expect(at('PLATFORM_ADMIN', 'beta')).toBe(false);
  expect(at('EXECUTOR', '')).toBe(false);
});
