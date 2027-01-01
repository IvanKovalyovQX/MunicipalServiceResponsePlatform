import type { LocalizedText } from '@msrp/contracts';
import { TIME_ZONES } from '@msrp/contracts/time-zones';
import { LANGUAGES, reusedNames, type Language } from './city-texts.ts';
import { isSameSource, type MapSource } from './map-source.ts';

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
  /** Added in the panel and never opened. Its first enabling opens it. */
  readonly awaitsOpening: boolean;
  /** A map was published. */
  readonly hasMap: boolean;
  readonly source?: MapSource;
}
export type CityAction = 'created' | 'opened' | 'updated' | 'disabled' | 'enabled';

/** What no two cities share. */
export interface OtherCity {
  readonly name: LocalizedText;
  readonly relationId: number | null;
}
export interface ReusedValues {
  readonly kind: 'reused';
  readonly languages: readonly Language[];
  readonly isSourceReused: boolean;
}

export type ChangeResult =
  | { readonly kind: 'stale' }
  | { readonly kind: 'wrong-zone' }
  | { readonly kind: 'same' }
  | ReusedValues
  | { readonly kind: 'source-fixed' }
  | { readonly kind: 'update-busy' }
  | { readonly kind: 'no-map' }
  | {
      readonly kind: 'changed';
      readonly city: ManagedCity;
      readonly action: CityAction;
      readonly isNewSource: boolean;
    };

/** Without a source the city keeps the one that it has. */
export type WantedCity = CityContent & { readonly version: number; readonly source?: MapSource };
export type NewCity = Omit<CityContent, 'enabled'> & { readonly source: MapSource };

const zones: ReadonlySet<string> = new Set(TIME_ZONES);
export const isTimeZone = (zone: string) => zones.has(zone);

/** The stored zone always stays possible: an import may have brought one with an older name. */
const isZone = (wanted: string, known: ManagedCity) =>
  wanted === known.timezone || isTimeZone(wanted);

const isSame = (known: CityContent, { name, timezone, enabled, defaultLanguage }: CityContent) =>
  LANGUAGES.every((language) => known.name[language] === name[language]) &&
  known.timezone === timezone &&
  known.enabled === enabled &&
  known.defaultLanguage === defaultLanguage;

export const isOtherSource = (known: ManagedCity, wanted: MapSource | undefined) =>
  wanted !== undefined && !isSameSource(wanted, known.source);

const isUsed = ({ relationId }: MapSource, others: readonly OtherCity[]) =>
  others.some((other) => other.relationId === relationId);
const namesOf = (others: readonly OtherCity[]) => others.map(({ name }) => name);

/**
 * ADM-01. The checks in the order of the specification (stage3-new-city 5.3). `others` are all
 * other cities. `isUpdateBusy` says that an update of this map runs or its report waits.
 */
export function changeCity(
  known: ManagedCity,
  { version, source, ...wanted }: WantedCity,
  { others, isUpdateBusy }: { others: readonly OtherCity[]; isUpdateBusy: boolean },
): ChangeResult {
  if (version !== known.version) return { kind: 'stale' };
  if (!isZone(wanted.timezone, known)) return { kind: 'wrong-zone' };
  const isNewSource = isOtherSource(known, source);
  const languages = reusedNames(wanted.name, namesOf(others), known.name);
  // What the city has already never stands in the way of another change.
  const isSourceReused =
    source !== undefined &&
    source.relationId !== known.source?.relationId &&
    isUsed(source, others);
  if (languages.length > 0 || isSourceReused) return { kind: 'reused', languages, isSourceReused };
  if (isNewSource && known.hasMap) return { kind: 'source-fixed' };
  if (isNewSource && isUpdateBusy) return { kind: 'update-busy' };
  const { name, timezone, enabled, defaultLanguage } = wanted;
  const isEnabling = enabled && !known.enabled;
  if (isEnabling && !known.hasMap) return { kind: 'no-map' };
  if (isSame(known, wanted) && !isNewSource) return { kind: 'same' };
  const enabling = known.awaitsOpening ? 'opened' : 'enabled';
  const action = enabled === known.enabled ? 'updated' : enabled ? enabling : 'disabled';
  const city = {
    ...{ ...known, name, timezone, enabled, defaultLanguage },
    ...(isNewSource && { source }),
    awaitsOpening: known.awaitsOpening && !enabled,
    version: known.version + 1,
  };
  return { kind: 'changed', city, action, isNewSource };
}

/** ADM-01: a city that residents do not see until it is opened. */
export function addCity(
  id: string,
  wanted: NewCity,
  others: readonly OtherCity[],
): ReusedValues | { readonly kind: 'added'; readonly city: ManagedCity } {
  const languages = reusedNames(wanted.name, namesOf(others), null);
  const isSourceReused = isUsed(wanted.source, others);
  if (languages.length > 0 || isSourceReused) return { kind: 'reused', languages, isSourceReused };
  const city = {
    ...{ id, ...wanted, enabled: false, version: 1 },
    ...{ awaitsOpening: true, hasMap: false },
  };
  return { kind: 'added', city };
}
