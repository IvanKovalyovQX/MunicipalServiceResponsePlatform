import type { CityLimits, StaffComplaint, StaffComplaintAction } from '@msrp/contracts';
import { fileOverLimit, type DraftFile, type DraftFiles } from '@msrp/ui/complaints';
import { ApiError } from '@msrp/ui/http';
import type { ActionBodies } from '../api.ts';

/** Taking needs no form. */
export type FormAction = Exclude<StaffComplaintAction, 'take'>;
export const FORM_ACTIONS = ['close', 'release', 'transfer', 'reject'] as const;

export interface FormValue {
  readonly comment: string;
  /** Code of a rejection reason. */
  readonly reason: string;
  /** Empty while the present ones are kept. */
  readonly categoryId: string;
  readonly districtId: string;
}
export type Place = Pick<FormValue, 'categoryId' | 'districtId'>;
export const EMPTY: FormValue = { comment: '', reason: '', categoryId: '', districtId: '' };

export interface FormDraft {
  readonly value: FormValue;
  /** Only for closing. */
  readonly files?: DraftFiles;
  readonly isSending?: boolean;
  /**
   * It is unknown whether the request with this version was saved. Sent again with the same one,
   * the server recognises it.
   */
  readonly sentVersion?: number;
  /**
   * What the person had chosen, while `value` names the category and district that were sent. After
   * a definite answer an unchosen one follows the complaint again.
   */
  readonly chosen?: Place;
  /** What stands at the fields after the last attempt. */
  readonly problems?: Problems;
  /** Why the last request failed, if that is about no field. */
  readonly error?: unknown;
}

/** Everything unfinished about one complaint. */
export interface ComplaintDraft {
  /** As it was last seen: it may stop being available while the form is open. */
  readonly card: StaffComplaint;
  readonly open: FormAction | null;
  readonly forms: Readonly<Partial<Record<FormAction, FormDraft>>>;
}

export const formsOf = ({ forms }: ComplaintDraft): [FormAction, FormDraft][] =>
  FORM_ACTIONS.flatMap((action): [FormAction, FormDraft][] => {
    const form = forms[action];
    return form ? [[action, form]] : [];
  });

/** Something would be lost, or it is not known yet what became of it. */
export const isFormUnsent = ({ value, files, isSending, sentVersion }: FormDraft): boolean =>
  isSending === true ||
  sentVersion !== undefined ||
  Object.values(value).some((it: string) => it.trim() !== '') ||
  (files?.current().length ?? 0) > 0;
export const isUnsent = (draft: ComplaintDraft): boolean =>
  formsOf(draft).some(([, form]) => isFormUnsent(form));

const COMMENT_MAX = 1000;
const lengthOf = (text: string) => [...text.trim()].length;
/** The author of the complaint reads it. Every other comment is for staff. */
export const isForResident = (action: FormAction) => action === 'reject' || action === 'close';

export const FIELDS = [
  ...(['reason', 'categoryId', 'districtId', 'comment', 'evidenceMediaIds'] as const),
] as const;
export type FormField = (typeof FIELDS)[number];
type PlainText =
  | ('comment' | 'commentLong' | 'reason' | 'reasonGone')
  | ('unchanged' | 'categoryGone' | 'noDepartment')
  | ('noFiles' | 'filesFailed' | 'filesNotReady');
export type FieldProblem =
  | { readonly text: PlainText | 'invalid' }
  | { readonly text: 'fileGone' | 'tooMany'; readonly file: DraftFile };
export type Problems = Readonly<Partial<Record<FormField, FieldProblem>>>;

/** The category and district that the person sees chosen. */
export const placeOf = ({ categoryId, districtId }: FormValue, card: StaffComplaint) => ({
  categoryId: categoryId || card.category.id,
  districtId: districtId || card.districtId,
});

/** While a request is out or its outcome unknown, the form says exactly what was sent. */
export const withSentPlace = (form: FormDraft, card: StaffComplaint): FormDraft => ({
  ...form,
  value: { ...form.value, ...placeOf(form.value, card) },
  chosen: form.chosen ?? { categoryId: form.value.categoryId, districtId: form.value.districtId },
});
export const withChosenPlace = ({ chosen, ...form }: FormDraft): FormDraft =>
  form.sentVersion === undefined
    ? { ...form, value: { ...form.value, ...chosen } }
    : { ...form, chosen };

