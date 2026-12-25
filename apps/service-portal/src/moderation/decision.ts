import type { ModerateComplaint, StaffComplaint, StaffComplaintFile } from '@msrp/contracts';
import { ApiError } from '@msrp/ui/http';

export type Choice = 'SHOW' | 'HIDE';
export const CHOICES = ['SHOW', 'HIDE'] as const;
/** The place of the description among the choices. Files stand under their IDs. */
export const TEXT = 'text';

/** An unfinished decision about one complaint. */
export interface DecisionDraft {
  /** Only what the person has chosen. Everything else follows the complaint. */
  readonly choices: Readonly<Record<string, Choice>>;
  readonly comment: string;
  readonly isSending?: boolean;
  /** It is unknown whether this was saved. Sent again as it is, the server recognises it (MT-1). */
  readonly unconfirmed?: ModerateComplaint;
  /** What stands at the fields after the last attempt. */
  readonly problems?: DecisionProblems;
  /** Why the last request failed, if that is about no field. */
  readonly error?: unknown;
}
export const NO_DECISION: DecisionDraft = { choices: {}, comment: '' };

/** It was sent, and nobody has said yet what became of it. */
export const isOutcomeUnknown = (draft: DecisionDraft): boolean =>
  draft.isSending === true || draft.unconfirmed !== undefined;
export const isDecisionUnsent = (draft: DecisionDraft): boolean =>
  isOutcomeUnknown(draft) || draft.comment.trim() !== '' || Object.keys(draft.choices).length > 0;

type Card = Pick<
  StaffComplaint,
  | ('files' | 'evidence' | 'earlierEvidence' | 'closedAt')
  | ('moderationStatus' | 'moderationVersion')
>;

export interface Item {
  readonly key: string;
  /** What the public sees now. Undefined while nobody has decided. */
  readonly present: Choice | undefined;
  readonly chosen: Choice | undefined;
}
export interface FileItem extends Item {
  readonly file: StaffComplaintFile;
  /** The list that the file is counted in. */
  readonly among: readonly StaffComplaintFile[];
  /** Of the closing that it proves. Only for evidence. */
  readonly closedAt?: string;
}
export interface Items {
  readonly text: Item;
  readonly files: readonly FileItem[];
  readonly evidence: readonly FileItem[];
}

const isReady = ({ status }: StaffComplaintFile) => status === 'READY';
const stateOf = (isHidden: boolean): Choice => (isHidden ? 'HIDE' : 'SHOW');

/** Everything that can be shown or hidden, with what is chosen for it now. */
export function itemsOf(card: Card, { choices }: DecisionDraft): Items {
  const isWaiting = card.moderationStatus === 'PENDING';
  const item = (key: string, present: Choice | undefined): Item => ({
    ...{ key, present, chosen: choices[key] ?? present },
  });
  const textState = stateOf(card.moderationStatus === 'TEXT_HIDDEN');
  const rounds = [
    { closedAt: card.closedAt, files: card.evidence },
    ...card.earlierEvidence.map(({ closedAt, files }) => ({ closedAt, files })),
  ];
  return {
    text: item(TEXT, isWaiting ? undefined : textState),
    files: card.files.filter(isReady).map((file) => ({
      ...item(file.id, isWaiting ? undefined : stateOf(file.isHidden)),
      ...{ file, among: card.files },
    })),
    // Evidence is public from the start, so it always has a state (PRV-06).
    evidence: rounds.flatMap(({ closedAt, files }) =>
      files.filter(isReady).map((file) => ({
        ...item(file.id, stateOf(file.isHidden)),
        ...{ file, among: files, closedAt },
      })),
    ),
  };
}

/** DF-3: until then nothing of the resident can be decided. */
export const isProcessing = ({ files }: Pick<Card, 'files'>): boolean =>
  files.some(({ status }) => status === 'PROCESSING' || status === 'UPLOADING');

const isChanged = ({ present, chosen }: Item) => chosen !== undefined && chosen !== present;
/** Only then the reason is asked for, and only then the server accepts one (D-13). */
export const needsComment = ({ evidence }: Items): boolean =>
  evidence.some((item) => isChanged(item) && item.chosen === 'HIDE');
export const hasChanges = ({ text, files, evidence }: Items): boolean =>
  [text, ...files, ...evidence].some(isChanged);

export interface DecisionProblems {
  /** Keys of what has no choice yet. */
  readonly missing: readonly string[];
  readonly comment?: 'missing' | 'long' | 'invalid';
}
const COMMENT_MAX = 1000;

/** Everything that is known to be wrong before sending. Null when it can be sent. */
export function findDecisionProblems(items: Items, comment: string): DecisionProblems | null {
  const content = [items.text, ...items.files];
  // The first decision is about everything of the resident together, or about evidence only.
  const isAboutContent = content.some(isChanged) || !items.evidence.some(isChanged);
  const missing = isAboutContent
    ? content.filter(({ chosen }) => chosen === undefined).map(({ key }) => key)
    : [];
  const length = [...comment.trim()].length;
  let problem: DecisionProblems['comment'];
  if (needsComment(items)) {
    if (length === 0) problem = 'missing';
    else if (length > COMMENT_MAX) problem = 'long';
  }
  if (missing.length === 0 && !problem) return null;
  return { missing, ...(problem && { comment: problem }) };
}

/** Only what changes. The first decision about the resident's content names all of it. */
export function decisionBody(
  items: Items,
  comment: string,
  moderationVersion: number,
): ModerateComplaint {
  const files = [...items.files, ...items.evidence]
    .filter(isChanged)
    .map(({ key, chosen }) => ({ id: key, hidden: chosen === 'HIDE' }));
  return {
    moderationVersion,
    ...(isChanged(items.text) && { text: items.text.chosen }),
    ...(files.length > 0 && { files }),
    ...(needsComment(items) && { comment: comment.trim() }),
  };
}

export type DecisionRefusal = 'decided' | 'processing' | 'changed' | 'notAllowed' | 'unconfirmed';
/** A refusal that is about the complaint, or an outcome that nobody knows. */
export function decisionRefusal(error: unknown): DecisionRefusal | null {
  if (!(error instanceof ApiError) || error.status >= 500) return 'unconfirmed';
  if (error.code === 'VERSION_CONFLICT') return 'decided';
  if (error.errors.some(({ reason }) => reason === 'FILE_PROCESSING')) return 'processing';
  if (error.code === 'INVALID_TRANSITION' || error.code === 'CONFLICT') return 'changed';
  return error.code === 'FORBIDDEN' ? 'notAllowed' : null;
}

const HOUR_MS = 3_600_000;
/** How long a complaint has waited: hours in the first two days, then days (W-07). */
export function waitingFor(createdAt: string, now: number) {
  const hours = Math.max(0, Math.floor((now - Date.parse(createdAt)) / HOUR_MS));
  return hours < 48
    ? ({ unit: 'waitingHours', number: hours } as const)
    : ({ unit: 'waitingDays', number: Math.floor(hours / 24) } as const);
}
