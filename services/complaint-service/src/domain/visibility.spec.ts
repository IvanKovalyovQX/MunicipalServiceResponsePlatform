import { describe, expect, test } from 'vitest';
import type { ModerationStatus } from './complaint.ts';
import { complaint } from './fixtures.ts';
import {
  authorFiles,
  failedFiles,
  isPublic,
  isFileMarked,
  isTextMarked,
  isTextPublic,
  notShown,
  publicFiles,
  type ComplaintFile,
  type FilesByUse,
} from './visibility.ts';

const file = (id: string, over: Partial<ComplaintFile> = {}): ComplaintFile => ({
  id,
  type: 'PHOTO',
  kind: 'REPORT',
  resolutionNo: null,
  status: 'READY',
  reason: null,
  isHidden: false,
  ...over,
});
const evidence = (id: string, over: Partial<ComplaintFile> = {}) =>
  file(id, { kind: 'EVIDENCE', resolutionNo: 1, ...over });
const FILES = [
  file('report'),
  file('hidden report', { isHidden: true }),
  file('processing', { status: 'PROCESSING' }),
  file('failed', { status: 'FAILED' }),
  evidence('evidence'),
  evidence('hidden evidence', { isHidden: true }),
  evidence('unprocessed evidence', { status: 'PROCESSING' }),
  evidence('evidence of another closing', { resolutionNo: 2 }),
];
const idsOf = (files: readonly ComplaintFile[]) => files.map(({ id }) => id);
const ids = ({ files, evidence: current, earlier }: FilesByUse) => ({
  files: idsOf(files),
  evidence: idsOf(current),
  earlier: earlier.map((round) => [round.resolutionNo, idsOf(round.files)]),
});

test.each<[ModerationStatus, boolean, string[]]>([
  ['PENDING', false, []],
  ['APPROVED', true, ['report']],
  ['TEXT_HIDDEN', false, ['report']],
])('AC-30 PRV-02, PRV-06: %s', (moderationStatus, isTextShown, files) => {
  const closed = complaint('CLOSED', { moderationStatus });
  expect(isTextPublic(closed)).toBe(isTextShown);
  expect(ids(publicFiles(closed, FILES))).toEqual({
    ...{ files, evidence: ['evidence'], earlier: [] },
  });
});

test('AC-30: the author sees every file, also hidden, unprocessed and failed ones', () => {
  expect(ids(authorFiles(complaint('CLOSED'), FILES))).toEqual({
    files: ['report', 'hidden report', 'processing', 'failed'],
    evidence: ['evidence', 'hidden evidence'],
    earlier: [],
  });
});

test('stage1-moderation AC-30 D-07: evidence stays as an earlier round after reopening', () => {
  for (const status of ['OPEN', 'IN_PROGRESS'] as const) {
    const reopened = complaint(status, { resolutionNo: 1 });
    expect(ids(publicFiles(reopened, FILES))).toMatchObject({
      ...{ evidence: [], earlier: [[1, ['evidence']]] },
    });
    expect(ids(authorFiles(reopened, FILES))).toMatchObject({
      ...{ evidence: [], earlier: [[1, ['evidence', 'hidden evidence']]] },
    });
  }
});

test('stage1-moderation AC-30 W-05: rounds are newest first, without those that are hidden', () => {
  const files = [
    evidence('a'),
    evidence('b', { resolutionNo: 2, isHidden: true }),
    evidence('c', { resolutionNo: 3 }),
    evidence('d', { resolutionNo: 4 }),
  ];
  const closed = complaint('CLOSED', { resolutionNo: 4 });
  expect(ids(publicFiles(closed, files))).toMatchObject({
    evidence: ['d'],
    earlier: [
      [3, ['c']],
      [1, ['a']],
    ],
  });
  expect(ids(authorFiles(closed, files)).earlier).toEqual([
    [3, ['c']],
    [2, ['b']],
    [1, ['a']],
  ]);
});

