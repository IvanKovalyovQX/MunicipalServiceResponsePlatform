import type { GeoObject } from '@msrp/contracts';
import type {
  CityFilters,
  CityState,
  CityUnit,
  MediaFacts,
  MediaLinks,
  SubmissionRules,
} from '@msrp/contracts/internal';

export type Dependency = 'geo' | 'catalog' | 'media' | 'identity';

/** Another service did not answer in time, or not with an answer that it may give. */
export class OutageError extends Error {
  constructor(
    readonly dependency: Dependency,
    override readonly cause?: unknown,
    /** It did answer, but with this status. */
    readonly status?: number,
  ) {
    super(`${dependency} is unavailable`);
  }
}

export interface PublishedCity {
  readonly id: string;
  readonly timezone: string;
}

/** Every call ends after `limitMs` with an `OutageError`. */
export interface Geo {
  /** Null for an unknown object and for one whose city is not published. */
  object(id: string, limitMs: number): Promise<GeoObject | null>;
  /** For new complaints: only these take any. */
  publishedCities(limitMs: number): Promise<PublishedCity[]>;
  /** Every city, also those that the public may not see. */
  allCities(limitMs: number): Promise<CityState[]>;
}

export interface Catalog {
  rules(
    route: { readonly cityId: string; readonly categoryId: string; readonly districtId: string },
    limitMs: number,
  ): Promise<SubmissionRules>;
  /** Every unit, also inactive ones. Null for a city that the catalog does not know. */
  units(cityId: string, limitMs: number): Promise<CityUnit[] | null>;
  /** Every category and the active districts. Null for a city that the catalog does not know. */
  filters(cityId: string, limitMs: number): Promise<CityFilters | null>;
}

export interface Identity {
  /** Names by ID, without those that are not known. */
  staffNames(ids: readonly string[], limitMs: number): Promise<ReadonlyMap<string, string>>;
}

/** What files are attached to: a complaint, or one closing of it. */
export type Attachment =
  | { readonly complaintId: string; readonly purpose: 'REPORT' }
  | { readonly complaintId: string; readonly purpose: 'EVIDENCE'; readonly resolutionNo: number };

export interface AttachWish {
  /** Reports are files of residents, evidence is of staff. */
  readonly attachment: Attachment;
  readonly ownerId: string;
  readonly cityId: string;
  readonly mediaIds: readonly string[];
}
/** `position` is the first file that cannot be attached, when media-service names it. */
export interface AttachRefusal {
  readonly position: number | null;
}

export interface Media {
  facts(ids: readonly string[], limitMs: number): Promise<MediaFacts[]>;
  /** All files or none. Repeating it for the same attachment changes nothing. */
  attach(wish: AttachWish, limitMs: number): Promise<MediaFacts[] | AttachRefusal>;
  /** Files that are not attached exactly like this are left alone. */
  release(attachment: Attachment, ids: readonly string[], limitMs: number): Promise<void>;
  links(complaintId: string, ids: readonly string[], limitMs: number): Promise<MediaLinks[]>;
}

/** One call to another service. */
export const CALL_MS = 1_500;