/** Everything that is known to be wrong before sending. */
export function findProblems(
  action: FormAction,
  { value, sentVersion }: FormDraft,
  card: StaffComplaint,
  needsComment: boolean,
): Problems {
  const problems: Partial<Record<FormField, FieldProblem>> = {};
  const length = lengthOf(value.comment);
  if (length > COMMENT_MAX) problems.comment = { text: 'commentLong' };
  else if (length === 0 && needsComment) problems.comment = { text: 'comment' };
  if (action === 'reject' && !value.reason) problems.reason = { text: 'reason' };
  if (action === 'transfer' && card.unit && sentVersion === undefined) {
    const { categoryId, districtId } = placeOf(value, card);
    // After an unknown outcome the complaint may already be where it was sent.
    if (categoryId === card.category.id && districtId === card.districtId) {
      problems.categoryId = { text: 'unchanged' };
    }
  }
  return problems;
}

/** Why the complaint cannot be closed with these files yet (LIF-05). */
export function evidenceGap(
  files: readonly DraftFile[],
): 'noFiles' | 'filesFailed' | 'filesNotReady' | null {
  if (files.length === 0) return 'noFiles';
  if (files.some(({ state }) => state.status.endsWith('FAILED'))) return 'filesFailed';
  return files.every(({ state }) => state.status === 'READY') ? null : 'filesNotReady';
}

/**
 * What the server refused, at the field it is about. Null when it is about none.
 * `limits`: as they are after a refusal for too many files.
 */
export function refusedFields(
  error: unknown,
  files: readonly DraftFile[],
  limits?: CityLimits,
): Problems | null {
  if (!(error instanceof ApiError)) return null;
  const { code, errors } = error;
  if (code === 'CATEGORY_DISABLED') return { categoryId: { text: 'categoryGone' } };
  const extra = fileOverLimit(files, limits);
  if (code === 'MEDIA_LIMIT_EXCEEDED' && extra) {
    return { evidenceMediaIds: { text: 'tooMany', file: extra } };
  }
  for (const { field, reason } of errors) {
    if (field === 'reason') return { reason: { text: 'reasonGone' } };
    if (field === 'categoryId') return { categoryId: { text: 'unchanged' } };
    if (field === 'districtId') {
      return { districtId: { text: reason === 'NO_DEPARTMENT' ? 'noDepartment' : 'unchanged' } };
    }
    if (field === 'comment') {
      if (reason === 'TOO_LONG') return { comment: { text: 'commentLong' } };
      return { comment: { text: reason === 'REQUIRED' ? 'comment' : 'invalid' } };
    }
    const index = /^evidenceMediaIds\[(\d+)\]$/.exec(field)?.[1];
    const file = index === undefined ? undefined : files[Number(index)];
    if (!file) continue;
    if (reason === 'FILE_UNAVAILABLE') return { evidenceMediaIds: { text: 'fileGone', file } };
    const isFailed = reason === 'FILE_FAILED';
    return { evidenceMediaIds: { text: isFailed ? 'filesFailed' : 'filesNotReady' } };
  }
  return code === 'EVIDENCE_REQUIRED' ? { evidenceMediaIds: { text: 'noFiles' } } : null;
}

/** A refusal that is about the complaint, or an outcome that nobody knows. */
export type Refusal = 'changed' | 'notAllowed' | 'unconfirmed';
export function refusalOf(error: unknown): Refusal | null {
  if (!(error instanceof ApiError) || error.status >= 500) return 'unconfirmed';
  if (error.code === 'VERSION_CONFLICT' || error.code === 'INVALID_TRANSITION') return 'changed';
  return error.code === 'FORBIDDEN' ? 'notAllowed' : null;
}

/** The request did not get as far as the complaint, so it says nothing about an earlier one. */
const isBeforeComplaint = ({ status, code }: ApiError) =>
  status === 401 || status === 429 || code === 'CSRF_REJECTED';

/** The version to send again with, if it is still unknown whether something was saved. */
export function versionToRepeat(
  error: unknown,
  sent: number,
  earlier: number | undefined,
): number | undefined {
  if (refusalOf(error) === 'unconfirmed') return sent;
  return error instanceof ApiError && isBeforeComplaint(error) ? earlier : undefined;
}

export const isGone = (error: unknown): boolean =>
  error instanceof ApiError && (error.status === 404 || error.status === 400);

/** What the form sends. */
export function bodyOf(
  action: FormAction,
  { value, files }: FormDraft,
  card: StaffComplaint,
  version: number,
): ActionBodies[FormAction] {
  const comment = value.comment.trim();
  switch (action) {
    case 'release':
      return { version, ...(comment && { comment }) };
    case 'transfer':
      return { version, ...placeOf(value, card), comment };
    case 'reject':
      return { version, reason: value.reason, comment };
    case 'close': {
      const evidenceMediaIds = (files?.current() ?? []).flatMap(({ id }) => id ?? []);
      return { version, evidenceMediaIds, ...(comment && { comment }) };
    }
  }
}
