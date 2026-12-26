import type { FieldReason, ProblemCode, StaffComplaint } from '@msrp/contracts';
import type { DraftFile, FileState } from '@msrp/ui/complaints';
import { limits } from '@msrp/ui/complaints/story-data';
import { ApiError } from '@msrp/ui/http';
import { expect, test } from 'vitest';
import {
  bodyOf,
  EMPTY,
  evidenceGap,
  findProblems,
  isGone,
  refusalOf,
  refusedFields,
  versionToRepeat,
  withChosenPlace,
  withSentPlace,
} from './action-form.ts';

const card = {
  ...{ category: { id: 'roads' }, districtId: 'west', unit: { id: 'unit' } },
} as unknown as StaffComplaint;
const file = (key: string, state: FileState): DraftFile => ({
  ...{ key, id: `id-${key}`, name: `${key}.jpg`, kind: 'PHOTO', state },
});
const refused = (status: number, code: ProblemCode, field?: string, reason?: FieldReason) =>
  new ApiError(status, code, { errors: field && reason ? [{ field, reason }] : [] });

test('AC-56 AC-57: what is missing or too long is known before sending', () => {
  const find = (
    action: Parameters<typeof findProblems>[0],
    value: Partial<typeof EMPTY>,
    needsComment = true,
  ) => findProblems(action, { value: { ...EMPTY, ...value } }, card, needsComment);
  expect(find('reject', { comment: '  ' })).toEqual({
    ...{ comment: { text: 'comment' }, reason: { text: 'reason' } },
  });
  expect(find('reject', { comment: '👍'.repeat(1000), reason: 'SPAM' })).toEqual({});
  expect(find('release', { comment: 'x'.repeat(1001) }, false)).toEqual({
    comment: { text: 'commentLong' },
  });
  expect(find('release', {}, false)).toEqual({});
  expect(find('transfer', { comment: 'x' })).toEqual({ categoryId: { text: 'unchanged' } });
  expect(find('transfer', { comment: 'x', categoryId: 'lights' })).toEqual({});
  // Unrouted: the same place may have a unit by now.
  const value = { ...EMPTY, comment: 'x' };
  expect(findProblems('transfer', { value }, { ...card, unit: null }, true)).toEqual({});
  // It may already be where it was sent.
  expect(findProblems('transfer', { value, sentVersion: 2 }, card, true)).toEqual({});
});

test('AC-58 LIF-05: only files that are all ready can close a complaint', () => {
  const ready = file('a', { status: 'READY' });
  expect(evidenceGap([])).toBe('noFiles');
  expect(evidenceGap([ready])).toBeNull();
  expect(evidenceGap([ready, file('b', { status: 'PROCESSING' })])).toBe('filesNotReady');
  expect(evidenceGap([ready, file('b', { status: 'UPLOADING', percent: 1 })])).toBe(
    'filesNotReady',
  );
  expect(evidenceGap([file('b', { status: 'UPLOAD_FAILED', isFull: false }), ready])).toBe(
    'filesFailed',
  );
});

