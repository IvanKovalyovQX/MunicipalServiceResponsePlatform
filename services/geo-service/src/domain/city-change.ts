import type { LocalizedText } from '@msrp/contracts';
import { TIME_ZONES } from '@msrp/contracts/time-zones';
import { LANGUAGES, reusedNames, type Language } from './city-texts.ts';

/** What an admin decides about a city. */
export interface CityContent {
  readonly name: LocalizedText;
  readonly timezone: string;
  /** Residents see it. */
  readonly enabled: boolean;
  /** In which the residents' site first shows the city. */
  readonly defaultLanguage: Language;
}
export interface ManagedCity extends CityContent {
  readonly id: string;
  /** Grows with every saved change. */
  readonly version: number;
}
export type CityAction = 'updated' | 'disabled' | 'enabled';

export type ChangeResult =
  | { readonly kind: 'stale' }
  | { readonly kind: 'wrong-zone' }
  | { readonly kind: 'same' }
  | { readonly kind: 'reused'; readonly languages: readonly Language[] }
  | { readonly kind: 'changed'; readonly city: ManagedCity; readonly action: CityAction };

const zones: ReadonlySet<string> = new Set(TIME_ZONES);

/** The stored zone always stays possible: an import may have brought one with an older name. */
const isZone = (wanted: string, known: ManagedCity) =>
  wanted === known.timezone || zones.has(wanted);

const isSame = (known: CityContent, { name, timezone, enabled, defaultLanguage }: CityContent) =>
  LANGUAGES.every((language) => known.name[language] === name[language]) &&
  known.timezone === timezone &&
  known.enabled === enabled &&
  known.defaultLanguage === defaultLanguage;

/** ADM-01. The checks in the order of the specification (4.2). `others` are the names in use. */
export function changeCity(
  known: ManagedCity,
  { version, ...wanted }: CityContent & { readonly version: number },
  others: readonly LocalizedText[],
): ChangeResult {
  if (version !== known.version) return { kind: 'stale' };
  if (!isZone(wanted.timezone, known)) return { kind: 'wrong-zone' };
  const languages = reusedNames(wanted.name, others, known.name);
  if (languages.length > 0) return { kind: 'reused', languages };
  if (isSame(known, wanted)) return { kind: 'same' };
  const { name, timezone, enabled, defaultLanguage } = wanted;
  const action = enabled === known.enabled ? 'updated' : enabled ? 'enabled' : 'disabled';
  const city = {
    ...{ id: known.id, name, timezone, enabled, defaultLanguage },
    version: known.version + 1,
  };
  return { kind: 'changed', city, action };
}
