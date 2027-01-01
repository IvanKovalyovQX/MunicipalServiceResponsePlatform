import type { LocalizedText } from '@msrp/contracts';

export interface PublishedDistrict {
  readonly id: string;
  readonly name: LocalizedText;
}

/** It has a map and was never open: geo-service tells only this service about it. */
export interface PreparedCity {
  readonly id: string;
  readonly districts: readonly PublishedDistrict[];
}

export type ReadFailure = 'UNREACHABLE' | 'TIMEOUT' | 'STATUS' | 'NOT_FOUND' | 'INVALID';

/** A list that could not be read completely. Nothing may be concluded from it. */
export class IncompleteReadError extends Error {
  constructor(
    readonly reason: ReadFailure,
    readonly status?: number,
  ) {
    super(reason);
  }
}

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;
const isText = (value: unknown): value is string => typeof value === 'string' && value !== '';
const invalid = () => new IncompleteReadError('INVALID');

export interface RawPage {
  readonly items: readonly unknown[];
  readonly nextCursor: string | null;
}

export function readPage(body: unknown): RawPage {
  if (!isRecord(body) || !Array.isArray(body.items)) throw invalid();
  const { nextCursor } = body;
  // An absent cursor is not the last page: the answer has changed its shape.
  if (nextCursor !== null && !isText(nextCursor)) throw invalid();
  return { items: body.items as unknown[], nextCursor };
}

export function readCityId(item: unknown): string {
  if (!isRecord(item) || typeof item.id !== 'string' || !UUID.test(item.id)) throw invalid();
  return item.id;
}

export function readDistrict(item: unknown): PublishedDistrict {
  const id = readCityId(item);
  const { name } = item as { name?: unknown };
  if (!isRecord(name) || !isText(name.uk) || !isText(name.en)) throw invalid();
  return { id, name: { uk: name.uk, en: name.en } };
}

/** One wrong city or district makes the whole answer wrong. */
export function readPreparedCities(body: unknown): PreparedCity[] {
  if (!isRecord(body) || !Array.isArray(body.items)) throw invalid();
  const cities = (body.items as unknown[]).map((item) => {
    const id = readCityId(item);
    const { districts } = item as { districts?: unknown };
    if (!Array.isArray(districts)) throw invalid();
    return { id, districts: (districts as unknown[]).map(readDistrict) };
  });
  requireDistinct(cities.map(({ id }) => id));
  requireDistinct(cities.flatMap(({ districts }) => districts.map(({ id }) => id)));
  return cities;
}

/** The same ID twice means that the pages do not fit together. */
export function requireDistinct(ids: readonly string[]): void {
  if (new Set(ids).size !== ids.length) throw invalid();
}

/**
 * A run counts when the city list was complete, and at least one city could be applied. An empty
 * list is a valid answer.
 */
export const isSuccessful = (run: { readonly cities: number; readonly applied: number }) =>
  run.cities === 0 || run.applied > 0;
