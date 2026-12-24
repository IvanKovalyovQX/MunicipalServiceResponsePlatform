import type { StaffUnit } from '@msrp/contracts';
import type { CityUnit } from '@msrp/contracts/internal';

export interface KnownUnits {
  readonly units: readonly CityUnit[];
  /** False for an earlier answer, which says nothing about a unit that is not in it. */
  readonly isCurrent: boolean;
}

/**
 * One entry for every stored unit, whatever is known about it: a unit that is left out here would
 * be lost with the next change of the role. Known units keep the order of the catalog.
 */
export function describeUnits(
  storedIds: readonly string[],
  { units, isCurrent }: KnownUnits,
): StaffUnit[] {
  const known = units
    .filter(({ id }) => storedIds.includes(id))
    .map(({ id, districtId, name, active }): StaffUnit => {
      return { id, state: active ? 'ACTIVE' : 'INACTIVE', districtId, name };
    });
  const unknown = storedIds
    .filter((id) => !known.some((unit) => unit.id === id))
    .sort()
    .map((id): StaffUnit => ({ id, state: isCurrent ? 'INACTIVE' : 'UNCHECKED' }));
  return [...known, ...unknown];
}
