import type {
  StaffComplaintItem,
  StaffComplaintLogEntry,
  StaffComplaintUnit,
} from '@msrp/contracts';
import type { CityUnit } from '@msrp/contracts/internal';
import type { Complaint, LocalizedName } from '../domain/complaint.ts';
import type { LogEntry } from '../domain/transitions.ts';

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
});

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
/** What staff may read of a payload. A reopening keeps its text elsewhere. */
interface Payload {
  readonly comment?: string | null;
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
  const { comment, cause, evidenceMediaIds, from, to } = payloadOf(entry);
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
