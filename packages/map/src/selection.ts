/** What a district map highlights. It starts empty each time the district is opened. */
export interface Selection {
  /** Stays highlighted after its window closes. */
  readonly last: string | null;
  readonly ids: readonly string[];
}

export const NOTHING_SELECTED: Selection = { last: null, ids: [] };

export interface Shown {
  /** The object whose window is open. */
  readonly objectId: string | null;
  /** The sections of the street that is being viewed. */
  readonly sectionIds: readonly string[] | null;
}

export function nextSelection({ last }: Selection, { objectId, sectionIds }: Shown): Selection {
  if (objectId) return { last: objectId, ids: [objectId] };
  if (sectionIds) return { last: null, ids: sectionIds };
  return { last, ids: last ? [last] : [] };
}
