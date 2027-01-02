import type { BoundaryProblem, FieldError, Outline, Position } from '@msrp/contracts';
import type { SentOutline, WantedDraft } from './boundary-request.ts';
import { fingerprintOf, isSameOutline, rounded, type OutlinedDistrict } from './outline.ts';

export type DraftState = 'NONE' | 'CURRENT' | 'OUT_OF_DATE';

/** One moment of a city: what is published, and the draft of its admins. */
export interface BoundaryFacts {
  readonly cityId: string;
  /** The newest map, or null before the first one. */
  readonly releaseId: string | null;
  /** The shown ones with their published outlines, by ID. */
  readonly districts: readonly OutlinedDistrict[];
  /** Of the last change of the draft, a discard included. 0 before the first one. */
  readonly version: number;
  /** What the draft was made on. Null without a draft, as the next two. */
  readonly base: string | null;
  readonly savedBy: string | null;
  readonly savedAt: Date | null;
  /** The changed ones, by ID. Empty without a draft. */
  readonly draft: readonly OutlinedDistrict[];
}

/** What the database says about a sent outline. */
export interface ExaminedOutline {
  readonly isValid: boolean;
  readonly reason: string | null;
  readonly place: Position | null;
  /** With the rings in the directions of every answer. */
  readonly outline: Outline;
}

export type DraftRefusal =
  | { readonly kind: 'no-map' }
  | { readonly kind: 'stale' }
  | { readonly kind: 'no-draft' }
  | { readonly kind: 'out-of-date' }
  | { readonly kind: 'other-base' }
  | { readonly kind: 'wrong-districts'; readonly errors: readonly FieldError[] };

export function stateOf({ base, districts, draft }: BoundaryFacts): DraftState {
  if (draft.length === 0) return 'NONE';
  return base === fingerprintOf(districts) ? 'CURRENT' : 'OUT_OF_DATE';
}

/** The map as it would be with the draft. */
export function withDraft({ districts, draft }: BoundaryFacts): OutlinedDistrict[] {
  const changed = new Map(draft.map((it) => [it.districtId, it]));
  return districts.map((it) => changed.get(it.districtId) ?? it);
}

/** As PostGIS names a boundary that crosses or touches itself. */
const CROSSING = new Set(['Self-intersection', 'Ring Self-intersection']);

function faultsOf(
  sent: readonly SentOutline[],
  examined: readonly ExaminedOutline[],
  shown: ReadonlySet<string>,
): FieldError[] {
  return sent.flatMap(({ districtId }, index): FieldError[] => {
    const field = `districts.${index}`;
    if (!shown.has(districtId)) {
      return [{ field: `${field}.districtId`, reason: 'INVALID', districtId }];
    }
    const found = examined[index];
    if (!found) throw new Error('An outline was not examined');
    if (found.isValid) return [];
    const isCrossing = CROSSING.has(found.reason ?? '');
    const { place } = found;
    return [
      {
        ...{ field: `${field}.outline`, reason: isCrossing ? 'SELF_INTERSECTION' : 'INVALID' },
        ...{ districtId, ...(place && { place: [rounded(place[0]), rounded(place[1])] }) },
      },
    ];
  });
}

/**
 * ADM-03, ADM-11: why a save is refused, in the order in which an admin has to act. An empty list
 * discards the draft, for which nothing but the version counts.
 */
export function refusalOf(
  facts: BoundaryFacts,
  wanted: WantedDraft,
  examined: readonly ExaminedOutline[],
): DraftRefusal | null {
  if (facts.releaseId === null) return { kind: 'no-map' };
  if (wanted.version !== facts.version) return { kind: 'stale' };
  if (wanted.districts.length === 0) return null;
  if (stateOf(facts) === 'OUT_OF_DATE') return { kind: 'out-of-date' };
  if (wanted.base !== fingerprintOf(facts.districts)) return { kind: 'other-base' };
  const shown = new Set(facts.districts.map((it) => it.districtId));
  const errors = faultsOf(wanted.districts, examined, shown);
  return errors.length > 0 ? { kind: 'wrong-districts', errors } : null;
}

/** With the same points, not only the same areas. */
export function isSameDraft(a: readonly SentOutline[], b: readonly SentOutline[]): boolean {
  const others = new Map(b.map((it) => [it.districtId, it.outline]));
  return (
    a.length === b.length &&
    a.every(({ districtId, outline }) => {
      const other = others.get(districtId);
      return other !== undefined && isSameOutline(outline, other);
    })
  );
}

/** The facts after a change. An empty list leaves the city without a draft. */
export function changedDraft(
  facts: BoundaryFacts,
  outlines: readonly SentOutline[],
  { actorId, at }: { actorId: string; at: Date },
): BoundaryFacts {
  const wanted = new Map(outlines.map((it) => [it.districtId, it.outline]));
  const draft = facts.districts.flatMap((district) => {
    const outline = wanted.get(district.districtId);
    return outline ? [{ ...district, outline }] : [];
  });
  return {
    ...{ ...facts, draft, version: facts.version + 1, savedBy: actorId, savedAt: at },
    base: draft.length > 0 ? fingerprintOf(facts.districts) : null,
  };
}

/** Smaller places are not worth a look: a shared side is hardly ever exactly the same. */
export const MIN_PROBLEM_M2 = 100;
export const MAX_PROBLEMS = 100;
export type FoundProblem = Omit<BoundaryProblem, 'areaM2'> & { readonly area: number };
/** At most `MAX_PROBLEMS` of all that were found: new ones first, then the largest. */
export interface FoundProblems {
  readonly total: number;
  /** How many of all are not on the published map. */
  readonly newTotal: number;
  readonly items: readonly FoundProblem[];
}
export interface Problems {
  readonly total: number;
  readonly newTotal: number;
  readonly items: readonly BoundaryProblem[];
}

const order = (a: string, b: string) => (a < b ? -1 : Number(a > b));

/** The largest first, and how many there are in all. */
export function problemsOf({ total, newTotal, items }: FoundProblems): Problems {
  const sorted = items
    .toSorted(
      (a, b) =>
        b.area - a.area ||
        order(a.kind, b.kind) ||
        order(a.districtIds.join(), b.districtIds.join()),
    )
    .map(({ area, ...problem }) => ({ ...problem, areaM2: Math.round(area) }));
  return { total, newTotal, items: sorted };
}
