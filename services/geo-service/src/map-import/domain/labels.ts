import type { LocalizedText } from '../../domain/map.ts';
import type { ObjectType } from './features.ts';

const WITHOUT_NAME: Readonly<Record<ObjectType, LocalizedText>> = {
  BUILDING: { uk: 'Будівля без адреси', en: 'Building without an address' },
  STREET_SEGMENT: { uk: 'Вулиця без назви', en: 'Unnamed street' },
  AREA: { uk: 'Територія без назви', en: 'Unnamed area' },
};

/** Names an object without its own address or name by the nearest building that has an address. */
export function generatedLabel(type: ObjectType, near: LocalizedText | null): LocalizedText {
  const { uk, en } = WITHOUT_NAME[type];
  return near ? { uk: `${uk} (поруч: ${near.uk})`, en: `${en} (near ${near.en})` } : { uk, en };
}

export interface Section {
  /** One crossing street for each end that has any, in any order. */
  readonly crossings: readonly LocalizedText[];
  readonly near: LocalizedText | null;
  readonly lon: number;
  readonly lat: number;
}

const compare = (a: string, b: string) => a.localeCompare(b, 'uk');
const westToEast = (a: Section, b: Section) => a.lon - b.lon || a.lat - b.lat;

function byCrossings({ crossings, near }: Section): LocalizedText | null {
  const unique = [...new Map(crossings.map((name) => [name.uk, name])).values()];
  const [first, second] = unique.sort((a, b) => compare(a.uk, b.uk));
  if (first && second) {
    return {
      uk: `між: ${first.uk} і ${second.uk}`,
      en: `between ${first.en} and ${second.en}`,
    };
  }
  if (first) return { uk: `перехрестя: ${first.uk}`, en: `crossing ${first.en}` };
  return near && { uk: `поруч: ${near.uk}`, en: `near ${near.en}` };
}

const repeated = (details: readonly (LocalizedText | null)[]) => {
  const counts = new Map<string | undefined, number>();
  for (const detail of details) counts.set(detail?.uk, (counts.get(detail?.uk) ?? 0) + 1);
  return (detail: LocalizedText | null) => (counts.get(detail?.uk) ?? 0) > 1;
};

/** Texts that tell the sections of one street in one district apart, in the order given. */
export function sectionDetails(sections: readonly Section[]): (LocalizedText | null)[] {
  const simple = sections.map(byCrossings);
  const isRepeated = repeated(simple);
  const withNear = simple.map((detail, i) => {
    const { crossings, near } = sections[i]!;
    if (!detail || !near || crossings.length === 0 || !isRepeated(detail)) return detail;
    return { uk: `${detail.uk}, поруч: ${near.uk}`, en: `${detail.en}, near ${near.en}` };
  });

  const groups = Map.groupBy(sections.keys(), (i) => withNear[i]?.uk ?? '');
  const result = [...withNear];
  for (const group of groups.values()) {
    if (group.length < 2) continue;
    group.sort((a, b) => westToEast(sections[a]!, sections[b]!));
    group.forEach((index, i) => {
      const detail = withNear[index];
      const uk = `частина ${i + 1} з ${group.length}`;
      const en = `part ${i + 1} of ${group.length}`;
      result[index] = detail
        ? { uk: `${detail.uk}, ${uk}`, en: `${detail.en}, ${en}` }
        : { uk, en };
    });
  }
  return result;
}

/**
 * Numbers objects that would otherwise have the same title, from north to south and then from west
 * to east. Returns null for a title that occurs once.
 */
export function numberRepeated<T extends { readonly lon: number; readonly lat: number }>(
  items: readonly T[],
  keyOf: (item: T) => string,
): Map<T, { readonly index: number; readonly total: number }> {
  const result = new Map<T, { index: number; total: number }>();
  for (const group of Map.groupBy(items, keyOf).values()) {
    if (group.length < 2) continue;
    group.sort((a, b) => b.lat - a.lat || a.lon - b.lon);
    group.forEach((item, i) => result.set(item, { index: i + 1, total: group.length }));
  }
  return result;
}

export const withNumber = (
  { uk, en }: LocalizedText,
  { index, total }: { readonly index: number; readonly total: number },
): LocalizedText => ({ uk: `${uk} (${index} з ${total})`, en: `${en} (${index} of ${total})` });
