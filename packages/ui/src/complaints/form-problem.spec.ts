import type { FieldReason, ProblemCode } from '@msrp/contracts';
import { expect, test } from 'vitest';
import { ApiError } from '../http.ts';
import type { DraftFile, FileState } from './draft-files.ts';
import {
  failureOf,
  fileOverLimit,
  findProblems,
  isStillTrue,
  lengthOf,
  refusedFields,
} from './form-problem.ts';

const file = (key: string, state: FileState, kind: DraftFile['kind'] = 'PHOTO'): DraftFile => ({
  ...{ key, id: key, name: `${key}.jpg`, kind, state },
});
const ready = file('ready', { status: 'READY' });
const busy = file('busy', { status: 'PROCESSING' });
const uploading = file('uploading', { status: 'UPLOADING', percent: 5 });
const broken = file('broken', { status: 'UPLOAD_FAILED', isFull: false });
const failed = file('failed', { status: 'FAILED', reason: 'DAMAGED' });
const good = { categoryId: 'c', description: '0123456789' };
const limits = {
  ...{ maxPhotos: 1, maxPhotoBytes: 1, maxVideos: 1, maxVideoBytes: 1, complaintsPerDay: 1 },
};

test('stage1-complaints AC-61 CMP-02: all empty fields are found at once', () => {
  expect(findProblems({ categoryId: '', description: ' ' }, [])).toEqual({
    reasons: { categoryId: 'REQUIRED', description: 'TOO_SHORT', mediaIds: 'INVALID' },
    files: { kind: 'none' },
  });
});

test.each([
  ['123456789', 'TOO_SHORT'],
  [' 123456789 ', 'TOO_SHORT'],
  ['1234567890', undefined],
  ['🙂'.repeat(9), 'TOO_SHORT'],
  ['🙂'.repeat(2000), undefined],
  ['a'.repeat(2001), 'TOO_LONG'],
])('AC-61 CMP-02: the length of a description %#', (description, reason) => {
  expect(findProblems({ ...good, description }, [ready]).reasons.description).toBe(reason);
});

test.each([
  ['processing is no obstacle', [ready, busy], undefined],
  ['uploading is', [ready, uploading], { kind: 'uploading', file: uploading }],
  ['a broken upload is', [uploading, broken], { kind: 'failed', file: broken }],
  ['a refused file is', [ready, failed], { kind: 'failed', file: failed }],
])('AC-62 AC-63 D-02: %s', (_name, files, problem) => {
  expect(findProblems(good, files).files).toEqual(problem);
});

const refusal = (code: ProblemCode, field?: string, reason: FieldReason = 'INVALID') =>
  new ApiError(409, code, { errors: field ? [{ field, reason }] : [] });

test.each([
  ['FILE_UNAVAILABLE', 'unavailable'],
  ['FILE_UPLOADING', 'uploading'],
  ['FILE_FAILED', 'failed'],
] as const)('AC-65: %s names the file', (reason, kind) => {
  const error = refusal('CONFLICT', 'mediaIds[1]', reason);
  expect(refusedFields(error, [ready, busy], limits)?.files).toEqual({ kind, file: busy });
});

test('AC-65: other refusals that belong to a field', () => {
  const at = (error: ApiError) => refusedFields(error, [ready], limits)?.reasons;
  expect(at(refusal('CATEGORY_DISABLED'))).toEqual({ categoryId: 'INVALID' });
  expect(at(refusal('VALIDATION_FAILED', 'categoryId'))).toEqual({ categoryId: 'INVALID' });
  expect(at(refusal('VALIDATION_FAILED', 'description'))).toEqual({ description: 'INVALID' });
  expect(at(refusal('CONFLICT', 'objectId'))).toBeUndefined();
  expect(at(refusal('NOT_FOUND', 'mediaIds[7]', 'FILE_UNAVAILABLE'))).toBeUndefined();
  const video = file('video', { status: 'READY' }, 'VIDEO');
  const second = file('second', { status: 'READY' }, 'VIDEO');
  const tooMany = refusal('MEDIA_LIMIT_EXCEEDED');
  expect(refusedFields(tooMany, [ready, busy, video], limits)?.files).toMatchObject({ file: busy });
  expect(refusedFields(tooMany, [ready, video, second], limits)?.files).toMatchObject({
    file: second,
  });
});

test.each([
  ['too many photos, a video last', 1, 1, 'busy'],
  ['too many videos, a photo last', 2, 0, 'video'],
  ['both: photos first', 1, 0, 'busy'],
  ['none by these limits: the last file', 2, 1, 'video'],
])('stage1-admin-settings B-01 CMP-03: %s', (_name, maxPhotos, maxVideos, key) => {
  const video = file('video', { status: 'READY' }, 'VIDEO');
  const files = key === 'video' && maxVideos === 0 ? [video, ready, busy] : [ready, busy, video];
  expect(fileOverLimit(files, { ...limits, maxPhotos, maxVideos })).toMatchObject({ key });
});
test('B-01: without the limits it is the last file, and without files none', () => {
  expect(fileOverLimit([ready, busy], undefined)).toBe(busy);
  expect(fileOverLimit([], limits)).toBeUndefined();
});

test('AC-65 AC-64 AC-67: refusals and failures that belong to no field', () => {
  const now = new Date('2026-12-25T10:00:00.700Z');
  const kind = (error: unknown) => failureOf(error, now).kind;
  expect(kind(new TypeError('Failed to fetch'))).toBe('serviceDown');
  expect(kind(new ApiError(502, 'UPSTREAM_UNAVAILABLE'))).toBe('serviceDown');
  expect(kind(new ApiError(401, 'UNAUTHENTICATED'))).toBe('signedOut');
  expect(kind(refusal('CONFLICT', 'Idempotency-Key', 'REUSED'))).toBe('reused');
  expect(kind(refusal('NOT_FOUND', 'objectId'))).toBe('objectGone');
  const limit = new ApiError(429, 'DAILY_LIMIT_REACHED', { retryAfter: 12 * 3600 });
  expect(failureOf(limit, now)).toEqual({
    ...{ kind: 'dailyLimit', until: new Date('2026-12-25T22:00:00Z') },
  });
});

test('CMP-02: spaces around the text do not count', () => {
  expect(lengthOf('  ab🙂\n')).toBe(3);
});

const again = (before: DraftFile, state: FileState): DraftFile[] => [{ ...before, state }];
test.each([
  ['no files yet', { kind: 'none' }, [], true],
  ['one was added', { kind: 'none' }, [uploading], false],
  ['still uploading', { kind: 'uploading', file: uploading }, [uploading], true],
  ['uploaded', { kind: 'uploading', file: uploading }, again(uploading, busy.state), false],
  ['removed', { kind: 'uploading', file: uploading }, [ready], false],
  ['the server does not have it yet', { kind: 'uploading', file: busy }, [busy], true],
  ['tried again', { kind: 'failed', file: broken }, again(broken, uploading.state), false],
  ['the server knew it first', { kind: 'failed', file: busy }, again(busy, failed.state), true],
  ['used elsewhere', { kind: 'unavailable', file: ready }, [ready], true],
] as const)('AC-63 CMP-04: the message about a file, %s', (_name, problem, files, expected) => {
  expect(isStillTrue(problem, files)).toBe(expected);
});
