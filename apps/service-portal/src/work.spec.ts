import type { StaffComplaint } from '@msrp/contracts';
import type { DraftFiles } from '@msrp/ui/complaints';
import { expect, test } from 'vitest';
import { EMPTY } from './complaints/action-form.ts';
import {
  claimed,
  filesIn,
  isUnfinished,
  settled,
  updated,
  withoutDialog,
  workOf,
  type Work,
} from './work.tsx';

const nobody = { owner: '', work: { drafts: {}, complaints: {}, decisions: {} } };
const card = {} as StaffComplaint;
const filesWith = (...ids: (string | null)[]) =>
  ({ current: () => ids.map((id) => ({ id })) }) as unknown as DraftFiles;
const typing =
  (complaint: string, files?: DraftFiles) =>
  (work: Work): Work => ({
    ...work,
    complaints: {
      ...work.complaints,
      [complaint]: {
        ...{ card, open: 'close' },
        forms: { close: { value: { ...EMPTY, comment: 'text' }, files } },
      },
    },
  });

test('stage1-queue AC-61 DF-03: work is kept for its owner and shown to nobody else', () => {
  const state = updated(nobody, 'ex-1', typing('a'));
  expect(isUnfinished(workOf(state, 'ex-1'))).toBe(true);
  expect(workOf(state, 'ex-2')).toEqual(nobody.work);
  // Signed in again, or nobody was here before.
  expect(claimed(state, 'ex-1')).toBe(state);
  expect(claimed(nobody, 'ex-1')).toBe(nobody);
});

test('AC-61: when another person signs in or begins, the work before is over', () => {
  const state = updated(nobody, 'ex-1', typing('a'));
  expect(workOf(claimed(state, 'ex-2'), 'ex-1')).toEqual(nobody.work);
  const other = updated(state, 'ex-2', typing('b'));
  expect(Object.keys(workOf(other, 'ex-2').complaints)).toEqual(['b']);
  expect(workOf(other, 'ex-1')).toEqual(nobody.work);
});

test('AC-61: a late answer changes the work of its own person only', () => {
  const state = updated(nobody, 'ex-1', typing('a'));
  expect(Object.keys(settled(state, 'ex-1', typing('b')).work.complaints)).toEqual(['a', 'b']);
  expect(settled(state, 'ex-2', typing('b'))).toBe(state);
});

test('stage1-look-decisions AC-04: a late answer closes only the window that asked', () => {
  const dialog = { id: 'ex-1', action: 'block' } as const;
  const open: Work = { ...nobody.work, dialog };
  expect(withoutDialog(dialog)(open).dialog).toBeUndefined();
  for (const other of [
    { id: 'ex-2', action: 'block' },
    { id: 'ex-1', action: '2fa-reset' },
  ] as const)
    expect(withoutDialog(other)(open)).toBe(open);
});

test('AC-59: the files of every unfinished closing are known', () => {
  const first = updated(nobody, 'ex-1', typing('a', filesWith('1', null)));
  const { work } = updated(first, 'ex-1', typing('b', filesWith('2')));
  expect([...filesIn(work)]).toEqual(['1', null, '2']);
});
