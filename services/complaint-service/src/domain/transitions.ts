import {
  isOverdue,
  toLogActor,
  type Actor,
  type Complaint,
  type ComplaintStatus,
  type LogActor,
  type MediaFile,
} from './complaint.ts';
import { DomainError } from './errors.ts';
import { assertMediaCount, assertOwnFiles } from './media-rules.ts';
import { addHours, type Clock, type ComplaintSettings } from './settings.ts';

export type Command =
  | { readonly action: 'take' }
  | { readonly action: 'release' }
  | {
      readonly action: 'transfer';
      readonly categoryId: string;
      readonly districtId: string;
      /** Result of routing by the new category and district. */
      readonly unitId: string | null;
      readonly comment: string;
    }
  | { readonly action: 'reject'; readonly reason: string; readonly comment: string }
  | { readonly action: 'close'; readonly evidence: readonly MediaFile[]; readonly comment?: string }
  | { readonly action: 'reopen'; readonly reason: string };
export type Action = Command['action'];

/** A line of the complaint log. The payload can hold comments, so it is never sent in events. */
export interface LogEntry {
  readonly complaintId: string;
  readonly actor: LogActor;
  readonly action: Action | 'submit' | 'overdue';
  /** Null for a new complaint. */
  readonly fromStatus: ComplaintStatus | null;
  readonly toStatus: ComplaintStatus;
  readonly payload: Readonly<Record<string, unknown>>;
  readonly createdAt: Date;
}
export interface Change {
  readonly complaint: Complaint;
  readonly log: LogEntry;
}
export interface TransitionContext {
  readonly actor: Actor;
  /** The version the user saw. */
  readonly expectedVersion: number;
  readonly settings: ComplaintSettings;
  readonly clock: Clock;
}

/** Every allowed transition. An action that is missing for a status is forbidden. */
const TRANSITIONS: Readonly<Record<ComplaintStatus, Partial<Record<Action, ComplaintStatus>>>> = {
  OPEN: { take: 'IN_PROGRESS', transfer: 'OPEN', reject: 'REJECTED' },
  IN_PROGRESS: { release: 'OPEN', transfer: 'OPEN', reject: 'REJECTED', close: 'CLOSED' },
  CLOSED: { reopen: 'OPEN' },
  REJECTED: {},
};

type Fields = Partial<Omit<Complaint, 'id' | 'status' | 'version'>>;
interface Effect {
  readonly fields: Fields;
  readonly payload: Readonly<Record<string, unknown>>;
}

function requireText(value: string, name: string): string {
  const text = value.trim();
  if (text === '') throw new DomainError('VALIDATION_FAILED', `${name} is required`);
  return text;
}

function requireStaff(actor: Actor): string {
  if (actor.type !== 'STAFF') throw new DomainError('FORBIDDEN', 'staff only');
  return actor.id;
}

function requireAssignee(complaint: Complaint, actor: Actor): string {
  const staffId = requireStaff(actor);
  if (staffId !== complaint.assigneeId) throw new DomainError('FORBIDDEN', 'assignee only');
  return staffId;
}

function applyCommand(
  complaint: Complaint,
  command: Command,
  { actor, settings }: TransitionContext,
  now: Date,
): Effect {
  switch (command.action) {
    case 'take': {
      // An unrouted complaint has no unit whose executor could take it.
      if (complaint.unitId === null) throw new DomainError('FORBIDDEN', 'complaint is unrouted');
      return { fields: { assigneeId: requireStaff(actor) }, payload: {} };
    }
    case 'release': {
      // The system releases complaints of a blocked staff member.
      if (actor.type !== 'SYSTEM') requireAssignee(complaint, actor);
      return { fields: { assigneeId: null }, payload: { assigneeId: complaint.assigneeId } };
    }
    case 'transfer': {
      requireStaff(actor);
      const { categoryId, districtId, unitId } = command;
      const comment = requireText(command.comment, 'comment');
      if (categoryId === complaint.categoryId && districtId === complaint.districtId) {
        throw new DomainError('VALIDATION_FAILED', 'a new category or district is required');
      }
      const from = {
        categoryId: complaint.categoryId,
        districtId: complaint.districtId,
        unitId: complaint.unitId,
      };
      const to = { categoryId, districtId, unitId };
      return { fields: { ...to, assigneeId: null }, payload: { from, to, comment } };
    }
    case 'reject': {
      requireStaff(actor);
      const comment = requireText(command.comment, 'comment');
      const reason = settings.rejectionReasons.find(({ code }) => code === command.reason);
      if (!reason) throw new DomainError('VALIDATION_FAILED', 'unknown rejection reason');
      return {
        fields: { assigneeId: null, rejection: { ...reason, comment } },
        payload: { reason: reason.code, comment },
      };
    }
    case 'close': {
      const staffId = requireAssignee(complaint, actor);
      const { evidence, comment } = command;
      assertOwnFiles(evidence, staffId);
      if (!evidence.some(({ status }) => status === 'READY')) {
        throw new DomainError('EVIDENCE_REQUIRED', 'no processed evidence');
      }
      assertMediaCount(evidence, settings);
      const resolutionNo = complaint.resolutionNo + 1;
      return {
        fields: { closedAt: now, resolutionNo, closingComment: comment?.trim() || null },
        payload: { resolutionNo, evidenceMediaIds: evidence.map(({ id }) => id), comment },
      };
    }
    case 'reopen': {
      if (actor.type !== 'RESIDENT' || actor.id !== complaint.authorId) {
        throw new DomainError('FORBIDDEN', 'author only');
      }
      const reason = requireText(command.reason, 'reason');
      const { closedAt } = complaint;
      if (!closedAt || now > addHours(closedAt, settings.reopenWindowHours)) {
        throw new DomainError('REOPEN_WINDOW_EXPIRED', `${settings.reopenWindowHours} hours`);
      }
      return {
        fields: {
          assigneeId: null,
          closedAt: null,
          closingComment: null,
          isPriority: false,
          slaStartedAt: now,
          dueAt: addHours(now, settings.resolutionHours),
        },
        payload: { reason },
      };
    }
  }
}

/**
 * The only way to change a complaint's status. The caller checks the role, city and unit first,
 * and saves the complaint, the log entry and the event in one transaction.
 */
export function transition(
  complaint: Complaint,
  command: Command,
  context: TransitionContext,
): Change {
  if (context.expectedVersion !== complaint.version) {
    throw new DomainError('VERSION_CONFLICT', `current version is ${complaint.version}`);
  }
  const status = TRANSITIONS[complaint.status][command.action];
  if (!status) {
    throw new DomainError('INVALID_TRANSITION', `${command.action} from ${complaint.status}`);
  }
  const now = context.clock.now();
  const { fields, payload } = applyCommand(complaint, command, context, now);
  return {
    complaint: { ...complaint, ...fields, status, version: complaint.version + 1 },
    log: {
      complaintId: complaint.id,
      actor: toLogActor(context.actor),
      action: command.action,
      fromStatus: complaint.status,
      toStatus: status,
      payload,
      createdAt: now,
    },
  };
}

/** Makes an overdue complaint a priority. Returns null if there is nothing to change. */
export function markOverdue(complaint: Complaint, clock: Clock): Change | null {
  const now = clock.now();
  if (complaint.isPriority || !isOverdue(complaint, now)) return null;
  return {
    complaint: { ...complaint, isPriority: true, version: complaint.version + 1 },
    log: {
      complaintId: complaint.id,
      actor: { type: 'SYSTEM' },
      action: 'overdue',
      fromStatus: complaint.status,
      toStatus: complaint.status,
      payload: {},
      createdAt: now,
    },
  };
}