const moderationStatusOf = { SHOW: 'APPROVED', HIDE: 'TEXT_HIDDEN' } as const;
const shown = file('shown');
const hidden = file('hidden', { isHidden: true });
const failed = file('failed', { status: 'FAILED' });
const processing = file('processing', { status: 'PROCESSING' });
const seen = evidence('seen');
const unseen = evidence('unseen', { isHidden: true });

describe('stage1-moderation AC-05, AC-11 D-14: what is said to be not shown', () => {
  test.each<[string, 'SHOW' | 'HIDE' | null, ComplaintFile[], object]>([
    ['nothing while waiting', null, [shown, processing], {}],
    ['only evidence while waiting', null, [shown, unseen], { evidence: 'ALL' }],
    ['nothing when all is shown', 'SHOW', [shown, seen], {}],
    ['nothing about a failed file', 'SHOW', [shown, failed], {}],
    ['nothing when every file failed', 'SHOW', [failed], {}],
    ['some files', 'SHOW', [shown, hidden], { content: 'FILES' }],
    ['all files', 'SHOW', [hidden], { content: 'ALL_FILES' }],
    ['all files that did not fail', 'SHOW', [hidden, failed], { content: 'ALL_FILES' }],
    ['the text', 'HIDE', [shown], { content: 'DESCRIPTION' }],
    ['the text beside a failed file', 'HIDE', [shown, failed], { content: 'DESCRIPTION' }],
    ['the text and a file', 'HIDE', [shown, hidden], { content: 'DESCRIPTION_AND_FILES' }],
    ['the text and all files', 'HIDE', [hidden], { content: 'ALL' }],
    ['the text when every file failed', 'HIDE', [failed], { content: 'ALL' }],
    ['some evidence', 'SHOW', [shown, seen, unseen], { evidence: 'SOME' }],
    ['all evidence', 'SHOW', [shown, unseen], { evidence: 'ALL' }],
    ['both', 'HIDE', [hidden, seen, unseen], { content: 'ALL', evidence: 'SOME' }],
  ])('%s', (_name, text, files, expected) => {
    const status = text && moderationStatusOf[text];
    const closed = complaint('CLOSED', { moderationStatus: status ?? 'PENDING' });
    expect(notShown(closed, files)).toEqual(expected);
  });

  test('evidence of every round counts, also while the complaint is open again', () => {
    const files = [unseen, evidence('second', { resolutionNo: 2 })];
    const reopened = complaint('OPEN', { resolutionNo: 2 });
    expect(notShown(reopened, files)).toEqual({ evidence: 'SOME' });
  });
});

test('stage1-moderation AC-34 D-12, R-3: marks for the author, none after a rejection', () => {
  const over = { moderationStatus: 'TEXT_HIDDEN' } as const;
  expect(isTextMarked(complaint('OPEN', over))).toBe(true);
  expect(isTextMarked(complaint('OPEN'))).toBe(false);
  expect(isTextMarked(complaint('REJECTED', over))).toBe(false);
  expect(isFileMarked(complaint('OPEN'), hidden)).toBe(true);
  expect(isFileMarked(complaint('OPEN'), shown)).toBe(false);
  expect(isFileMarked(complaint('REJECTED'), hidden)).toBe(false);
});

test('AC-31 HIS-07: only a rejected complaint is not public', () => {
  expect(isPublic(complaint('REJECTED'))).toBe(false);
  for (const status of ['OPEN', 'IN_PROGRESS', 'CLOSED'] as const) {
    expect(isPublic(complaint(status))).toBe(true);
  }
});

test.each<[string, ComplaintFile[], string]>([
  ['no failed file', [file('a'), file('b', { status: 'PROCESSING' })], 'NONE'],
  ['one of two', [file('a'), file('b', { status: 'FAILED' })], 'SOME'],
  ['every one', [file('a', { status: 'FAILED' }), evidence('b')], 'ALL'],
])('AC-38 D-02: %s', (_name, files, expected) => {
  expect(failedFiles(files)).toBe(expected);
});
