import type { SubmitComplaint } from '@msrp/contracts';
import { isUuid } from '@msrp/service-kit';
import type { ListRequest } from '../application/complaint-reads.ts';
import { badRequest, invalid } from '../application/problems.ts';
import { descriptionProblem } from '../domain/submit.ts';

const MAX_FILES = 30;
const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 100;
const FIELDS = ['objectId', 'categoryId', 'description', 'mediaIds'];

function readId(name: string, value: unknown): string {
  if (value === undefined) throw invalid(name, 'REQUIRED');
  if (!isUuid(value)) throw invalid(name);
  return value.toLowerCase();
}

/** Two headers with this name arrive as one value, which is then not a UUID. */
export const readKey = (value: string | undefined) => readId('Idempotency-Key', value);

/** CMP-02. A field that the contract does not name is an error, not ignored. */
export function readSubmission(body: unknown): SubmitComplaint {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    throw badRequest('A JSON object is needed');
  }
  const { objectId, categoryId, description, mediaIds, ...others } = body as Record<
    string,
    unknown
  >;
  // The name is the client's own text, so it is not repeated.
  if (Object.keys(others).length > 0) throw badRequest(`Only ${FIELDS.join(', ')} are accepted`);
  const ids = {
    objectId: readId('objectId', objectId),
    categoryId: readId('categoryId', categoryId),
  };
  if (description === undefined) throw invalid('description', 'REQUIRED');
  if (typeof description !== 'string') throw invalid('description');
  const problem = descriptionProblem(description);
  if (problem) throw invalid('description', problem);
  if (mediaIds === undefined) throw invalid('mediaIds', 'REQUIRED');
  if (!Array.isArray(mediaIds) || !mediaIds.every(isUuid)) throw invalid('mediaIds');
  if (mediaIds.length === 0) throw invalid('mediaIds', 'REQUIRED');
  const files = mediaIds.map((id) => id.toLowerCase());
  if (files.length > MAX_FILES || new Set(files).size < files.length) throw invalid('mediaIds');
  return { ...ids, description, mediaIds: files };
}

type RawQuery = Readonly<Record<string, unknown>>;

/** Lists refuse parameters that they do not know, and repeated ones, which come as an array. */
export function readList<const Name extends string>(
  query: RawQuery,
  ...filters: Name[]
): { readonly page: ListRequest; readonly ids: Partial<Record<Name, string>> } {
  const { cursor = null, limit = String(DEFAULT_LIMIT), ...rest } = query;
  if (cursor !== null && typeof cursor !== 'string') throw badRequest('cursor is not valid');
  const count = typeof limit === 'string' && /^\d{1,3}$/.test(limit) ? Number(limit) : 0;
  if (count < 1 || count > MAX_LIMIT) throw badRequest(`limit must be from 1 to ${MAX_LIMIT}`);
  const names: readonly string[] = filters;
  const ids: Partial<Record<string, string>> = {};
  for (const [name, value] of Object.entries(rest)) {
    if (!names.includes(name)) throw badRequest('Unknown query parameter');
    if (!isUuid(value)) throw badRequest(`${name} must be a UUID`);
    ids[name] = value.toLowerCase();
  }
  return { page: { cursor, limit: count }, ids: ids };
}
