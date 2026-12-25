import { toLogActor, type Complaint, type StaffActor } from './complaint.ts';
import { DomainError } from './errors.ts';
import type { Clock } from './settings.ts';
import { readComment, type LogEntry } from './transitions.ts';
import type { ComplaintFile } from './visibility.ts';

export interface FileChoice {
  readonly id: string;
  readonly hidden: boolean;
}
export interface ModerationRequest {
  /** The one that the person saw. */
  readonly moderationVersion: number;
  readonly text?: 'SHOW' | 'HIDE';
  readonly files?: readonly FileChoice[];
  readonly comment?: string;
}

type State = 'NOT_DECIDED' | 'SHOWN' | 'HIDDEN';
export interface ModerationChange {
  readonly target: 'TEXT' | 'FILE' | 'EVIDENCE';
  /** Absent for the text. */
  readonly fileId?: string;
  readonly from: State;
  readonly to: Exclude<State, 'NOT_DECIDED'>;
}
export interface Decision {
  readonly complaint: Complaint;
  /** Only the files that the decision changes. */
  readonly files: readonly FileChoice[];
  readonly log: LogEntry;
}

const TEXT_STATE: Readonly<Record<Complaint['moderationStatus'], State>> = {
  PENDING: 'NOT_DECIDED',
  APPROVED: 'SHOWN',
  TEXT_HIDDEN: 'HIDDEN',
};
const TEXT_STATUS = { SHOW: 'APPROVED', HIDE: 'TEXT_HIDDEN' } as const;
const toState = (isHidden: boolean) => (isHidden ? 'HIDDEN' : 'SHOWN');
const wrong = (field: string, reason?: 'REQUIRED') =>
  new DomainError('VALIDATION_FAILED', field, field, reason);

/**
 * PRV-04, PRV-06: what the public sees. It changes neither the status nor `version`, so it never
 * gets in the way of the work. Null when nothing would change (W-01).
 */
export function moderate(
  complaint: Complaint,
  all: readonly ComplaintFile[],
  request: ModerationRequest,
  { actor, clock }: { readonly actor: StaffActor; readonly clock: Clock },
): Decision | null {
  if (actor.role !== 'PORTAL_ADMIN') throw new DomainError('FORBIDDEN', 'portal admins only');
  if (request.moderationVersion !== complaint.moderationVersion) {
    const present = complaint.moderationVersion;
    throw new DomainError('VERSION_CONFLICT', `current moderation version is ${present}`);
  }
  if (complaint.status === 'REJECTED') throw new DomainError('INVALID_TRANSITION', 'rejected');

  const { text, files: choices = [] } = request;
  const changes = changesOf(complaint, checkChoices(complaint, all, request), request);
  const comment = checkComment(request.comment, changes);
  if (changes.length === 0) return null;

  const moderationVersion = complaint.moderationVersion + 1;
  const moderationStatus = text ? TEXT_STATUS[text] : complaint.moderationStatus;
  return {
    complaint: { ...complaint, moderationVersion, moderationStatus },
    files: changes.flatMap(({ fileId, to }) =>
      fileId === undefined ? [] : [{ id: fileId, hidden: to === 'HIDDEN' }],
    ),
    log: {
      complaintId: complaint.id,
      actor: toLogActor(actor),
      action: 'moderate',
      fromStatus: complaint.status,
      toStatus: complaint.status,
      // Without `version`: repeats of other actions are looked up by it (C-5). `request` is what
      // a repeat of this decision is compared with.
      payload: { moderationVersion, request: { text, files: choices }, changes, comment },
      createdAt: clock.now(),
    },
  };
}

/** The named files, in the order of the request. */
function checkChoices(
  { moderationStatus }: Complaint,
  all: readonly ComplaintFile[],
  { text, files: choices = [] }: ModerationRequest,
): ComplaintFile[] {
  const byId = new Map(all.map((file) => [file.id, file]));
  const reports = all.filter(({ kind }) => kind === 'REPORT');
  const isNamed = ({ id }: ComplaintFile) => choices.some((choice) => choice.id === id);
  const isContentNamed = text !== undefined || reports.some(isNamed);
  if (isContentNamed && reports.some(({ status }) => status === 'PROCESSING')) {
    throw new DomainError('FILE_PROCESSING', 'a file is still being processed', 'files');
  }
  const seen = new Set<string>();
  const named = choices.map(({ id }, index) => {
    const file = byId.get(id);
    if (file?.status !== 'READY' || seen.has(id)) throw wrong(`files[${index}]`);
    seen.add(id);
    return file;
  });
  if (isContentNamed && moderationStatus === 'PENDING') {
    if (text === undefined) throw wrong('text', 'REQUIRED');
    const isMissing = (file: ComplaintFile) => file.status === 'READY' && !isNamed(file);
    if (reports.some(isMissing)) throw wrong('files', 'REQUIRED');
  }
  return named;
}

function changesOf(
  { moderationStatus }: Complaint,
  named: readonly ComplaintFile[],
  { text, files: choices = [] }: ModerationRequest,
): ModerationChange[] {
  const changes: ModerationChange[] = [];
  if (text) {
    changes.push({
      ...{ target: 'TEXT', from: TEXT_STATE[moderationStatus], to: toState(text === 'HIDE') },
    });
  }
  named.forEach(({ id, kind, isHidden }, index) => {
    const isEvidence = kind === 'EVIDENCE';
    const isUndecided = !isEvidence && moderationStatus === 'PENDING';
    changes.push({
      target: isEvidence ? 'EVIDENCE' : 'FILE',
      fileId: id,
      from: isUndecided ? 'NOT_DECIDED' : toState(isHidden),
      to: toState(choices[index]?.hidden === true),
    });
  });
  return changes.filter(({ from, to }) => from !== to);
}

/** D-13, W-02: hiding evidence needs a comment, and nothing else takes one. */
function checkComment(
  given: string | undefined,
  changes: readonly ModerationChange[],
): string | null {
  const hides = changes.some(({ target, to }) => target === 'EVIDENCE' && to === 'HIDDEN');
  if (hides) return readComment(given ?? '');
  if (given === undefined || given.trim() === '') return null;
  throw wrong('comment');
}
