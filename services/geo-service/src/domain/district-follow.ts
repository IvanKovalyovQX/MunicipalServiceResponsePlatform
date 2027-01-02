import type { FieldError } from '@msrp/contracts';
import type { LocalizedText } from './map.ts';

/** A shown district, read after everything that could change it was locked. */
export interface FollowFacts {
  readonly districtId: string;
  readonly name: LocalizedText;
  readonly version: number;
  readonly osmId: number | null;
  /** The mark of an edited district. Null when OpenStreetMap decides about it. */
  readonly editedAt: Date | null;
  readonly requestedAt: Date | null;
  /** The saved draft changes it, also a draft that is out of date. */
  readonly isInDraft: boolean;
}
/** `version` is that of the district as the admin saw it. */
export interface WantedFollow {
  readonly follow: boolean;
  readonly version: number;
}
export type FollowRefusal =
  'unknown-district' | 'stale' | 'other-state' | 'no-osm-id' | 'no-source' | 'in-draft';

/** A new border ends the request, because its mark is later. */
export const waitsSince = ({
  editedAt,
  requestedAt,
}: Pick<FollowFacts, 'editedAt' | 'requestedAt'>): Date | null =>
  editedAt && requestedAt && requestedAt > editedAt ? requestedAt : null;

/** ADM-04: why it cannot be asked or taken back, in the order in which an admin has to act. */
export function followRefusalOf(
  facts: FollowFacts | null,
  { follow, version }: WantedFollow,
  hasSource: boolean,
): FollowRefusal | null {
  if (!facts) return 'unknown-district';
  if (version !== facts.version) return 'stale';
  if (!facts.editedAt || follow === (waitsSince(facts) !== null)) return 'other-state';
  if (!follow) return null;
  if (facts.osmId === null) return 'no-osm-id';
  if (!hasSource) return 'no-source';
  return facts.isInDraft ? 'in-draft' : null;
}

/** Later than the mark, also when the clock of the import process is ahead. */
export const requestTime = (editedAt: Date, now: Date): Date =>
  now > editedAt ? now : new Date(editedAt.getTime() + 1);

export type ReadFollow =
  | { readonly kind: 'wanted'; readonly wanted: WantedFollow }
  | { readonly kind: 'wrong-fields'; readonly errors: readonly FieldError[] }
  | { readonly kind: 'wrong-body'; readonly detail: string };

const MAX_VERSION = 2_147_483_646;

export function readFollow(body: unknown): ReadFollow {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    return { kind: 'wrong-body', detail: 'A JSON object is needed' };
  }
  const { follow, version, ...others } = body as Readonly<Record<string, unknown>>;
  if (Object.keys(others).length > 0) {
    return { kind: 'wrong-body', detail: 'Only follow and version are accepted' };
  }
  const isVersion =
    typeof version === 'number' &&
    Number.isInteger(version) &&
    version >= 1 &&
    version <= MAX_VERSION;
  if (typeof follow === 'boolean' && isVersion) {
    return { kind: 'wanted', wanted: { follow, version } };
  }
  const faultIn = (field: string, value: unknown): FieldError => ({
    ...{ field, reason: value === undefined ? 'REQUIRED' : 'INVALID' },
  });
  return {
    kind: 'wrong-fields',
    errors: [
      ...(typeof follow === 'boolean' ? [] : [faultIn('follow', follow)]),
      ...(isVersion ? [] : [faultIn('version', version)]),
    ],
  };
}
