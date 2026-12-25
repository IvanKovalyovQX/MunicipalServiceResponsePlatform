import type { GeoObject } from '@msrp/contracts';
import type { MediaFacts, MediaLinks, SubmissionRules } from '@msrp/contracts/internal';

export type Dependency = 'geo' | 'catalog' | 'media';

/** Another service did not answer in time, or not with an answer that it may give. */
export class OutageError extends Error {
  constructor(
    readonly dependency: Dependency,
    override readonly cause?: unknown,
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
  publishedCities(limitMs: number): Promise<PublishedCity[]>;
}

export interface Catalog {
  rules(
    route: { readonly cityId: string; readonly categoryId: string; readonly districtId: string },
    limitMs: number,
  ): Promise<SubmissionRules>;
}

export interface AttachWish {
  readonly complaintId: string;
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
  /** All files or none. Repeating it for the same complaint changes nothing. */
  attach(wish: AttachWish, limitMs: number): Promise<MediaFacts[] | AttachRefusal>;
  /** Files that are not attached to this complaint are left alone. */
  release(complaintId: string, ids: readonly string[], limitMs: number): Promise<void>;
  links(complaintId: string, ids: readonly string[], limitMs: number): Promise<MediaLinks[]>;
}

/** One call to another service. */
export const CALL_MS = 1_500;
