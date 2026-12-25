import { isUuid } from '@msrp/service-kit';
import type { ListRequest } from '../application/complaint-reads.ts';
import { badRequest, forbidden, invalid } from '../application/problems.ts';
import { localDayOf } from '../domain/local-day.ts';
import type { FileChoice, ModerationRequest } from '../domain/moderation.ts';
import type { StaffRequest } from '../domain/repeat.ts';
import type { StaffAction, StaffMember } from '../domain/staff-access.ts';
import type { StaffFilters } from '../domain/staff-cursor.ts';
import {
  readFields,
  readFiles,
  readId,
  readNeededText,
  readPage,
  readText,
  readVersion,
  type RawQuery,
} from './requests.ts';

const STATUSES = ['active', 'OPEN', 'IN_PROGRESS', 'CLOSED', 'REJECTED'] as const;
const IDS = ['categoryId', 'districtId', 'unitId', 'cityId'] as const;
const DAYS = ['from', 'to'] as const;
const FLAGS = ['priority', 'mine', 'unrouted'] as const;
/** They mean something only within one city (DF-05). */
const OF_ONE_CITY = ['categoryId', 'districtId', 'unitId', 'from', 'to'] as const;

/** The filters that this person may use (spec 4.5). What is not valid comes before a refusal. */
export function readStaffList(
  query: RawQuery,
  staff: StaffMember,
): { readonly page: ListRequest; readonly filters: StaffFilters } {
  const { page, rest } = readPage(query);
  const known: readonly string[] = ['status', ...IDS, ...DAYS, ...FLAGS];
  if (Object.keys(rest).some((name) => !known.includes(name))) {
    throw badRequest('Unknown query parameter');
  }
  const status = STATUSES.find((it) => it === (rest.status ?? 'active'));
  if (!status) throw badRequest('status is not valid');
  const ids = readEach(IDS, rest, 'a UUID', (it) => (isUuid(it) ? it.toLowerCase() : null));
  const days = readEach(DAYS, rest, 'a date', (it) => (localDayOf(it, 'UTC') ? it : null));
  const flags = readEach(FLAGS, rest, 'true or false', (it) =>
    it === 'true' || it === 'false' ? it === 'true' : null,
  );
  if (days.from !== undefined && days.to !== undefined && days.from > days.to) {
    throw badRequest('from must not be after to');
  }
  if (flags.unrouted && ids.unitId !== undefined) {
    throw badRequest('unrouted and unitId exclude each other');
  }
  const filters: StaffFilters = { status, ...ids, ...days, ...flags };
  if (staff.role !== 'PLATFORM_ADMIN') {
    if (ids.cityId !== undefined) throw badRequest('cityId is only for platform admins');
  } else if (ids.cityId === undefined && OF_ONE_CITY.some((name) => filters[name] !== undefined)) {
    throw badRequest(`cityId is needed with ${OF_ONE_CITY.join(', ')}`);
  }
  const isExecutor = staff.role === 'EXECUTOR';
  if ((flags.unrouted && isExecutor) || (flags.mine && !isExecutor)) throw forbidden();
  return { page, filters };
}

/** A repeated parameter comes as an array, which is not valid. */
function readEach<const Name extends string, Value>(
  names: readonly Name[],
  query: RawQuery,
  kind: string,
  read: (value: string) => Value | null,
): Partial<Record<Name, Value>> {
  const found: Partial<Record<Name, Value>> = {};
  for (const name of names) {
    const given = query[name];
    if (given === undefined) continue;
    const value = typeof given === 'string' ? read(given) : null;
    if (value === null) throw badRequest(`${name} must be ${kind}`);
    found[name] = value;
  }
  return found;
}

/** The city whose units are asked for. */
export function readUnitsCity(query: RawQuery, { role, cityId }: StaffMember): string {
  const { cityId: wanted, ...rest } = query;
  if (Object.keys(rest).length > 0) throw badRequest('Unknown query parameter');
  if (role === 'PLATFORM_ADMIN') {
    if (!isUuid(wanted)) throw badRequest('cityId must be a UUID');
    return wanted.toLowerCase();
  }
  if (wanted !== undefined) throw badRequest('cityId is only for platform admins');
  if (cityId === null) throw forbidden();
  return cityId;
}

const MAX_CODE = 64;

function readReason(value: unknown): string {
  if (value === undefined || value === '') throw invalid('reason', 'REQUIRED');
  if (typeof value !== 'string' || value.length > MAX_CODE) throw invalid('reason');
  return value;
}

const BODY: Readonly<Record<StaffAction, readonly string[]>> = {
  take: ['version'],
  release: ['version', 'comment'],
  transfer: ['version', 'categoryId', 'districtId', 'comment'],
  reject: ['version', 'reason', 'comment'],
  close: ['version', 'evidenceMediaIds', 'comment'],
};

export function readStaffAction(
  action: StaffAction,
  body: unknown,
  { role }: StaffMember,
): { readonly version: number; readonly wish: StaffRequest } {
  const fields = readFields(body, BODY[action]);
  return { version: readVersion(fields.version), wish: readWish(action, fields, role) };
}

function readWish(
  action: StaffAction,
  fields: Record<string, unknown>,
  role: StaffMember['role'],
): StaffRequest {
  switch (action) {
    case 'take':
      return { action };
    case 'release': {
      // An admin takes work away from somebody, and has to say why (STF-06).
      if (role === 'PORTAL_ADMIN') {
        return { action: 'return', comment: readNeededText('comment', fields.comment) };
      }
      const comment = readText('comment', fields.comment);
      return { action, ...(comment !== undefined && { comment }) };
    }
    case 'transfer':
      return {
        ...{ action, categoryId: readId('categoryId', fields.categoryId) },
        ...{ districtId: readId('districtId', fields.districtId) },
        comment: readNeededText('comment', fields.comment),
      };
    case 'reject':
      return {
        action,
        reason: readReason(fields.reason),
        comment: readNeededText('comment', fields.comment),
      };
    case 'close': {
      const evidenceMediaIds = readFiles('evidenceMediaIds', fields.evidenceMediaIds);
      const comment = readText('comment', fields.comment);
      return { action, evidenceMediaIds, ...(comment !== undefined && { comment }) };
    }
  }
}

const CHOICES = ['SHOW', 'HIDE'] as const;

/** PRV-04, PRV-06. What the choices mean for this complaint is for the domain to decide. */
export function readDecision(body: unknown): ModerationRequest {
  const fields = readFields(body, ['moderationVersion', 'text', 'files', 'comment']);
  const moderationVersion = readVersion(fields.moderationVersion, 'moderationVersion', 0);
  const text = CHOICES.find((it) => it === fields.text);
  if (fields.text !== undefined && !text) throw invalid('text');
  const files = readChoices(fields.files);
  if (!text && files.length === 0) throw invalid('text', 'REQUIRED');
  const comment = readText('comment', fields.comment);
  return { moderationVersion, files, ...(text && { text }), ...(comment && { comment }) };
}

function readChoices(value: unknown): FileChoice[] {
  if (value === undefined) return [];
  if (!Array.isArray(value)) throw invalid('files');
  return value.map((it: unknown, index) => {
    const name = `files[${index}]`;
    if (typeof it !== 'object' || it === null || Object.keys(it).length !== 2) throw invalid(name);
    const { id, hidden } = it as Record<string, unknown>;
    if (!isUuid(id) || typeof hidden !== 'boolean') throw invalid(name);
    return { id: id.toLowerCase(), hidden };
  });
}
