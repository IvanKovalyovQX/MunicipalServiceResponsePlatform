import type { AdminCity, CityRef, StaffMe } from '@msrp/contracts';
import { hasCity, type Assignment } from './assignment.ts';
import type { NamedCity } from './city-text.ts';

export interface CityOption extends NamedCity {
  readonly id: string;
}

const has = (cities: readonly CityOption[], id: string) => cities.some((city) => city.id === id);
const isWaiting = (city: NamedCity) => city.enabled === false && city.awaitsOpening === true;

/**
 * The cities of a form for a role. A portal admin decides only for their own city. A platform admin
 * gets the public ones, those with a map that wait to be opened (`all` has every city, as far as it
 * is known) and, as the present value only, the closed city of this person or request.
 *
 * A city on the public list is open, whatever another answer said a few minutes ago.
 */
export function citiesFor(
  me: Pick<StaffMe, 'city'>,
  open: readonly CityOption[],
  holder: { readonly city: CityRef | null } | undefined,
  all: readonly AdminCity[] = [],
): readonly CityOption[] {
  if (me.city) {
    const { id } = me.city;
    return isWaiting(me.city) && has(open, id) ? open.filter((city) => city.id === id) : [me.city];
  }
  const waiting = all.filter((city) => isWaiting(city) && city.hasMap && !has(open, city.id));
  const offered = waiting.length > 0 ? [...open, ...waiting] : open;
  const own = holder?.city;
  if (own?.enabled !== false || has(waiting, own.id)) return offered;
  if (isWaiting(own) && has(open, own.id)) return offered;
  return [...offered.filter(({ id }) => id !== own.id), own];
}

/** Why no role can be saved in the chosen city, as the end of the key of its text. */
export type RoleBlock = 'noRole' | 'noRoleWaiting';

/** The server refuses it too: there is no role in a disabled city, and until a city is opened only
 * a platform admin gives one there. */
export function roleBlock(
  me: Pick<StaffMe, 'role'>,
  { role, cityId }: Assignment,
  cities: readonly CityOption[],
): RoleBlock | undefined {
  const city = hasCity(role) ? cities.find(({ id }) => id === cityId) : undefined;
  if (city?.enabled !== false) return undefined;
  if (!isWaiting(city)) return 'noRole';
  return me.role === 'PLATFORM_ADMIN' ? undefined : 'noRoleWaiting';
}

/** Whose units a form reads, and from where: those of a city that waits are not public. */
export interface UnitSource {
  readonly cityId: string;
  readonly isWaiting: boolean;
}
export const unitSource = (
  { cityId }: Pick<Assignment, 'cityId'>,
  cities: readonly CityOption[],
): UnitSource => ({
  cityId,
  isWaiting: cities.some((city) => city.id === cityId && isWaiting(city)),
});
