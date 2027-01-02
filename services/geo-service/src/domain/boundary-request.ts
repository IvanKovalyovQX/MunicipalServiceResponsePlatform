import type { FieldError, FieldReason, Outline, Position } from '@msrp/contracts';
import { isSamePosition, rounded } from './outline.ts';

export const MAX_DISTRICTS = 100;
export const MAX_POSITIONS = 10_000;
const MAX_VERSION = 2_147_483_646;
const BASE = /^[0-9a-f]{64}$/;
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

export interface SentOutline {
  readonly districtId: string;
  readonly outline: Outline;
}
/** The whole draft as an admin wants it. Nothing of the received objects is kept in it. */
export interface WantedDraft {
  readonly version: number;
  readonly base: string;
  readonly districts: readonly SentOutline[];
}
export type ReadDraft =
  | { readonly kind: 'wanted'; readonly wanted: WantedDraft }
  | { readonly kind: 'wrong-fields'; readonly errors: readonly FieldError[] }
  | { readonly kind: 'wrong-body'; readonly detail: string };

type Fields = Readonly<Record<string, unknown>>;
const isObject = (value: unknown): value is Fields =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const hasOnly = (value: Fields, names: readonly string[]) =>
  Object.keys(value).every((name) => names.includes(name));
const isCount = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= MAX_VERSION;
const list = (value: unknown): readonly unknown[] => (Array.isArray(value) ? value : []);

/** In all rings, the closing ones included, and also in what is wrong in another way. */
function countPositions(districts: readonly unknown[]): number {
  let count = 0;
  for (const district of districts) {
    const outline = isObject(district) ? district.outline : undefined;
    const areas = list(isObject(outline) ? outline.coordinates : undefined);
    for (const area of areas) for (const ring of list(area)) count += list(ring).length;
  }
  return count;
}

function readPosition(value: unknown): Position | null {
  if (!Array.isArray(value) || value.length !== 2) return null;
  const [longitude, latitude] = value as unknown[];
  if (typeof longitude !== 'number' || typeof latitude !== 'number') return null;
  // Not a number and the infinities fail here too.
  if (!(Math.abs(longitude) <= 180 && Math.abs(latitude) <= 90)) return null;
  return [rounded(longitude), rounded(latitude)];
}

/** Each of them or null. An empty list is not a shape. */
function readAll<T>(value: unknown, read: (item: unknown) => T | null): T[] | null {
  if (!Array.isArray(value) || value.length === 0) return null;
  const found: T[] = [];
  for (const item of value as unknown[]) {
    const one = read(item);
    if (one === null) return null;
    found.push(one);
  }
  return found;
}

/** A ring that is open stays wrong: closing it could draw a side that nobody wanted. */
function readRing(value: unknown): Position[] | null {
  const ring = readAll(value, readPosition);
  if (!ring || ring.length < 4 || !isSamePosition(ring[0]!, ring.at(-1)!)) return null;
  return new Set(ring.map(String)).size < 3 ? null : ring;
}

function readOutline(value: unknown): Outline | null {
  if (!isObject(value) || !hasOnly(value, ['type', 'coordinates'])) return null;
  if (value.type !== 'MultiPolygon') return null;
  const coordinates = readAll(value.coordinates, (area) => readAll(area, readRing));
  return coordinates && { type: 'MultiPolygon', coordinates };
}

const fault = (field: string, reason: FieldReason, districtId?: string): FieldError => ({
  ...{ field, reason, ...(districtId !== undefined && { districtId }) },
});
/** Of a field that has to be there. */
const faultIn = (field: string, value: unknown, districtId?: string) =>
  fault(field, value === undefined ? 'REQUIRED' : 'INVALID', districtId);

function readDistricts(districts: readonly unknown[], errors: FieldError[]): SentOutline[] {
  const seen = new Set<string>();
  return districts.flatMap((district, index) => {
    const field = `districts.${index}`;
    if (!isObject(district) || !hasOnly(district, ['districtId', 'outline'])) {
      errors.push(fault(field, 'INVALID'));
      return [];
    }
    const sentId = district.districtId;
    const id = typeof sentId === 'string' ? sentId.toLowerCase() : '';
    const districtId = UUID.test(id) ? id : undefined;
    if (districtId === undefined) errors.push(faultIn(`${field}.districtId`, sentId));
    else if (seen.has(districtId)) {
      errors.push(fault(`${field}.districtId`, 'INVALID', districtId));
    } else seen.add(districtId);

    const outline = readOutline(district.outline);
    if (!outline) errors.push(faultIn(`${field}.outline`, district.outline, districtId));
    return districtId !== undefined && outline ? [{ districtId, outline }] : [];
  });
}

