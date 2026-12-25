import { expect, test } from 'vitest';
import type { ModerationStatus } from './complaint.ts';
import { complaint } from './fixtures.ts';
import {
  authorFiles,
  failedFiles,
  isPublic,
  isTextPublic,
  publicFiles,
  type ComplaintFile,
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
const ids = (groups: { files: ComplaintFile[]; evidence: ComplaintFile[] }) => ({
  files: groups.files.map(({ id }) => id),
  evidence: groups.evidence.map(({ id }) => id),
});

test.each<[ModerationStatus, boolean, string[]]>([
  ['PENDING', false, []],
  ['APPROVED', true, ['report']],
  ['TEXT_HIDDEN', false, ['report']],
])('AC-30 PRV-02, PRV-06: %s', (moderationStatus, isTextShown, files) => {
  const closed = complaint('CLOSED', { moderationStatus });
  expect(isTextPublic(closed)).toBe(isTextShown);
  expect(ids(publicFiles(closed, FILES))).toEqual({ files, evidence: ['evidence'] });
});

test('AC-30: the author sees every file, also hidden, unprocessed and failed ones', () => {
  expect(ids(authorFiles(complaint('CLOSED'), FILES))).toEqual({
    files: ['report', 'hidden report', 'processing', 'failed'],
    evidence: ['evidence', 'hidden evidence'],
  });
});

test('HIS-04: only a closed complaint has evidence', () => {
  const reopened = complaint('OPEN', { resolutionNo: 1 });
  expect(publicFiles(reopened, FILES).evidence).toEqual([]);
  expect(authorFiles(reopened, FILES).evidence).toEqual([]);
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
