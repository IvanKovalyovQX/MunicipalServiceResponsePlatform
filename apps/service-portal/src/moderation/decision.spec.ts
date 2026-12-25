import type { StaffComplaint, StaffComplaintFile } from '@msrp/contracts';
import { ApiError } from '@msrp/ui/http';
import { expect, test } from 'vitest';
import {
  decisionBody,
  decisionRefusal,
  findDecisionProblems,
  hasChanges,
  isDecisionUnsent,
  isProcessing,
  itemsOf,
  needsComment,
  NO_DECISION,
  waitingFor,
  type DecisionDraft,
} from './decision.ts';

type Card = Parameters<typeof itemsOf>[0];
const file = (id: string, over: Partial<StaffComplaintFile> = {}): StaffComplaintFile => ({
  ...{ id, kind: 'PHOTO', status: 'READY', isHidden: false },
  ...over,
});
const card = (over: Partial<Card> = {}): Card => ({
  ...{ moderationStatus: 'PENDING', moderationVersion: 0 },
  files: [file('f1'), file('f2'), file('broken', { status: 'FAILED' })],
  evidence: [file('e2')],
  closedAt: '2026-12-24T10:00:00Z',
  earlierEvidence: [{ closedAt: '2026-12-20T10:00:00Z', files: [file('e1')] }],
  ...over,
});
const HIDDEN: StaffComplaint['moderationStatus'] = 'TEXT_HIDDEN';
/** Somebody has hidden the text and the first file. */
const decided = card({
  ...{ moderationStatus: HIDDEN, moderationVersion: 4 },
  files: [file('f1', { isHidden: true }), file('f2')],
});
const choosing = (choices: DecisionDraft['choices']): DecisionDraft => ({
  ...{ ...NO_DECISION, choices },
});

test('stage1-moderation AC-44 DF-2: nothing that waits is chosen beforehand', () => {
  const { text, files, evidence } = itemsOf(card(), NO_DECISION);
  expect([text, ...files].map(({ key, chosen }) => [key, chosen])).toEqual([
    ['text', undefined],
    ['f1', undefined],
    ['f2', undefined],
  ]);
  expect(evidence.map(({ key, chosen, closedAt }) => [key, chosen, closedAt])).toEqual([
    ['e2', 'SHOW', '2026-12-24T10:00:00Z'],
    ['e1', 'SHOW', '2026-12-20T10:00:00Z'],
  ]);
  const now = itemsOf(decided, NO_DECISION);
  expect([now.text, ...now.files].map(({ chosen }) => chosen)).toEqual(['HIDE', 'HIDE', 'SHOW']);
  expect(hasChanges(now)).toBe(false);
});

test('AC-44 DF-2: the first decision needs a choice for the text and every ready file', () => {
  const missing = (choices: DecisionDraft['choices']) =>
    findDecisionProblems(itemsOf(card(), choosing(choices)), '')?.missing;
  expect(missing({})).toEqual(['text', 'f1', 'f2']);
  expect(missing({ text: 'SHOW' })).toEqual(['f1', 'f2']);
  const all = { text: 'SHOW', f1: 'HIDE', f2: 'SHOW' } as const;
  expect(missing(all)).toBeUndefined();
  expect(decisionBody(itemsOf(card(), choosing(all)), 'not asked for', 0)).toEqual({
    ...{ moderationVersion: 0, text: 'SHOW' },
    files: [
      { id: 'f1', hidden: true },
      { id: 'f2', hidden: false },
    ],
  });
});

test('AC-45 D-13: hiding evidence needs a comment, and nothing else does', () => {
  const items = itemsOf(card(), choosing({ e1: 'HIDE' }));
  expect(needsComment(items)).toBe(true);
  expect(findDecisionProblems(items, '  ')).toEqual({ missing: [], comment: 'missing' });
  expect(findDecisionProblems(items, '😀'.repeat(1001))).toEqual({ missing: [], comment: 'long' });
  expect(findDecisionProblems(items, ` ${'😀'.repeat(1000)} `)).toBeNull();
  // The complaint keeps waiting: neither the text nor a file of the resident is named.
  expect(decisionBody(items, ' A face ', 2)).toEqual({
    ...{ moderationVersion: 2, comment: 'A face' },
    files: [{ id: 'e1', hidden: true }],
  });
  const hidden = card({ evidence: [file('e2', { isHidden: true })] });
  expect(needsComment(itemsOf(hidden, choosing({ e2: 'SHOW' })))).toBe(false);
  expect(needsComment(itemsOf(hidden, choosing({ e2: 'HIDE' })))).toBe(false);
});

test('MT-3: a later decision names only what changes', () => {
  const items = itemsOf(decided, choosing({ text: 'HIDE', f1: 'SHOW' }));
  expect(findDecisionProblems(items, '')).toBeNull();
  expect(decisionBody(items, '', 4)).toEqual({
    ...{ moderationVersion: 4, files: [{ id: 'f1', hidden: false }] },
  });
});

test('AC-45 DF-3: a file on its way blocks, and a failed one does not', () => {
  expect(isProcessing(card())).toBe(false);
  expect(isProcessing(card({ files: [file('f1', { status: 'PROCESSING' })] }))).toBe(true);
  expect(isProcessing(card({ files: [file('f1', { status: 'UPLOADING' })] }))).toBe(true);
});

test.each([
  [new ApiError(409, 'VERSION_CONFLICT'), 'decided'],
  [
    new ApiError(409, 'CONFLICT', { errors: [{ field: 'files', reason: 'FILE_PROCESSING' }] }),
    'processing',
  ],
  [new ApiError(409, 'INVALID_TRANSITION'), 'changed'],
  [new ApiError(403, 'FORBIDDEN'), 'notAllowed'],
  [new ApiError(502, 'UPSTREAM_UNAVAILABLE'), 'unconfirmed'],
  [new TypeError('Failed to fetch'), 'unconfirmed'],
  [new ApiError(400, 'VALIDATION_FAILED'), null],
])('AC-46 DF-4 MT-1: %s means %s', (error, refusal) => {
  expect(decisionRefusal(error)).toBe(refusal);
});

test('AC-46 W-08: a choice, a comment or an unknown outcome is worth keeping', () => {
  expect(isDecisionUnsent(NO_DECISION)).toBe(false);
  expect(isDecisionUnsent(choosing({ text: 'SHOW' }))).toBe(true);
  expect(isDecisionUnsent({ ...NO_DECISION, comment: 'x' })).toBe(true);
  expect(isDecisionUnsent({ ...NO_DECISION, unconfirmed: { moderationVersion: 0 } })).toBe(true);
});

test.each([
  [0, 'waitingHours', 0],
  [3, 'waitingHours', 3],
  [47.99, 'waitingHours', 47],
  [48, 'waitingDays', 2],
  [72, 'waitingDays', 3],
  // The clock of the browser is behind that of the server.
  [-1, 'waitingHours', 0],
])('AC-43 W-07: after %s hours', (hours, unit, number) => {
  const now = Date.parse('2026-12-25T12:00:00Z');
  const createdAt = new Date(now - hours * 3_600_000).toISOString();
  expect(waitingFor(createdAt, now)).toEqual({ unit, number });
});