test('spec 4.8: a refusal stands at the field it is about', () => {
  const files = [file('a', { status: 'READY' }), file('b', { status: 'READY' })];
  const of = (error: unknown) => refusedFields(error, files);
  expect(of(refused(409, 'CONFLICT', 'districtId', 'NO_DEPARTMENT'))).toEqual({
    districtId: { text: 'noDepartment' },
  });
  expect(of(refused(422, 'CATEGORY_DISABLED'))).toEqual({ categoryId: { text: 'categoryGone' } });
  expect(of(refused(400, 'VALIDATION_FAILED', 'reason', 'INVALID'))).toEqual({
    reason: { text: 'reasonGone' },
  });
  expect(of(refused(404, 'NOT_FOUND', 'evidenceMediaIds[1]', 'FILE_UNAVAILABLE'))).toEqual({
    evidenceMediaIds: { text: 'fileGone', file: files[1] },
  });
  expect(of(refused(422, 'EVIDENCE_REQUIRED', 'evidenceMediaIds[0]', 'FILE_FAILED'))).toEqual({
    evidenceMediaIds: { text: 'filesFailed' },
  });
  expect(of(refused(422, 'MEDIA_LIMIT_EXCEEDED'))).toEqual({
    evidenceMediaIds: { text: 'tooMany', file: files[1] },
  });
  const video = { ...file('c', { status: 'READY' }), kind: 'VIDEO' as const };
  const lowered = { ...limits, maxPhotos: 1 };
  expect(
    refusedFields(refused(422, 'MEDIA_LIMIT_EXCEEDED'), [...files, video], lowered),
    'stage1-admin-settings B-01: the last of the kind that is over the limit',
  ).toEqual({ evidenceMediaIds: { text: 'tooMany', file: files[1] } });
  for (const error of [refused(404, 'NOT_FOUND'), refused(409, 'VERSION_CONFLICT'), new Error()]) {
    expect(of(error)).toBeNull();
  }
});

test('AC-60: the first version is kept until there is a definite answer', () => {
  const lost = new TypeError('Failed to fetch');
  expect(versionToRepeat(lost, 3, undefined)).toBe(3);
  expect(versionToRepeat(refused(503, 'SERVICE_UNAVAILABLE'), 3, 3)).toBe(3);
  expect(versionToRepeat(refused(409, 'VERSION_CONFLICT'), 3, 3)).toBeUndefined();
  // These say nothing about the request before.
  expect(versionToRepeat(refused(401, 'UNAUTHENTICATED'), 3, 3)).toBe(3);
  expect(versionToRepeat(refused(429, 'RATE_LIMITED'), 3, undefined)).toBeUndefined();
  expect([lost, refused(502, 'UPSTREAM_UNAVAILABLE')].map(refusalOf)).toEqual([
    'unconfirmed',
    'unconfirmed',
  ]);
  expect(refusalOf(refused(409, 'INVALID_TRANSITION'))).toBe('changed');
  expect(refusalOf(refused(403, 'FORBIDDEN'))).toBe('notAllowed');
  expect(refusalOf(refused(429, 'RATE_LIMITED'))).toBeNull();
  expect([refused(404, 'NOT_FOUND'), lost].map(isGone)).toEqual([true, false]);
});

test('spec 4.4: each action sends its own fields, and an empty comment not at all', () => {
  const form = { value: { ...EMPTY, comment: ' text ', reason: 'SPAM' } };
  expect(bodyOf('release', { value: EMPTY }, card, 2)).toEqual({ version: 2 });
  expect(bodyOf('release', form, card, 2)).toEqual({ version: 2, comment: 'text' });
  expect(bodyOf('reject', form, card, 2)).toEqual({ version: 2, reason: 'SPAM', comment: 'text' });
  expect(bodyOf('transfer', form, card, 2)).toEqual({
    ...{ version: 2, categoryId: 'roads', districtId: 'west', comment: 'text' },
  });
});

test('AC-57 AC-60: a place that nobody chose is repeated as sent, and then follows the complaint', () => {
  const form = { value: { ...EMPTY, categoryId: 'lights' } };
  const moved = { ...card, districtId: 'east' };
  const sent = withSentPlace(form, card);
  expect(sent.value).toMatchObject({ categoryId: 'lights', districtId: 'west' });
  // Unknown outcome: the same again, twice, wherever the complaint is by now.
  const unknown = withChosenPlace({ ...sent, sentVersion: 2 });
  expect(withSentPlace(unknown, moved).value).toEqual(sent.value);
  // A definite answer: the colleague's district stays.
  const refusedLater = withChosenPlace({
    ...withSentPlace(unknown, moved),
    sentVersion: undefined,
  });
  expect(refusedLater).toMatchObject({ value: form.value });
  expect(refusedLater.chosen).toBeUndefined();
  expect(withSentPlace(refusedLater, moved).value).toMatchObject({
    ...{ categoryId: 'lights', districtId: 'east' },
  });
});
