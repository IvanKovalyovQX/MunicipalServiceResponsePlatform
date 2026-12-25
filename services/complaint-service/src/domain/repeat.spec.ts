import { expect, test } from 'vitest';
import { isSameRequest, type StaffRequest } from './repeat.ts';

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
