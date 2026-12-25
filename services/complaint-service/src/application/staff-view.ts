import type {
  MediaFailure,
  StaffComplaintFile,
  StaffComplaintItem,
  StaffComplaintLogEntry,
  StaffComplaintUnit,
  StaffEarlierEvidence,
} from '@msrp/contracts';
import type { CityUnit } from '@msrp/contracts/internal';
import { isReopened, type Complaint, type LocalizedName } from '../domain/complaint.ts';
import type { ModerationChange } from '../domain/moderation.ts';
import type { LogEntry } from '../domain/transitions.ts';
import type { ComplaintFile, Round } from '../domain/visibility.ts';
import { closingOf, toFileView, type ClosingsByNo, type LinksById } from './complaint-view.ts';

export type UnitsById = ReadonlyMap<string, CityUnit>;
export type NamesById = ReadonlyMap<string, string>;

export function toUnitView(id: string | null, units: UnitsById): StaffComplaintUnit | null {
  if (id === null) return null;
  const { name, active } = units.get(id) ?? {};
  return { id, ...(name && { name }), ...(active !== undefined && { active }) };
}

/** Built from named fields. Never the author, or who the assignee is. */
export const toStaffItem = (
  complaint: Complaint,
  staffId: string,
  units: UnitsById,
): StaffComplaintItem => ({
  id: complaint.id,
  number: complaint.number,
  version: complaint.version,
  status: complaint.status,
  isPriority: complaint.isPriority,
  category: { id: complaint.categoryId, name: complaint.categoryName },
  object: complaint.objectSnapshot,
  districtId: complaint.districtId,
  unit: toUnitView(complaint.unitId, units),
  assigned: assignedTo(complaint, staffId),
  createdAt: complaint.createdAt.toISOString(),
  dueAt: complaint.dueAt.toISOString(),
  ...(complaint.closedAt && { closedAt: complaint.closedAt.toISOString() }),
  timeZone: complaint.cityTimezone,
  cityId: complaint.cityId,
  ...(isReopened(complaint) && { reopened: true }),
});

/** With its ID, which a decision names, and the flag that everybody at work may see. */
export const toStaffFile = (file: ComplaintFile, links: LinksById): StaffComplaintFile => ({
  id: file.id,
  ...toFileView(file, links),
  status: file.status,
  ...(file.reason !== null && { reason: file.reason as MediaFailure }),
  isHidden: file.isHidden,
});

export function toStaffRound(
  round: Round,
  closings: ClosingsByNo,
  links: LinksById,
): StaffEarlierEvidence {
  const { closedAt, comment } = closingOf(round, closings);
  return {
    closedAt: closedAt.toISOString(),
    ...(comment !== null && { closingComment: comment }),
    files: round.files.map((file) => toStaffFile(file, links)),
  };
}

function assignedTo({ assigneeId }: Complaint, staffId: string): StaffComplaintItem['assigned'] {
  if (assigneeId === null) return 'NONE';
  return assigneeId === staffId ? 'ME' : 'OTHER';
}

/** One side of a transfer, as the domain wrote it. */
interface Place {
  readonly categoryId: string;
  readonly categoryName: LocalizedName;
  readonly districtId: string;
  readonly districtName: LocalizedName;
  readonly unitId: string | null;
}
/** What staff may read of a payload. */
interface Payload {
  readonly comment?: string | null;
  /** Of a rejection a code, of a reopening the words of the author. */
  readonly reason?: string;
  readonly changes?: readonly ModerationChange[];
  readonly cause?: StaffComplaintLogEntry['cause'];
  readonly evidenceMediaIds?: readonly string[];
  readonly from?: Place;
  readonly to?: Place;
}
const payloadOf = ({ payload }: LogEntry) => payload as Payload;

/** Every unit that the history names. */
export const unitsIn = (log: readonly LogEntry[]): string[] =>
  log
    .map(payloadOf)
    .flatMap(({ from, to }) => [from?.unitId, to?.unitId])
    .filter((id) => typeof id === 'string');

/** A resident is never named, and has no ID in the log (PRV-07). */
export function toLogView(
  entry: LogEntry,
  { rejection }: Complaint,
  names: NamesById,
  units: UnitsById,
): StaffComplaintLogEntry {
  const { actor, action, fromStatus, toStatus, createdAt } = entry;
  const { comment, reason, changes, cause, evidenceMediaIds, from, to } = payloadOf(entry);
  const name = actor.type === 'STAFF' ? names.get(actor.id) : undefined;
  return {
    at: createdAt.toISOString(),
    action,
    actor: actor.type,
    ...(name !== undefined && { name }),
    ...(fromStatus && { fromStatus }),
    toStatus,
    ...(comment && { comment }),
    // A rejection is final, so there is only one.
    ...(action === 'reject' &&
      rejection && { reason: { code: rejection.code, name: rejection.name } }),
    ...(action === 'reopen' && reason !== undefined && { reopenReason: reason }),
    ...(changes && { changes: [...changes] }),
    ...(from && to && toMoveView(from, to, units)),
    ...(evidenceMediaIds && { evidenceCount: evidenceMediaIds.length }),
    ...(cause && { cause }),
  };
}

const toMoveView = (from: Place, to: Place, units: UnitsById) => ({
  ...(from.categoryId !== to.categoryId && {
    category: { from: from.categoryName, to: to.categoryName },
  }),
  ...(from.districtId !== to.districtId && {
    district: { from: from.districtName, to: to.districtName },
  }),
  ...(from.unitId !== to.unitId && {
    unit: { from: toUnitView(from.unitId, units), to: toUnitView(to.unitId, units) },
  }),
});
