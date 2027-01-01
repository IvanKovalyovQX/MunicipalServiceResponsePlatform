import type { LocalizedText } from '@msrp/contracts';
import { nameProblem, normaliseName } from './city-texts.ts';

/** ADM-01: where the map of a city comes from in OpenStreetMap. */
export interface MapSource {
  /** The boundary of the city. */
  readonly relationId: number;
  /** The `admin_level` of its districts. */
  readonly districtLevel: number;
}

const MAX_TEXT = 200;
export const MAX_DISTRICT_LEVEL = 11;
const NUMBER = /^[0-9]{1,9}$/;
const LINK = /^(?:https?:\/\/)?(?:www\.)?openstreetmap\.org\/relation\/([0-9]{1,9})(?:[/?#].*)?$/i;

/**
 * The number of the relation from what an admin typed or pasted, or what is wrong with it. Only
 * the number is used from here on: nothing ever asks the address that was typed.
 */
export function relationOf(text: string): number | 'REQUIRED' | 'INVALID' {
  const given = text.trim();
  if (given === '') return 'REQUIRED';
  if (given.length > MAX_TEXT) return 'INVALID';
  const digits = NUMBER.test(given) ? given : LINK.exec(given)?.[1];
  const relation = Number(digits ?? 0);
  return relation > 0 ? relation : 'INVALID';
}

export const isDistrictLevel = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= MAX_DISTRICT_LEVEL;

export const isSameSource = (one: MapSource | undefined, other: MapSource | undefined): boolean =>
  one?.relationId === other?.relationId && one?.districtLevel === other?.districtLevel;

/** Text from outside that an admin reads. One that cannot be shown as a name counts as absent. */
function cleaned(text: string | undefined): string | null {
  const name = normaliseName(text ?? '');
  const problem = nameProblem(name);
  return problem === 'REQUIRED' || problem === 'INVALID' ? null : name;
}

/** The name of a boundary in OpenStreetMap. A missing language has the other one. */
export function boundaryName(tags: Readonly<Record<string, string>>): LocalizedText | null {
  const name = cleaned(tags.name);
  const uk = cleaned(tags['name:uk']) ?? name;
  const en = cleaned(tags['name:en']) ?? name;
  const any = uk ?? en;
  return any === null ? null : { uk: uk ?? any, en: en ?? any };
}
