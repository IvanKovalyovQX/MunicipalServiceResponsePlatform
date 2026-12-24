import { createHash } from 'node:crypto';
import { ProblemError } from '@msrp/service-kit';
import { parseQuery, type ParsedQuery, type SearchLimits } from '../domain/search-text.ts';
import { parseUuid } from './pagination.ts';

const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 50;
/** Nobody reads this far, and every further page costs the database more. */
const MAX_OFFSET = 10_000;

const invalid = (detail: string) =>
  new ProblemError(400, 'VALIDATION_FAILED', 'Invalid request', detail);

export function parseLimit(value: unknown, byDefault: number, max: number): number {
  if (value === undefined) return byDefault;
  const limit = typeof value === 'string' && /^\d{1,3}$/.test(value) ? Number(value) : 0;
  if (limit < 1 || limit > max) throw invalid(`limit must be from 1 to ${max}`);
  return limit;
}

/** Ties a cursor to its search, so that it cannot continue another one. */
const fingerprint = (cityId: string, q: string) =>
  createHash('sha256').update(`${cityId}\n${q}`).digest('base64url').slice(0, 12);

export const encodeSearchCursor = (cityId: string, q: string, offset: number): string =>
  Buffer.from(`${fingerprint(cityId, q)}.${offset}`).toString('base64url');

function parseCursor(cursor: unknown, cityId: string, q: string): number {
  if (cursor === undefined) return 0;
  const text = typeof cursor === 'string' ? Buffer.from(cursor, 'base64url').toString() : '';
  const match = /^([\w-]{12})\.(\d{1,5})$/.exec(text);
  const offset = Number(match?.[2]);
  if (match?.[1] !== fingerprint(cityId, q) || offset < 1 || offset > MAX_OFFSET) {
    throw invalid('cursor is not valid');
  }
  return offset;
}

export interface SearchParameters {
  readonly cityId: string;
  readonly q: string;
  readonly query: Extract<ParsedQuery, { problem: null }>;
  readonly offset: number;
  readonly limit: number;
}

/** Everything is checked here, before the database is asked. Values are never repeated in errors. */
export function parseSearchRequest(
  input: Readonly<Record<string, unknown>>,
  limits: SearchLimits,
): SearchParameters {
  const cityId = parseUuid('cityId', typeof input.cityId === 'string' ? input.cityId : '');
  const limit = parseLimit(input.limit, DEFAULT_LIMIT, MAX_LIMIT);
  if (typeof input.q !== 'string') throw invalid('q must be given once');
  const query = parseQuery(input.q, limits);
  if (query.problem !== null) throw invalid(`q is not valid: ${query.problem}`);
  return { cityId, q: input.q, query, limit, offset: parseCursor(input.cursor, cityId, input.q) };
}

export const nextSearchCursor = (
  { cityId, q, offset, limit }: SearchParameters,
  hasMore: boolean,
): string | null =>
  hasMore && offset + limit <= MAX_OFFSET ? encodeSearchCursor(cityId, q, offset + limit) : null;
