import type {
  AdminCity,
  BoundaryDraft,
  CityBoundaryPublication,
  LocalizedText,
  PublishedDistrict,
} from '@msrp/contracts';
import { isRunning } from './boundary-publication.ts';

export interface FollowFacts {
  readonly data: BoundaryDraft;
  readonly hasSource: boolean;
  /** The districts that this tab has unsaved changes of. */
  readonly unsaved: readonly { readonly districtId: string }[];
  /** A save, a discard, a confirmation, a request or a reading is under way. */
  readonly isBusy: boolean;
  /** Nothing when it is not known. */
  readonly state: CityBoundaryPublication | undefined;
}
/** What an entry of the list says about an edited district, and what can be done with it. */
export interface FollowEntry {
  readonly isWaiting: boolean;
  readonly action?: 'follow' | 'withdraw';
  /** Why there is no button. Nothing while that is not known, or for a moment only. */
  readonly why?: 'noOsm' | 'noSource' | 'job' | 'inDraft' | 'unsaved';
}

/** ADM-04: nothing for a district that nobody edited. */
export function followOf(
  { districtId, edited }: PublishedDistrict,
  { data, hasSource, unsaved, isBusy, state }: FollowFacts,
): FollowEntry | undefined {
  if (!edited) return undefined;
  const isWaiting = edited.followRequestedAt !== undefined;
  if (!isWaiting && !edited.canFollow) return { isWaiting, why: hasSource ? 'noOsm' : 'noSource' };
  if (!state) return { isWaiting };
  if (state.otherJob || isRunning(state.publication)) return { isWaiting, why: 'job' };
  if (!isWaiting) {
    const isIn = (list: readonly { readonly districtId: string }[] = []) =>
      list.some((it) => it.districtId === districtId);
    if (isIn(data.draft?.districts)) return { isWaiting, why: 'inDraft' };
    if (isIn(unsaved)) return { isWaiting, why: 'unsaved' };
  }
  return isBusy ? { isWaiting } : { isWaiting, action: isWaiting ? 'withdraw' : 'follow' };
}

/** What is asked for. It stays what was seen, whatever is read meanwhile. */
export interface WantedFollow {
  readonly districtId: string;
  readonly name: LocalizedText;
  readonly follow: boolean;
  readonly version: number;
}
export interface AskedFollow extends WantedFollow {
  readonly neighbours: readonly LocalizedText[];
  readonly osmGone: { readonly dataDate?: string } | undefined;
  readonly reportWaits: boolean;
  readonly timeZone: string;
}
export function askedFollowOf(
  city: Pick<AdminCity, 'timezone'>,
  data: BoundaryDraft,
  { districtId, name, edited }: PublishedDistrict,
  state: CityBoundaryPublication | undefined,
): AskedFollow | undefined {
  if (!edited || !state) return undefined;
  const beside = new Set(edited.neighbourIds);
  return {
    ...{ districtId, name, version: edited.version, osmGone: edited.osmGone },
    follow: edited.followRequestedAt === undefined,
    neighbours: data.districts.filter((it) => beside.has(it.districtId)).map((it) => it.name),
    ...{ reportWaits: state.reportWaits, timeZone: city.timezone },
  };
}

/** Publishing the draft ends what these wait for. */
export function endedBy({ draft, districts }: BoundaryDraft): readonly LocalizedText[] {
  const drafted = new Set(draft?.districts.map(({ districtId }) => districtId));
  return districts
    .filter(({ districtId, edited }) => edited?.followRequestedAt && drafted.has(districtId))
    .map(({ name }) => name);
}
