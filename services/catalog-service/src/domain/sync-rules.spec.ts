import { expect, test } from 'vitest';
import { isSuccessful, readCityId, readDistrict, readPage, requireDistinct } from './published.ts';

const ID = 'aaaaaaaa-0000-4000-8000-000000000001';

test.each([
  ['nothing', null],
  ['a list instead of a page', []],
  ['no items', { nextCursor: null }],
  ['items that are not a list', { items: {}, nextCursor: null }],
  ['no cursor field', { items: [] }],
  ['an empty cursor', { items: [], nextCursor: '' }],
])('AC-12 ADM-04: a page with %s is refused', (_label, body) => {
  expect(() => readPage(body)).toThrow('INVALID');
});

test.each([
  ['no ID', { name: { uk: 'Р', en: 'D' } }],
  ['an ID that is not one', { id: '../x', name: { uk: 'Р', en: 'D' } }],
  ['no name', { id: ID }],
  ['one language', { id: ID, name: { uk: 'Р' } }],
  ['an empty name', { id: ID, name: { uk: 'Р', en: '' } }],
])('AC-12 ADM-04: a district with %s is refused', (_label, item) => {
  expect(() => readDistrict(item)).toThrow('INVALID');
});

test('only the needed fields are kept', () => {
  const item = { id: ID, name: { uk: 'Р', en: 'D', de: 'B' }, bbox: [1, 2, 3, 4] };
  expect(readDistrict(item)).toEqual({ id: ID, name: { uk: 'Р', en: 'D' } });
  expect(readCityId({ id: ID, name: 'not read' })).toBe(ID);
  expect(() => requireDistinct([ID, ID])).toThrow('INVALID');
});

test('AC-11 AC-12 DF-04: when a run counts as successful', () => {
  expect(isSuccessful({ cities: 0, applied: 0 })).toBe(true);
  expect(isSuccessful({ cities: 2, applied: 1 })).toBe(true);
  expect(isSuccessful({ cities: 2, applied: 0 })).toBe(false);
});
