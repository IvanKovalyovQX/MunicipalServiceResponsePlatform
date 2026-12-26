import type { CityLimits, FieldReason } from '@msrp/contracts';
import type { Reasons } from '../app/validation.ts';
import { ApiError } from '../http.ts';
import type { DraftFile } from './draft-files.ts';

export const FIELDS = ['categoryId', 'description', 'mediaIds'] as const;
export type ReportField = (typeof FIELDS)[number];

export const DESCRIPTION = { min: 10, max: 2000 } as const;
/** As the server counts: without the spaces around it, and an emoji is one character. */
export const lengthOf = (text: string) => [...text.trim()].length;

/** What is wrong with the files, and which one it is about. */
export type FilesProblem =
  | { readonly kind: 'none' }
  | { readonly kind: 'uploading' | 'failed' | 'unavailable' | 'tooMany'; readonly file: DraftFile };

export interface Problems {
  readonly reasons: Reasons<ReportField>;
  readonly files?: FilesProblem;
}

export interface ReportValue {
  readonly categoryId: string;
  readonly description: string;
}

/** Everything that is known to be wrong before sending (CMP-02, CMP-04). */
export function findProblems(value: ReportValue, files: readonly DraftFile[]): Problems {
  const reasons: Reasons<ReportField> = {};
  if (!value.categoryId) reasons.categoryId = 'REQUIRED';
  const length = lengthOf(value.description);
  if (length < DESCRIPTION.min) reasons.description = 'TOO_SHORT';
  if (length > DESCRIPTION.max) reasons.description = 'TOO_LONG';
  const problem = problemOfFiles(files);
  return problem ? { reasons: { ...reasons, mediaIds: 'INVALID' }, files: problem } : { reasons };
}

export function problemOfFiles(files: readonly DraftFile[]): FilesProblem | undefined {
  if (files.length === 0) return { kind: 'none' };
  const failed = files.find(({ state }) => /FAILED$/.test(state.status));
  if (failed) return { kind: 'failed', file: failed };
  const uploading = files.find(({ state }) => state.status === 'UPLOADING');
  return uploading && { kind: 'uploading', file: uploading };
}

/** Whether the message still tells what to do: the file may be gone or uploaded meanwhile. */
export function isStillTrue(problem: FilesProblem, files: readonly DraftFile[]): boolean {
  if (problem.kind === 'none') return files.length === 0;
  const now = files.find(({ key }) => key === problem.file.key)?.state.status;
  if (!now) return false;
  const isAsBefore = now === problem.file.state.status;
  if (problem.kind === 'uploading') return isAsBefore;
  if (problem.kind === 'failed') return isAsBefore || now.endsWith('FAILED');
  return true;
}

const FILE_REASONS: Partial<Record<FieldReason, 'uploading' | 'failed' | 'unavailable'>> = {
  FILE_UPLOADING: 'uploading',
  FILE_FAILED: 'failed',
  FILE_UNAVAILABLE: 'unavailable',
};

/**
 * The file to remove when there are too many: the last one of the kind that is over the limit.
 * `limits` must be read after the refusal, because they may have changed since the form was opened.
 */
export function fileOverLimit(
  files: readonly DraftFile[],
  limits: CityLimits | undefined,
): DraftFile | undefined {
  const photos = files.filter(({ kind }) => kind === 'PHOTO');
  const videos = files.filter(({ kind }) => kind === 'VIDEO');
  if (limits && photos.length > limits.maxPhotos) return photos.at(-1);
  if (limits && videos.length > limits.maxVideos) return videos.at(-1);
  return files.at(-1);
}

/**
 * What the server refused, at the field it is about. Undefined when the refusal is about none.
 * `files` are those that were sent, in the same order.
 */
export function refusedFields(
  error: unknown,
  files: readonly DraftFile[],
  limits: CityLimits,
): Problems | undefined {
  if (!(error instanceof ApiError)) return undefined;
  if (error.code === 'CATEGORY_DISABLED') return { reasons: { categoryId: 'INVALID' } };
  if (error.code === 'MEDIA_LIMIT_EXCEEDED') {
    const file = fileOverLimit(files, limits);
    return file && { reasons: { mediaIds: 'INVALID' }, files: { kind: 'tooMany', file } };
  }
  for (const { field, reason } of error.errors) {
    if (field === 'categoryId') return { reasons: { categoryId: 'INVALID' } };
    if (field === 'description') return { reasons: { description: 'INVALID' } };
    const index = /^mediaIds\[(\d+)\]$/.exec(field)?.[1];
    const file = index === undefined ? undefined : files[Number(index)];
    const kind = FILE_REASONS[reason];
    if (file && kind) return { reasons: { mediaIds: 'INVALID' }, files: { kind, file } };
  }
  return undefined;
}

export type Failure =
  | { readonly kind: 'signedOut' | 'reused' | 'objectGone' | 'serviceDown' }
  | { readonly kind: 'dailyLimit'; readonly until: Date };

/** A refusal that belongs to no field, or a failure. In every case nothing typed is lost. */
export function failureOf(error: unknown, now: Date): Failure {
  if (!(error instanceof ApiError)) return { kind: 'serviceDown' };
  const { code, errors, retryAfter } = error;
  const isAbout = (field: string) => errors.some((it) => it.field === field);
  if (code === 'UNAUTHENTICATED') return { kind: 'signedOut' };
  if (code === 'DAILY_LIMIT_REACHED') {
    const until = new Date(now.getTime() + (retryAfter ?? 0) * 1000);
    // The seconds are rounded up, and the answer took a moment to arrive.
    until.setTime(Math.round(until.getTime() / 60_000) * 60_000);
    return { kind: 'dailyLimit', until };
  }
  if (errors.some(({ reason }) => reason === 'REUSED')) return { kind: 'reused' };
  if (isAbout('objectId')) return { kind: 'objectGone' };
  return { kind: 'serviceDown' };
}
