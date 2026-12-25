import type { ReopenComplaint, SubmitComplaint } from '@msrp/contracts';
import { isUuid } from '@msrp/service-kit';
import type { ListRequest } from '../application/complaint-reads.ts';
import type { ReportedResult } from '../application/email-reads.ts';
import { badRequest, invalid } from '../application/problems.ts';
import { commentProblem } from '../domain/comment.ts';
import { descriptionProblem } from '../domain/submit.ts';

const MAX_FILES = 30;
const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 100;
const FIELDS = ['objectId', 'categoryId', 'description', 'mediaIds'];

/** A JSON object with no other fields than these. */
export function readFields(body: unknown, names: readonly string[]): Record<string, unknown> {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    throw badRequest('A JSON object is needed');
  }
  const unknown = Object.keys(body).find((name) => !names.includes(name));
  if (unknown !== undefined) {
    // The name is the client's own text, so it is only repeated when it looks like a name.
    if (/^[A-Za-z]{1,32}$/.test(unknown)) throw invalid(unknown);
    throw badRequest(`Only ${names.join(', ')} are accepted`);
  }
  return body as Record<string, unknown>;
}

const MAX_VERSION = 2_147_483_646;

export function readVersion(value: unknown, name = 'version', least = 1): number {
  if (value === undefined) throw invalid(name, 'REQUIRED');
  if (typeof value !== 'number' || !Number.isInteger(value)) throw invalid(name);
  if (value < least || value > MAX_VERSION) throw invalid(name);
  return value;
}

/** Undefined for a text of spaces only. */
export function readText(name: string, value: unknown): string | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== 'string') throw invalid(name);
  const problem = commentProblem(value);
  if (problem) throw invalid(name, problem);
  return value.trim() || undefined;
}

export function readNeededText(name: string, value: unknown): string {
  const text = readText(name, value);
  if (text === undefined) throw invalid(name, 'REQUIRED');
  return text;
}

/** LIF-09. */
export function readReopening(body: unknown): ReopenComplaint {
  const { version, reason } = readFields(body, ['version', 'reason']);
  return { version: readVersion(version), reason: readNeededText('reason', reason) };
}

export function readId(name: string, value: unknown): string {
  if (value === undefined) throw invalid(name, 'REQUIRED');
  if (!isUuid(value)) throw invalid(name);
  return value.toLowerCase();
}

/** Two headers with this name arrive as one value, which is then not a UUID. */
export const readKey = (value: string | undefined) => readId('Idempotency-Key', value);

/** CMP-02. A field that the contract does not name is an error, not ignored. */
export function readSubmission(body: unknown): SubmitComplaint {
  const { objectId, categoryId, description, mediaIds } = readFields(body, FIELDS);
  const ids = {
    objectId: readId('objectId', objectId),
    categoryId: readId('categoryId', categoryId),
  };
  if (description === undefined) throw invalid('description', 'REQUIRED');
  if (typeof description !== 'string') throw invalid('description');
  const problem = descriptionProblem(description);
  if (problem) throw invalid('description', problem);
  const files = readFiles('mediaIds', mediaIds);
  if (files.length === 0) throw invalid('mediaIds', 'REQUIRED');
  return { ...ids, description, mediaIds: files };
}

/** Different IDs, perhaps none. */
export function readFiles(name: string, value: unknown): string[] {
  if (value === undefined) throw invalid(name, 'REQUIRED');
  if (!Array.isArray(value) || !value.every(isUuid)) throw invalid(name);
  const files = value.map((id) => id.toLowerCase());
  if (files.length > MAX_FILES || new Set(files).size < files.length) throw invalid(name);
  return files;
}

export type RawQuery = Readonly<Record<string, unknown>>;

/** The page of a list, and the parameters that are left. */
export function readPage(query: RawQuery): { readonly page: ListRequest; readonly rest: RawQuery } {
  const { cursor = null, limit = String(DEFAULT_LIMIT), ...rest } = query;
  if (cursor !== null && typeof cursor !== 'string') throw badRequest('cursor is not valid');
  const count = typeof limit === 'string' && /^\d{1,3}$/.test(limit) ? Number(limit) : 0;
  if (count < 1 || count > MAX_LIMIT) throw badRequest(`limit must be from 1 to ${MAX_LIMIT}`);
  return { page: { cursor, limit: count }, rest };
}

/** Lists refuse parameters that they do not know, and repeated ones, which come as an array. */
export function readList<const Name extends string>(
  query: RawQuery,
  ...filters: Name[]
): { readonly page: ListRequest; readonly ids: Partial<Record<Name, string>> } {
  const { page, rest } = readPage(query);
  const names: readonly string[] = filters;
  const ids: Partial<Record<string, string>> = {};
  for (const [name, value] of Object.entries(rest)) {
    if (!names.includes(name)) throw badRequest('Unknown query parameter');
    if (!isUuid(value)) throw badRequest(`${name} must be a UUID`);
    ids[name] = value.toLowerCase();
  }
  return { page, ids: ids };
}

/** Which result of a complaint an email is about. */
export function readResult(query: RawQuery): ReportedResult {
  const { event, resolutionNo, ...rest } = query;
  if (Object.keys(rest).length > 0) throw badRequest('Unknown query parameter');
  if (event === 'closed') {
    if (typeof resolutionNo !== 'string' || !/^[1-9]\d{0,8}$/.test(resolutionNo)) {
      throw invalid('resolutionNo');
    }
    return { event, resolutionNo: Number(resolutionNo) };
  }
  if (resolutionNo !== undefined) throw invalid('resolutionNo');
  if (event !== 'received' && event !== 'rejected') throw invalid('event');
  return { event };
}
