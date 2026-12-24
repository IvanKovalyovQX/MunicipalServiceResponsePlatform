import { expect, test } from 'vitest';
import { checkTiles } from './tile-check.ts';

const house = { layer: 'buildings', id: 'house', area: 132 };
const street = { layer: 'streets', id: 'street', area: 3118 };

test('AC-50 MAP-03: an object may be in several tiles', () => {
  const found = [house, street, street];
  expect(checkTiles([house, street], found)).toEqual({ missing: [], mistaken: [] });
});

test('AC-50: names the objects that are in no tile', () => {
  expect(checkTiles([house, street], [house])).toEqual({ missing: ['street'], mistaken: [] });
});

test('MAP-04: notices a shape with the ID of another object', () => {
  const found = [house, { ...street, id: 'house' }];
  expect(checkTiles([house, street], found)).toEqual({ missing: ['street'], mistaken: ['house'] });
});

test('MAP-04: notices an ID that was not given', () => {
  expect(checkTiles([house], [house, street]).mistaken).toEqual(['street']);
});
