import { fingerprintOf } from './outline.ts';
import { stateOf, type BoundaryFacts, type DraftRefusal } from './boundary-draft.ts';
import type { BoundingBox, LocalizedText, ObjectType } from './map.ts';

/** Of moved objects, and of those in no district, at most so many are named. */
export const MAX_LISTED = 100;

export interface ObjectNumbers {
  readonly buildings: number;
  readonly streetSegments: number;
  readonly areas: number;
}
export interface ChangeGroup extends ObjectNumbers {
  readonly fromDistrictId: string;
  /** Null for objects that would be in no district. */
  readonly toDistrictId: string | null;
}
export interface ChangedObject {
  readonly objectId: string;
  readonly type: ObjectType;
  readonly title: LocalizedText;
  readonly detail: LocalizedText | null;
  readonly fromDistrictId: string;
  readonly toDistrictId: string | null;
  readonly bbox: BoundingBox;
}
/** The shown buildings of a district, now and after a publication. */
export interface DistrictBuildings {
  readonly districtId: string;
  readonly now: number;
  readonly after: number;
}

/** What a draft would change, all of one moment. */
export interface CountedChanges {
  readonly groups: readonly ChangeGroup[];
  /** The first of each kind by name. */
  readonly items: readonly ChangedObject[];
  /** All that would belong to another district. */
  readonly movedIds: readonly string[];
  /** At least those districts that would lose a building. */
  readonly buildings: readonly DistrictBuildings[];
}

export interface WantedChanges {
  readonly version: number;
  readonly base: string;
}

/** Changes are counted only for exactly the draft that an admin sees. */
export function changesRefusalOf(
  facts: BoundaryFacts,
  { version, base }: WantedChanges,
): DraftRefusal | null {
  if (facts.releaseId === null) return { kind: 'no-map' };
  if (version !== facts.version) return { kind: 'stale' };
  const state = stateOf(facts);
  if (state === 'NONE') return { kind: 'no-draft' };
  if (state === 'OUT_OF_DATE') return { kind: 'out-of-date' };
  return base === fingerprintOf(facts.districts) ? null : { kind: 'other-base' };
}

/** ADM-04: a district may not lose all its buildings. One that has none already is no mistake. */
export const isEmptied = ({ now, after }: Pick<DistrictBuildings, 'now' | 'after'>) =>
  now > 0 && after === 0;

export const sizeOf = ({ buildings, streetSegments, areas }: ObjectNumbers) =>
  buildings + streetSegments + areas;

/** ADM-11: what of the counted changes prevents a publication. Both are empty when nothing does. */
export function obstaclesOf({ groups, buildings }: Pick<CountedChanges, 'groups' | 'buildings'>): {
  readonly outside: number;
  readonly emptiedDistrictIds: readonly string[];
} {
  return {
    outside: groups
      .filter((it) => it.toDistrictId === null)
      .reduce((sum, it) => sum + sizeOf(it), 0),
    emptiedDistrictIds: buildings.filter(isEmptied).map((it) => it.districtId),
  };
}