/** ADM-03: the form of a saved draft. Whether the shapes are proper areas is checked after it. */
export function readDraft(body: unknown): ReadDraft {
  if (!isObject(body)) return { kind: 'wrong-body', detail: 'A JSON object is needed' };
  if (!hasOnly(body, ['version', 'base', 'districts'])) {
    return { kind: 'wrong-body', detail: 'Only version, base and districts are accepted' };
  }
  const { version, base, districts } = body;
  const sent = list(districts);
  const tooLong = (field: string): ReadDraft => ({
    ...{ kind: 'wrong-fields', errors: [fault(field, 'TOO_LONG')] },
  });
  if (sent.length > MAX_DISTRICTS) return tooLong('districts');
  if (countPositions(sent) > MAX_POSITIONS) return tooLong('districts.points');

  const errors: FieldError[] = [];
  const isVersion = isCount(version);
  const isBase = typeof base === 'string' && BASE.test(base);
  if (!isVersion) errors.push(faultIn('version', version));
  if (!isBase) errors.push(faultIn('base', base));
  if (!Array.isArray(districts)) errors.push(faultIn('districts', districts));
  const read = readDistricts(sent, errors);
  if (!isVersion || !isBase || errors.length > 0) return { kind: 'wrong-fields', errors };
  return { kind: 'wanted', wanted: { version, base, districts: read } };
}

export type ReadConfirmation =
  | {
      readonly kind: 'wanted';
      readonly wanted: { version: number; base: string; releaseId: string; newProblems: number };
    }
  | Exclude<ReadDraft, { kind: 'wanted' }>;

/** What an admin saw before confirming. No outline and no other number is accepted. */
export function readConfirmation(body: unknown): ReadConfirmation {
  if (!isObject(body)) return { kind: 'wrong-body', detail: 'A JSON object is needed' };
  if (!hasOnly(body, ['version', 'base', 'releaseId', 'newProblems'])) {
    const detail = 'Only version, base, releaseId and newProblems are accepted';
    return { kind: 'wrong-body', detail };
  }
  const { version, base, releaseId: sentId, newProblems } = body;
  const releaseId = typeof sentId === 'string' ? sentId.toLowerCase() : '';
  const isBase = typeof base === 'string' && BASE.test(base);
  const isRelease = UUID.test(releaseId);
  if (isCount(version) && isBase && isRelease && isCount(newProblems)) {
    return { kind: 'wanted', wanted: { version, base, releaseId, newProblems } };
  }
  const errors: FieldError[] = [];
  if (!isCount(version)) errors.push(faultIn('version', version));
  if (!isBase) errors.push(faultIn('base', base));
  if (!isRelease) errors.push(faultIn('releaseId', sentId));
  if (!isCount(newProblems)) errors.push(faultIn('newProblems', newProblems));
  return { kind: 'wrong-fields', errors };
}

export type ReadWantedChanges =
  | { readonly kind: 'wanted'; readonly wanted: { version: number; base: string } }
  | { readonly kind: 'wrong-fields'; readonly errors: readonly FieldError[] };

/** The draft and the map whose changes an admin wants to see, from the address of the request. */
export function readWantedChanges({ version, base }: Fields): ReadWantedChanges {
  const errors: FieldError[] = [];
  const number = typeof version === 'string' && /^\d{1,10}$/.test(version) ? Number(version) : -1;
  const isVersion = number >= 0 && number <= MAX_VERSION;
  const isBase = typeof base === 'string' && BASE.test(base);
  if (!isVersion) errors.push(faultIn('version', version));
  if (!isBase) errors.push(faultIn('base', base));
  return isVersion && isBase
    ? { kind: 'wanted', wanted: { version: number, base } }
    : { kind: 'wrong-fields', errors };
}
