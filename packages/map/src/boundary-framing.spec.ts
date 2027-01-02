import type { Outline, Position } from '@msrp/contracts';
import { expect, test } from 'vitest';
import { boundsOf, firstView, namePoint } from './boundary-framing.ts';

const ring = (west: number, south: number, east: number, north: number): Position[] => [
  ...([
    [west, south],
    [east, south],
    [east, north],
    [west, north],
    [west, south],
  ] as Position[]),
];
const area = (...parts: Position[][][]): Outline => ({ type: 'MultiPolygon', coordinates: parts });

test('stage3-boundary-page AC-02 (framing only) ADM-02 G-3: the first view holds a draft that leaves the published map', () => {
  const published = area([ring(30, 50, 31, 51)]);
  const draft = area([ring(29.5, 50.2, 30.5, 51.5)], [ring(32, 50, 32.1, 50.1)]);
  expect(firstView([{ outline: published }], [{ outline: draft }])).toEqual([29.5, 50, 32.1, 51.5]);
  expect(firstView([], [])).toEqual([-180, -85, 180, 85]);
  expect(boundsOf([])).toBeNull();
  expect(boundsOf([area()])).toBeNull();
});

test('stage3-boundary-page AC-04 (framing only) ADM-03 G-12: a long thin place is framed from end to end', () => {
  expect(boundsOf([area([ring(30, 50, 30.9, 50.00001)])])).toEqual([30, 50, 30.9, 50.00001]);
});

test('stage3-boundary-page AC-02 (names only) ADM-02: the name stands inside the largest part, and not in a hole', () => {
  // A hole takes the middle, and only the east side is wide.
  const part = [ring(0, 0, 10, 4), ring(1, 0.1, 6, 3.9).toReversed()];
  const [x, y] = namePoint(area([ring(20, 0, 21, 1)], part))!;
  expect(x).toBeCloseTo(8);
  expect(y).toBeGreaterThan(0.1);
  expect(y).toBeLessThan(3.9);
  // The middle of the box of this one lies outside of it.
  const corner: Position[] = [
    [0, 0],
    [10, 0],
    [10, 1],
    [1, 1],
    [1, 10],
    [0, 10],
    [0, 0],
  ];
  const [cornerX, cornerY] = namePoint(area([corner]))!;
  expect(cornerX < 1 || cornerY < 1).toBe(true);
  expect(namePoint(area())).toBeNull();
});
