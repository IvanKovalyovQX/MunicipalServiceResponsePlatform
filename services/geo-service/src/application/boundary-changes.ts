import type { BoundaryFacts } from '../domain/boundary-draft.ts';
import {
  changesRefusalOf,
  obstaclesOf,
  type ChangedObject,
  type ChangeGroup,
  type CountedChanges,
  type WantedChanges,
} from '../domain/boundary-changes.ts';
import { refused } from './boundary-draft.ts';
import type { OpenComplaints } from './map-effects.ts';
import { cityNotFound } from './problems.ts';

export interface BoundaryChangesStore {
  /**
   * The facts and the changes of one moment. `check` throws when they are not wanted, and nothing
   * is counted then. Null for an unknown city.
   */
  count(
    cityId: string,
    check: (facts: BoundaryFacts) => void,
  ): Promise<{ facts: BoundaryFacts; changes: CountedChanges } | null>;
}

export interface BoundaryChangesView extends WantedChanges {
  readonly releaseId: string;
  readonly groups: readonly ChangeGroup[];
  readonly items: readonly (ChangedObject & { readonly openComplaints: number | null })[];
  readonly emptiedDistrictIds: readonly string[];
  /** On all moved objects. Null means that nobody could count them, never that there are none. */
  readonly openComplaints: number | null;
}

/** ADM-11: what publishing the saved draft would change. Nothing is written or kept. */
export class BoundaryChanges {
  constructor(
    private readonly store: BoundaryChangesStore,
    private readonly complaints: OpenComplaints,
  ) {}

  async read(cityId: string, wanted: WantedChanges): Promise<BoundaryChangesView> {
    let counting: Promise<ReadonlyMap<string, number> | null> = Promise.resolve(null);
    const found = await this.store.count(cityId, (facts) => {
      const refusal = changesRefusalOf(facts, wanted);
      if (refusal) throw refused(refusal);
      // At the same time as the changes, so that both stay within the limit of the gateway. Not
      // before, because a refused question may not cost the other service anything.
      counting = this.complaints.count(cityId).then(
        ({ objects }) => objects,
        () => null,
      );
    });
    if (!found) throw cityNotFound();
    const { facts, changes } = found;
    // Without a moved object there is nothing to count.
    const open = changes.movedIds.length === 0 ? new Map<string, number>() : await counting;
    return {
      ...{ version: wanted.version, base: wanted.base, releaseId: facts.releaseId! },
      groups: changes.groups,
      items: changes.items.map((it) => ({
        ...it,
        openComplaints: open && (open.get(it.objectId) ?? 0),
      })),
      emptiedDistrictIds: obstaclesOf(changes).emptiedDistrictIds,
      openComplaints:
        open && changes.movedIds.reduce((sum, objectId) => sum + (open.get(objectId) ?? 0), 0),
    };
  }
}
