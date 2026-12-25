import { expect, test } from 'vitest';
import type { ModerationRequest } from './moderation.ts';
import { isSameDecision, isSameReopening, isSameRequest, type StaffRequest } from './repeat.ts';

const transfer: StaffRequest = {
  action: 'transfer',
  categoryId: 'c',
  districtId: 'd',
  comment: ' text ',
};
const moved = { to: { categoryId: 'c', districtId: 'd' }, comment: 'text' };
const reject = { action: 'reject', reason: 'SPAM', comment: 'text' } as const;
const close = { action: 'close', evidenceMediaIds: ['a', 'b'] } as const;

test.each<[string, StaffRequest, Record<string, unknown>, boolean]>([
  ['take', { action: 'take' }, {}, true],
  ['release without a comment', { action: 'release' }, { comment: null }, true],
  [
    'release with spaces for a comment',
    { action: 'release', comment: ' ' },
    { comment: null },
    true,
  ],
  ['release with another comment', { action: 'release', comment: 'b' }, { comment: 'a' }, false],
  ['release that had a comment', { action: 'release' }, { comment: 'a' }, false],
  ['return', { action: 'return', comment: 'a ' }, { comment: 'a' }, true],
  ['transfer', transfer, moved, true],
  ['transfer to another category', { ...transfer, categoryId: 'x' }, moved, false],
  ['transfer to another district', { ...transfer, districtId: 'x' }, moved, false],
  ['transfer with another comment', { ...transfer, comment: 'x' }, moved, false],
  ['reject', reject, { reason: 'SPAM', comment: 'text' }, true],
  ['reject for another reason', reject, { reason: 'DUPLICATE', comment: 'text' }, false],
  ['close in another order', close, { evidenceMediaIds: ['b', 'a'], comment: null }, true],
  ['close with a file less', close, { evidenceMediaIds: ['a'], comment: null }, false],
  ['close with another file', close, { evidenceMediaIds: ['a', 'x'], comment: null }, false],
  ['close with a new comment', { ...close, comment: 'x' }, { evidenceMediaIds: ['a', 'b'] }, false],
])('AC-16, AC-17, DF-01: %s', (_name, request, payload, isSame) => {
  expect(isSameRequest(request, payload)).toBe(isSame);
});

const files = [
  { id: 'a', hidden: true },
  { id: 'b', hidden: false },
];
const decision: ModerationRequest = { moderationVersion: 0, text: 'SHOW', files, comment: 'text ' };
const decided = { request: { text: 'SHOW', files }, comment: 'text' };

test.each<[string, Partial<ModerationRequest>, boolean]>([
  ['the same', {}, true],
  ['files in another order', { files: [...files].reverse() }, true],
  ['another choice for the text', { text: 'HIDE' }, false],
  ['no choice for the text', { text: undefined }, false],
  ['another choice for a file', { files: files.map(({ id }) => ({ id, hidden: true })) }, false],
  ['a file less', { files: files.slice(1) }, false],
  ['another file', { files: [...files.slice(1), { id: 'c', hidden: true }] }, false],
  ['a file twice', { files: [...files.slice(1), ...files.slice(1)] }, false],
  ['another comment', { comment: 'other' }, false],
  ['no comment', { comment: undefined }, false],
])('stage1-moderation AC-13 MT-2: a decision with %s', (_name, over, isSame) => {
  expect(isSameDecision({ ...decision, ...over }, decided)).toBe(isSame);
});

test('stage1-moderation AC-24 D-16: a reopening is the same with the same trimmed reason', () => {
  expect(isSameReopening(' again ', { reason: 'again' })).toBe(true);
  expect(isSameReopening('other', { reason: 'again' })).toBe(false);
});
