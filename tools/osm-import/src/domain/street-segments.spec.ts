import { expect, test } from 'vitest';
import type { Position } from './osm.ts';
import {
  distance,
  divideLine,
  findIntersections,
  lineLength,
  splitAtIntersections,
} from './street-segments.ts';

const METRES_PER_DEGREE = distance([0, 0], [1, 0]);
/** A straight line along the equator through the given distances in metres. */
const east = (...metres: number[]): Position[] => metres.map((m) => [m / METRES_PER_DEGREE, 0]);

test('finds nodes shared by streets and self-crossings', () => {
  const ways = [{ nodes: [1, 2, 3] }, { nodes: [4, 2, 5] }, { nodes: [6, 7, 8, 7] }];
  expect(findIntersections(ways)).toEqual(new Set([2, 7]));
});

test('splits a street at inner intersections only', () => {
  const parts = splitAtIntersections([1, 2, 3, 4], east(0, 10, 20, 30), new Set([1, 3, 4]));
  expect(parts).toEqual([east(0, 10, 20), east(20, 30)]);
});

test.each([
  { metres: 299, parts: 1 },
  { metres: 300, parts: 1 },
  { metres: 301, parts: 2 },
  { metres: 600, parts: 2 },
  { metres: 1000, parts: 4 },
])('divides $metres m into $parts', ({ metres, parts }) => {
  const divided = divideLine(east(0, metres));
  expect(divided).toHaveLength(parts);
  for (const part of divided) expect(lineLength(part)).toBeCloseTo(metres / parts, 3);
});

test('keeps bends and leaves no gaps', () => {
  const line = east(0, 50, 320, 330, 700);
  const divided = divideLine(line);
  expect(divided).toHaveLength(3);
  expect(divided[0]![0]).toEqual(line[0]);
  expect(divided[2]!.at(-1)).toEqual(line.at(-1));
  for (let i = 1; i < divided.length; i++) expect(divided[i]![0]).toEqual(divided[i - 1]!.at(-1));
  expect(divided.flat()).toEqual(expect.arrayContaining(line));
});

test('ignores a street with no length', () => {
  expect(divideLine(east(5, 5))).toEqual([]);
});
