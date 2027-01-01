import type { CityRef, StaffMe } from '@msrp/contracts';
import { hasCity, type Assignment } from './assignment.ts';
import type { NamedCity } from './city-text.ts';

export interface CityOption extends NamedCity {
  readonly id: string;
}

/**
 * The cities of a form for a role. A portal admin decides only for their own city. A platform admin
 * gets the public ones and, as the present value only, the disabled city of this person or request.
 */
export function citiesFor(
  me: Pick<StaffMe, 'city'>,
  open: readonly CityOption[],
  holder: { readonly city: CityRef | null } | undefined,
): readonly CityOption[] {
  if (me.city) return [me.city];
  const own = holder?.city;
  if (own?.enabled !== false) return open;
  return [...open.filter(({ id }) => id !== own.id), own];
}

/** The server refuses every role with a city there. */
export const isCityDisabled = (
  { role, cityId }: Assignment,
  cities: readonly CityOption[],
): boolean => hasCity(role) && cities.find(({ id }) => id === cityId)?.enabled === false;
