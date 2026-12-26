import type { LocalizedText } from '@msrp/contracts';

/** What an admin decides about a category. */
export interface CategoryContent {
  readonly name: LocalizedText;
  readonly examples: LocalizedText;
  readonly departmentId: string;
  readonly enabled: boolean;
}

export interface Category extends CategoryContent {
  readonly id: string;
  readonly cityId: string;
  /** Grows with every saved change. */
  readonly version: number;
  /** Null for an enabled one, and for one that was disabled by hand in the database. */
  readonly disabledAt: Date | null;
}

const isSameText = (one: LocalizedText, two: LocalizedText) =>
  one.uk === two.uk && one.en === two.en;

/** The category after a change, or null when nothing is different. */
export function changeCategory(known: Category, wanted: CategoryContent, now: Date) {
  const isSame =
    isSameText(known.name, wanted.name) &&
    isSameText(known.examples, wanted.examples) &&
    known.departmentId === wanted.departmentId &&
    known.enabled === wanted.enabled;
  if (isSame) return null;
  const disabledAt = known.enabled ? now : known.disabledAt;
  const { name, examples, departmentId, enabled } = wanted;
  return {
    ...{ id: known.id, cityId: known.cityId, version: known.version + 1 },
    ...{ name, examples, departmentId, enabled },
    disabledAt: enabled ? null : disabledAt,
  } satisfies Category;
}

/** The name of a change in the audit log. A change of the state comes before that of the texts. */
export function changeAction(before: Category, after: Category) {
  if (before.enabled === after.enabled) return 'updated';
  return after.enabled ? 'enabled' : 'disabled';
}
