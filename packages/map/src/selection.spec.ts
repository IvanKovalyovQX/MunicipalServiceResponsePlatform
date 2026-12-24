import { expect, test } from 'vitest';
import { NOTHING_SELECTED, nextSelection, type Shown } from './selection.ts';

const open = (objectId: string): Shown => ({ objectId, sectionIds: null });
const closed: Shown = { objectId: null, sectionIds: null };
const street: Shown = { objectId: null, sectionIds: ['a', 'b'] };
const after = (...steps: readonly Shown[]) => steps.reduce(nextSelection, NOTHING_SELECTED).ids;

test('AC-07 MAP-04: an object stays highlighted until another one is chosen', () => {
  expect(after(open('4'))).toEqual(['4']);
  expect(after(open('4'), closed)).toEqual(['4']);
  expect(after(open('4'), closed, closed)).toEqual(['4']);
  expect(after(open('4'), closed, open('5'))).toEqual(['5']);
  expect(after(open('4'), closed, open('5'), closed)).toEqual(['5']);
});

test('AC-07: a newly opened district has no highlight', () => {
  expect(after(closed)).toEqual([]);
});

test('AC-29 MAP-06: a street is highlighted whole, and again after a section is closed', () => {
  expect(after(open('4'), closed, street)).toEqual(['a', 'b']);
  expect(after(street, { ...street, objectId: 'b' })).toEqual(['b']);
  expect(after(street, { ...street, objectId: 'b' }, street)).toEqual(['a', 'b']);
  expect(after(street, closed)).toEqual([]);
});
