import type { Clock } from '@msrp/service-kit';
import {
  changedDraft,
  isSameDraft,
  problemsOf,
  refusalOf,
  stateOf,
  withDraft,
  type BoundaryFacts,
  type DraftRefusal,
  type DraftState,
  type ExaminedOutline,
  type FoundProblems,
  type Problems,
} from '../domain/boundary-draft.ts';
import type { SentOutline, WantedDraft } from '../domain/boundary-request.ts';
import { fingerprintOf, type OutlinedDistrict } from '../domain/outline.ts';
import { cityNotFound, conflict, draftConflict, invalidFields } from './problems.ts';

/** A shown district that an admin edited, and its way back to OpenStreetMap (ADM-04). */
export interface EditedDistrict {
  readonly districtId: string;
  readonly version: number;
  /** It has an OSM ID, and its city has a map source. */
  readonly canFollow: boolean;
  /** Other edited ones close by that do not wait to follow. */
  readonly neighbourIds: readonly string[];
  /** Null when it does not wait. */
  readonly followRequestedAt: Date | null;
  /** The stored report of an update says that OpenStreetMap does not have it any more. */
  readonly osmGone: { readonly dataDate: string | null } | null;
}

export interface BoundarySaving {
  /** Read after the city was locked. */
  readonly facts: BoundaryFacts;
  /** In the order of the sent outlines. */
  readonly examined: readonly ExaminedOutline[];
  /** Those that cover the same area as the published outline of their district. */
  sameAsPublished(outlines: readonly SentOutline[]): Promise<ReadonlySet<string>>;
  /** Writes the draft of these facts, or takes it away, and keeps the version. */
  save(facts: BoundaryFacts): Promise<void>;
  problems(shown: readonly OutlinedDistrict[]): Promise<FoundProblems>;
  edited(): Promise<readonly EditedDistrict[]>;
}

export interface BoundaryStore {
  /**
   * One moment of the city and the problems of the map that `mapOf` makes of it, or null when they
   * were not asked for or could not be found in time. Null for an unknown city.
   */
  read(
    cityId: string,
    mapOf: (facts: BoundaryFacts) => readonly OutlinedDistrict[] | null,
  ): Promise<{
    facts: BoundaryFacts;
    problems: FoundProblems | null;
    edited: readonly EditedDistrict[];
  } | null>;
  /** All or nothing, one after another in a city. Null for an unknown one. */
  saving<T>(
    cityId: string,
    outlines: readonly SentOutline[],
    work: (saving: BoundarySaving) => Promise<T>,
  ): Promise<T | null>;
}

export interface BoundaryDraftView {
  readonly facts: BoundaryFacts;
  /** The fingerprint of what is published now. */
  readonly base: string;
  readonly state: DraftState;
  /** Null means that nobody looked, never that there are none. */
  readonly problems: Problems | null;
  readonly edited: readonly EditedDistrict[];
}

const viewOf = (
  facts: BoundaryFacts,
  problems: FoundProblems | null,
  edited: readonly EditedDistrict[],
): BoundaryDraftView => ({
  ...{ facts, base: fingerprintOf(facts.districts), state: stateOf(facts) },
  ...{ problems: problems && problemsOf(problems), edited },
});
const noMap = () => conflict([{ field: 'map', reason: 'REQUIRED' }]);

export function refused(refusal: DraftRefusal) {
  switch (refusal.kind) {
    case 'no-map':
      return noMap();
    case 'stale':
      return draftConflict();
    case 'no-draft':
      return conflict([{ field: 'draft', reason: 'REQUIRED' }]);
    case 'out-of-date':
      return conflict([{ field: 'draft', reason: 'INVALID' }]);
    case 'other-base':
      return conflict([{ field: 'base', reason: 'INVALID' }]);
    case 'wrong-districts':
      return invalidFields(refusal.errors);
  }
}

/** ADM-11: changed outlines are kept apart from the map that residents see. Nothing live changes. */
export class BoundaryDrafts {
  constructor(
    private readonly store: BoundaryStore,
    private readonly clock: Clock,
  ) {}

  async read(cityId: string): Promise<BoundaryDraftView> {
    const found = await this.store.read(cityId, (facts) =>
      facts.releaseId !== null && stateOf(facts) !== 'OUT_OF_DATE' ? withDraft(facts) : null,
    );
    if (!found) throw cityNotFound();
    const { facts, problems, edited } = found;
    if (facts.releaseId === null) throw noMap();
    return viewOf(facts, problems, edited);
  }

  /** Takes the place of the whole draft. An empty list discards it, also one that is out of date. */
  async save(cityId: string, wanted: WantedDraft, actorId: string): Promise<BoundaryDraftView> {
    const view = await this.store.saving(cityId, wanted.districts, async (saving) => {
      const { facts, examined } = saving;
      const refusal = refusalOf(facts, wanted, examined);
      if (refusal) throw refused(refusal);

      const sent = wanted.districts.map(({ districtId }, index) => ({
        ...{ districtId, outline: examined[index]!.outline },
      }));
      const isDiscard = sent.length === 0;
      const same = isDiscard ? new Set<string>() : await saving.sameAsPublished(sent);
      const outlines = sent.filter(({ districtId }) => !same.has(districtId));
      let after = facts;
      if (!isSameDraft(outlines, facts.draft)) {
        after = changedDraft(facts, outlines, { actorId, at: this.clock.now() });
        await saving.save(after);
      }
      const edited = await saving.edited();
      return viewOf(after, isDiscard ? null : await saving.problems(withDraft(after)), edited);
    });
    if (!view) throw cityNotFound();
    return view;
  }
}
