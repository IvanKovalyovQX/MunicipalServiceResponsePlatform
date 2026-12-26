import {
  isOverdue,
  toLogActor,
  type Actor,
  type Complaint,
  type ComplaintStatus,
  type LocalizedName,
  type LogActor,
  type MediaFile,
  type StaffActor,
} from './complaint.ts';
import { commentProblem } from './comment.ts';
import { DomainError } from './errors.ts';
import { assertMediaCount, assertOwnFiles } from './media-rules.ts';
import { addHours, type Clock, type ComplaintSettings } from './settings.ts';

/** Why the system returned a complaint to the queue. */
export type ReleaseCause = 'BLOCKED' | 'ACCESS_CHANGED';

export type Command =
  | { readonly action: 'take' }
  /** By the assignee, or by the system when the assignee lost the access (STF-06). */
  | { readonly action: 'release'; readonly comment?: string; readonly cause?: ReleaseCause }
  /** By a portal admin. */
  | { readonly action: 'return'; readonly comment: string }
  | {
      readonly action: 'transfer';
      readonly category: {
        readonly id: string;
        readonly name: LocalizedName;
        readonly isEnabled: boolean;
      };
      readonly district: { readonly id: string; readonly name: LocalizedName };
      /** Name of the present district, for the log. */
      readonly fromDistrictName: LocalizedName;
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
  readonly action: Action | 'submit' | 'overdue' | 'moderate';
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
  /** Null for an action that depends on no setting. */
  readonly settings: ComplaintSettings | null;
  readonly clock: Clock;
}

/** Every allowed transition. An action that is missing for a status is forbidden. */
const TRANSITIONS: Readonly<Record<ComplaintStatus, Partial<Record<Action, ComplaintStatus>>>> = {
  OPEN: { take: 'IN_PROGRESS', transfer: 'OPEN', reject: 'REJECTED' },
  IN_PROGRESS: {
    release: 'OPEN',
    return: 'OPEN',
    transfer: 'OPEN',
    reject: 'REJECTED',
    close: 'CLOSED',
  },
  CLOSED: { reopen: 'OPEN' },
  REJECTED: {},
};

type Fields = Partial<Omit<Complaint, 'id' | 'status' | 'version'>>;
interface Effect {
  readonly fields: Fields;
  readonly payload: Readonly<Record<string, unknown>>;
}

/** Comments and reasons are kept for ever, so their form is checked here as well. */
export function readComment(value: string, name = 'comment'): string {
  const text = value.trim();
  if (text === '') {
    throw new DomainError('VALIDATION_FAILED', `${name} is required`, name, 'REQUIRED');
  }
  const problem = commentProblem(value);
  if (problem) throw new DomainError('VALIDATION_FAILED', name, name, problem);
  return text;
}
const readOptionalComment = (value: string | undefined) =>
  value === undefined || value.trim() === '' ? null : readComment(value);

function requireExecutor(actor: Actor): StaffActor {
  if (actor.type !== 'STAFF' || actor.role !== 'EXECUTOR') {
    throw new DomainError('FORBIDDEN', 'executors only');
  }
  return actor;
}

function requirePortalAdmin(actor: Actor): void {
  if (actor.type !== 'STAFF' || actor.role !== 'PORTAL_ADMIN') {
    throw new DomainError('FORBIDDEN', 'portal admins only');
  }
}

function requireAssignee(complaint: Complaint, actor: Actor): void {
  const { id } = requireExecutor(actor);
  if (id !== complaint.assigneeId) throw new DomainError('FORBIDDEN', 'assignee only');
}

/** ROLE-05: work in progress is not taken away by a colleague. */
function requireDecider(complaint: Complaint, actor: Actor): void {
  if (actor.type === 'STAFF' && actor.role === 'PORTAL_ADMIN') return;
  if (complaint.status === 'IN_PROGRESS') requireAssignee(complaint, actor);
  else requireExecutor(actor);
}

/** Who may do this with this complaint. Everything else is a rule of the action. */
function requirePerson(complaint: Complaint, action: Action, actor: Actor): void {
  switch (action) {
    case 'take':
      requireExecutor(actor);
      // An unrouted complaint has no unit whose executor could take it.
      if (complaint.unitId === null) throw new DomainError('FORBIDDEN', 'complaint is unrouted');
      return;
    case 'release':
      if (actor.type !== 'SYSTEM') requireAssignee(complaint, actor);
      return;
    case 'return':
      return requirePortalAdmin(actor);
    case 'transfer':
    case 'reject':
      return requireDecider(complaint, actor);
    case 'close':
      return requireAssignee(complaint, actor);
    case 'reopen':
      if (actor.type !== 'RESIDENT' || actor.id !== complaint.authorId) {
        throw new DomainError('FORBIDDEN', 'author only');
      }
  }
}

/** The version, the state and the person, in this order. Returns the status that follows. */
export function requireAllowed(
  complaint: Complaint,
  action: Action,
  actor: Actor,
  expectedVersion: number,
): ComplaintStatus {
  if (expectedVersion !== complaint.version) {
    throw new DomainError('VERSION_CONFLICT', `current version is ${complaint.version}`);
  }
  const status = TRANSITIONS[complaint.status][action];
  if (!status) throw new DomainError('INVALID_TRANSITION', `${action} from ${complaint.status}`);
  requirePerson(complaint, action, actor);
  return status;
}

const NOBODY = { assigneeId: null, assigneeRevision: null } as const;

