import { expect, test } from 'vitest';
import { clickAction, pickObject } from './pick-object.ts';

const house = { layer: 'buildings', id: 'house', area: 300 };
const extension = { layer: 'buildings', id: 'extension', area: 40 };
const park = { layer: 'areas', id: 'park', area: 20_000 };
const playground = { layer: 'areas', id: 'playground', area: 400 };
const stop = { layer: 'areas', id: 'stop', area: 30 };
const street = { layer: 'streets', id: 'street', area: 10 };

test.each([
  ['a building in a park', [park, house], 'house'],
  ['a stop over a street', [street, stop], 'stop'],
  ['everything at once', [street, park, house], 'house'],
  ['a street alone', [street], 'street'],
])('AC-02 MAP-05: %s', (_name, features, expected) => {
  expect(pickObject(features)).toBe(expected);
  expect(pickObject(features.toReversed())).toBe(expected);
});

test.each([
  ['a playground in a park', [park, playground], 'playground'],
  ['an extension over a house', [house, extension], 'extension'],
])('AC-03 MAP-05: the smaller object wins: %s', (_name, features, expected) => {
  expect(pickObject(features)).toBe(expected);
  expect(pickObject(features.toReversed())).toBe(expected);
});

test('AC-05 MAP-04: below zoom 15 a click only zooms in', () => {
  expect(clickAction(14.99, [house])).toEqual({ kind: 'zoom' });
  expect(clickAction(14.99, [])).toEqual({ kind: 'zoom' });
  expect(clickAction(15, [house])).toEqual({ kind: 'select', id: 'house' });
});

test('AC-07 MAP-04: a click on empty space does nothing', () => {
  expect(clickAction(17, [])).toEqual({ kind: 'none' });
});
