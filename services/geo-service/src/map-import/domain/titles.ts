import { houseNumberKeys, nameKey, searchTerms, sortKey } from '../../domain/search-text.ts';
import type { LocalizedText } from '../../domain/map.ts';
import { transliterate } from '../../domain/transliterate.ts';
import type { ObjectType } from './features.ts';
import { generatedLabel, numberRepeated, sectionDetails, withNumber } from './labels.ts';

export interface StagedObject {
  readonly id: string;
  readonly type: ObjectType;
  readonly osmId: string;
  readonly districtId: string;
  readonly address: string | null;
  readonly street: string | null;
  readonly houseNumber: string | null;
  readonly nameEn: string | null;
  readonly oldNames: readonly string[] | null;
  readonly crossings: readonly (readonly string[])[] | null;
  /** Staged ID of the nearest building with an address. */
  readonly nearId: string | null;
  readonly lon: number;
  readonly lat: number;
}

export interface ObjectTitle {
  readonly id: string;
  readonly title: LocalizedText;
  readonly detail: LocalizedText | null;
  readonly titleKind: 'OWN' | 'GENERATED';
  readonly streetKey: string | null;
  readonly terms: readonly string[];
  readonly houseNumbers: readonly string[];
  readonly sortKey: string;
  readonly repetition: number;
}

/** English names of streets or areas: the most frequent one in OSM, or a transliteration. */
function englishNames(objects: readonly StagedObject[]): (name: string) => string {
  // One way gives many segments, so ways are counted and not segments.
  const sources = new Map<string, Map<string, Set<string>>>();
  for (const { address, nameEn, osmId } of objects) {
    if (address === null || !nameEn) continue;
    const spellings = sources.get(nameKey(address)) ?? new Map<string, Set<string>>();
    sources.set(nameKey(address), spellings);
    spellings.set(nameEn, (spellings.get(nameEn) ?? new Set()).add(osmId));
  }
  const best = new Map(
    [...sources].map(([key, spellings]) => {
      const [first] = [...spellings].sort(
        ([a, aWays], [b, bWays]) => bWays.size - aWays.size || (a < b ? -1 : 1),
      );
      return [key, first![0]] as const;
    }),
  );
  return (name) => best.get(nameKey(name)) ?? transliterate(name);
}

function oldNamesByStreet(streets: readonly StagedObject[]): Map<string, Set<string>> {
  const result = new Map<string, Set<string>>();
  for (const { address, oldNames } of streets) {
    if (address === null || !oldNames?.length) continue;
    const known = result.get(nameKey(address)) ?? new Set<string>();
    for (const name of oldNames) known.add(name);
    result.set(nameKey(address), known);
  }
  return result;
}

/** Titles, section details and search words of all objects of a city. */
export function titleObjects(objects: readonly StagedObject[]): ObjectTitle[] {
  const streets = objects.filter(({ type }) => type === 'STREET_SEGMENT');
  const streetEn = englishNames(streets);
  const areaEn = englishNames(objects.filter(({ type }) => type === 'AREA'));
  const oldNames = oldNamesByStreet(streets);

  const ownTitle = (object: StagedObject): LocalizedText | null => {
    const { type, address, street, houseNumber } = object;
    if (address === null) return null;
    if (type === 'STREET_SEGMENT') return { uk: address, en: streetEn(address) };
    if (type === 'AREA') return { uk: address, en: areaEn(address) };
    if (street === null || houseNumber === null) return { uk: address, en: transliterate(address) };
    return { uk: address, en: `${streetEn(street)}, ${transliterate(houseNumber)}` };
  };
  const own = new Map(objects.map((object) => [object.id, ownTitle(object)]));
  const near = ({ nearId }: StagedObject) => (nearId === null ? null : (own.get(nearId) ?? null));
  const title = (object: StagedObject) =>
    own.get(object.id) ?? generatedLabel(object.type, near(object));

  const isNamedSection = (object: StagedObject) =>
    object.type === 'STREET_SEGMENT' && object.address !== null;
  const details = new Map<string, LocalizedText | null>();
  const byStreet = Map.groupBy(
    streets.filter(isNamedSection),
    ({ districtId, address }) => `${districtId} ${nameKey(address!)}`,
  );
  for (const sections of byStreet.values()) {
    const texts = sectionDetails(
      sections.map((section) => ({
        crossings: (section.crossings ?? []).flatMap((names) => {
          const [first] = names
            .filter((name) => nameKey(name) !== nameKey(section.address!))
            .sort((a, b) => a.localeCompare(b, 'uk'));
          return first === undefined ? [] : [{ uk: first, en: streetEn(first) }];
        }),
        near: near(section),
        lon: section.lon,
        lat: section.lat,
      })),
    );
    sections.forEach(({ id }, i) => details.set(id, texts[i]!));
  }

  const numbers = numberRepeated(
    objects.filter((object) => !isNamedSection(object)),
    (object) => `${object.type} ${object.districtId} ${title(object).uk}`,
  );

  return objects.map((object) => {
    const text = title(object);
    const number = numbers.get(object);
    const streetName = object.type === 'STREET_SEGMENT' ? object.address : (object.street ?? null);
    const former = [...((streetName !== null && oldNames.get(nameKey(streetName))) || [])];
    const { houseNumber } = object;
    return {
      id: object.id,
      title: number ? withNumber(text, number) : text,
      detail: details.get(object.id) ?? null,
      titleKind: object.address === null ? 'GENERATED' : 'OWN',
      streetKey: isNamedSection(object) ? nameKey(object.address!) : null,
      terms: searchTerms([
        ...[text.uk, text.en, transliterate(text.uk)],
        ...former.flatMap((name) => [name, transliterate(name)]),
      ]),
      houseNumbers:
        houseNumber === null
          ? []
          : [...new Set([houseNumber, transliterate(houseNumber)].flatMap(houseNumberKeys))],
      sortKey: sortKey(text.uk),
      repetition: number?.index ?? 0,
    };
  });
}