/** Settings are never replaced by built-in values, so forgetting them is a mistake in the code. */
function known(settings: ComplaintSettings | null): ComplaintSettings {
  if (!settings) throw new Error('This action needs the settings of the city');
  return settings;
}

function applyCommand(
  complaint: Complaint,
  command: Command,
  { actor, settings }: TransitionContext,
  now: Date,
): Effect {
  switch (command.action) {
    case 'take': {
      const { id, revision } = requireExecutor(actor);
      return { fields: { assigneeId: id, assigneeRevision: revision }, payload: {} };
    }
    case 'release': {
      const { assigneeId } = complaint;
      if (actor.type === 'SYSTEM') {
        return { fields: NOBODY, payload: { assigneeId, cause: command.cause } };
      }
      const comment = readOptionalComment(command.comment);
      return { fields: NOBODY, payload: { assigneeId, comment } };
    }
    case 'return': {
      const comment = readComment(command.comment);
      return { fields: NOBODY, payload: { assigneeId: complaint.assigneeId, comment } };
    }
    case 'transfer': {
      const { category, district, unitId, fromDistrictName } = command;
      const comment = readComment(command.comment);
      const isSameCategory = category.id === complaint.categoryId;
      // LIF-08: only an unrouted complaint can be sent on as it is.
      if (isSameCategory && district.id === complaint.districtId && complaint.unitId !== null) {
        throw new DomainError('VALIDATION_FAILED', 'nothing would change', 'categoryId');
      }
      if (!isSameCategory && !category.isEnabled) {
        throw new DomainError('CATEGORY_DISABLED', 'the new category is disabled', 'categoryId');
      }
      if (unitId === null) throw new DomainError('NO_DEPARTMENT', 'no active unit', 'districtId');
      const from = {
        categoryId: complaint.categoryId,
        categoryName: complaint.categoryName,
        districtId: complaint.districtId,
        districtName: fromDistrictName,
        unitId: complaint.unitId,
      };
      const place = { categoryId: category.id, districtId: district.id, unitId };
      return {
        fields: { ...place, categoryName: category.name, ...NOBODY },
        payload: {
          from,
          to: { ...place, categoryName: category.name, districtName: district.name },
          comment,
        },
      };
    }
    case 'reject': {
      const comment = readComment(command.comment);
      const reason = known(settings).rejectionReasons.find(({ code }) => code === command.reason);
      if (!reason) throw new DomainError('VALIDATION_FAILED', 'unknown reason', 'reason');
      return {
        fields: { ...NOBODY, rejection: { ...reason, comment } },
        payload: { reason: reason.code, comment },
      };
    }
    case 'close': {
      const { evidence } = command;
      const comment = readOptionalComment(command.comment);
      assertOwnFiles(evidence, requireExecutor(actor).id);
      // An unfinished file could still fail, and would then prove nothing.
      if (evidence.length === 0 || evidence.some(({ status }) => status !== 'READY')) {
        throw new DomainError('EVIDENCE_REQUIRED', 'no processed evidence');
      }
      const rules = known(settings);
      assertMediaCount(evidence, rules);
      const resolutionNo = complaint.resolutionNo + 1;
      // A later change of the setting does not move the end (LIF-09).
      const reopenUntil = addHours(now, rules.reopenWindowHours);
      return {
        fields: { closedAt: now, reopenUntil, resolutionNo, closingComment: comment },
        payload: { resolutionNo, evidenceMediaIds: evidence.map(({ id }) => id), comment },
      };
    }
    case 'reopen': {
      const { reopenWindowHours, resolutionHours } = known(settings);
      const reason = readComment(command.reason, 'reason');
      const { closedAt } = complaint;
      if (!closedAt) throw new Error('A closed complaint has the time of its closing');
      if (now > (complaint.reopenUntil ?? addHours(closedAt, reopenWindowHours))) {
        throw new DomainError('REOPEN_WINDOW_EXPIRED', 'the time for reopening has ended');
      }
      return {
        fields: {
          ...NOBODY,
          closedAt: null,
          reopenUntil: null,
          closingComment: null,
          isPriority: false,
          slaStartedAt: now,
          dueAt: addHours(now, resolutionHours),
        },
        payload: { reason, closedAt: closedAt.toISOString() },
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
  const { actor, expectedVersion } = context;
  const status = requireAllowed(complaint, command.action, actor, expectedVersion);
  const now = context.clock.now();
  const { fields, payload } = applyCommand(complaint, command, context, now);
  const version = complaint.version + 1;
  return {
    complaint: { ...complaint, ...fields, status, version },
    log: {
      complaintId: complaint.id,
      actor: toLogActor(actor),
      action: command.action,
      fromStatus: complaint.status,
      toStatus: status,
      // Tells a repeat of a saved action from a request that came too late.
      payload: { ...payload, version },
      createdAt: now,
    },
  };
}

/** Whether the author may ask for it. Without a stored end, only asking tells. */
export const canReopen = ({ status, reopenUntil }: Complaint, now: Date): boolean =>
  status === 'CLOSED' && (reopenUntil === null || now <= reopenUntil);

/** Makes an overdue complaint a priority. Returns null if there is nothing to change. */
export function markOverdue(complaint: Complaint, clock: Clock): Change | null {
  const now = clock.now();
  if (complaint.isPriority || !isOverdue(complaint, now)) return null;
  return {
    // The version stays: it must not refuse the next action of a person (stage1-deadline D-01).
    complaint: { ...complaint, isPriority: true },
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
