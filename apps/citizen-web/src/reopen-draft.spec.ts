import { beforeEach, expect, test, vi } from 'vitest';
import { reopenDrafts } from './reopen-draft.ts';

beforeEach(() => reopenDrafts.clear());

test('stage1-moderation AC-50: the text of each complaint is kept for its author', () => {
  reopenDrafts.open('olena', 'one');
  reopenDrafts.change('olena', 'one', { reason: '1' });
  reopenDrafts.open('olena', 'two');
  expect(reopenDrafts.find('olena', 'one')).toEqual({ reason: '1' });
  reopenDrafts.end('olena', 'two');
  expect(reopenDrafts.find('olena', 'two')).toBeUndefined();
  expect(reopenDrafts.find('olena', 'one')).toEqual({ reason: '1' });
});

test('AC-53 PRV-01: nobody else sees or changes it', () => {
  reopenDrafts.open('olena', 'one');
  reopenDrafts.change('olena', 'one', { reason: '1' });
  expect(reopenDrafts.find('petro', 'one')).toBeUndefined();
  reopenDrafts.change('petro', 'one', { reason: '2' });
  reopenDrafts.end('petro', 'one');
  expect(reopenDrafts.find('olena', 'one')).toEqual({ reason: '1' });
  // The first text of the next person removes everything of the one before.
  reopenDrafts.open('petro', 'two');
  expect(reopenDrafts.find('olena', 'one')).toBeUndefined();
});

test('a late answer does not bring back a text that is over', () => {
  const changed = vi.fn();
  reopenDrafts.open('olena', 'one');
  reopenDrafts.end('olena', 'one');
  const stop = reopenDrafts.subscribe(changed);
  reopenDrafts.change('olena', 'one', { sentVersion: 3 });
  expect(changed).not.toHaveBeenCalled();
  expect(reopenDrafts.find('olena', 'one')).toBeUndefined();
  stop();
});
