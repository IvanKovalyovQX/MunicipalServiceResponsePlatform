import { ProblemError } from '@msrp/service-kit';
import type { PageRequest } from '../domain/page.ts';

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 100;

const invalid = (detail: string) =>
  new ProblemError(400, 'VALIDATION_FAILED', 'Invalid request', detail);

export function parseUuid(name: string, value: string): string {
  if (!UUID.test(value)) throw invalid(`${name} must be a UUID`);
  return value;
}

export function encodeCursor(afterId: string | null): string | null {
  return afterId === null ? null : Buffer.from(afterId).toString('base64url');
}

/** Query values are `unknown`: Express also produces arrays and nested objects. */
export function parsePageRequest(query: { cursor?: unknown; limit?: unknown }): PageRequest {
  const { cursor, limit } = query;
  let afterId: string | null = null;
  if (cursor !== undefined) {
    afterId = typeof cursor === 'string' ? Buffer.from(cursor, 'base64url').toString() : '';
    if (!UUID.test(afterId)) throw invalid('cursor is not valid');
  }
  if (limit === undefined) return { afterId, limit: DEFAULT_LIMIT };
  const parsed = typeof limit === 'string' && /^\d{1,3}$/.test(limit) ? Number(limit) : 0;
  if (parsed < 1 || parsed > MAX_LIMIT) throw invalid(`limit must be from 1 to ${MAX_LIMIT}`);
  return { afterId, limit: parsed };
}
