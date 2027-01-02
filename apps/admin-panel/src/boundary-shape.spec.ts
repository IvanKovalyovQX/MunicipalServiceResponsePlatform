import type { Outline, Position } from '@msrp/contracts';
import { expect, test } from 'vitest';
import { at, EAST, eastShape, shape, WEST, westShape, westWithMiddle } from './boundary-example.ts';
import {
  isSameArea,
  joinSides,
  metresBetween,
  pointsOf,
  sidesAt,
  stepFrom,
  withMoved,
  withoutAdded,
} from './boundary-shape.ts';

const pair = (west: Outline, east: Outline) => [
  { districtId: WEST, outline: west },
  { districtId: EAST, outline: east },
];

test.each([0, 50, -65])(
  'stage3-boundary-move AC-02 (metres only) ADM-02 G-10: a step is as long on the ground in every direction at latitude %i',
  (latitude) => {
    // Lengths of a degree on the ellipsoid of the map, not those of the code under test.
    const north = 111_132.95 - 559.85 * Math.cos((2 * latitude * Math.PI) / 180);
    const east = 111_412.88 * Math.cos((latitude * Math.PI) / 180);
    const start: Position = [30, latitude];
    for (const metres of [1, 10, 100]) {
      const [, up] = stepFrom(start, 'north', metres);
      const [, down] = stepFrom(start, 'south', metres);
      const [right] = stepFrom(start, 'east', metres);
      const [left] = stepFrom(start, 'west', metres);
      const near = (real: number) => Math.abs(real / metres - 1);
      for (const real of [(up - latitude) * north, (latitude - down) * north]) {
        expect(near(real)).toBeLessThan(metres === 1 ? 0.02 : 0.01);
      }
      for (const real of [(right - 30) * east, (30 - left) * east]) {
        expect(near(real)).toBeLessThan(metres === 1 ? 0.02 : 0.01);
      }
    }
  },
);

test('stage3-boundary-move AC-02 (rounding only) ADM-02 G-1: a step ends at 7 decimals and keeps the other coordinate', () => {
  const [longitude, latitude] = stepFrom([30.1234567, 50.7654321], 'west', 10);
  expect(latitude).toBe(50.7654321);
  expect(Number(longitude.toFixed(7))).toBe(longitude);
  expect(metresBetween([30.1234567, 50.7654321], [longitude, latitude])).toBeCloseTo(10, 1);
});

test('stage3-boundary-move AC-02 (rings only) ADM-02 G-1: a point moves in every ring, at both ends of a closed one, in holes and in other parts', () => {
  const corner = at(0, 0);
  const ring = westShape.coordinates[0]![0]!;
  const both: Outline = {
    type: 'MultiPolygon',
    coordinates: [
      [ring, [...ring.slice(2), ring[1]!, ring[2]!]],
      [[corner, at(9, 9), at(0, 9), corner]],
    ],
  };
  const moved = withMoved(both, corner, at(-5, 0));
  const all = moved.coordinates.flat(2);
  expect(all.filter((it) => String(it) === String(corner))).toEqual([]);
  expect(all.filter((it) => String(it) === String(at(-5, 0)))).toHaveLength(5);
  for (const it of moved.coordinates.flat()) expect(it[0]).toEqual(it.at(-1));
  expect(pointsOf(moved).size).toBe(pointsOf(both).size);
});

test("stage3-boundary-move AC-02 (the neighbour's side) ADM-02 G-1: a point on a side of a neighbour becomes a point of both", () => {
  const { districts, added } = joinSides(pair(westWithMiddle, eastShape));
  expect(districts[0]!.outline).toBe(westWithMiddle);
  const ring = districts[1]!.outline.coordinates[0]![0]!;
  // Between the two ends of the side, in the direction of the ring.
  expect(ring).toEqual([
    at(400, 0),
    at(800, 0),
    at(800, 400),
    at(400, 400),
    at(400, 200),
    at(400, 0),
  ]);
  expect([...added.keys()]).toEqual([EAST]);
  expect(withoutAdded(districts[1]!.outline, added.get(EAST))).toEqual(eastShape);
});

test('stage3-boundary-move AC-02 (5 cm) ADM-02 G-1: a point counts as on the side up to 5 cm from it, in its own place', () => {
  const beside = (east: number) =>
    joinSides(pair(shape([0, 0], [400, 0], [400 + east, 200], [400, 400], [0, 400]), eastShape))
      .districts[1]!.outline.coordinates[0]![0]!;
  expect(beside(0.04)).toContainEqual(at(400.04, 200));
  expect(beside(-0.04)).toContainEqual(at(399.96, 200));
  expect(beside(0.07)).toEqual(eastShape.coordinates[0]![0]);
  // Several on one side stand in its order, and a point past an end is not on it.
  const three = shape([0, 0], [400, 0], [400, 100], [400, 300], [400, 350], [400, 420], [0, 420]);
  const ring = joinSides(pair(three, eastShape)).districts[1]!.outline.coordinates[0]![0]!;
  expect(ring.slice(3, 7)).toEqual([at(400, 400), at(400, 350), at(400, 300), at(400, 100)]);
  expect(ring).not.toContainEqual(at(400, 420));
});

test('stage3-boundary-move AC-NFR-02 (the sides of a drag) ADM-02 G-13: only the neighbours of a point are joined to it', () => {
  const sides = sidesAt(pair(westShape, eastShape), at(400, 400));
  expect(sides.map(([other]) => other)).toEqual([at(400, 0), at(0, 400), at(800, 400)]);
  for (const side of sides) expect(side[1]).toEqual(at(400, 400));
});

test('stage3-boundary-move AC-08 (the comparison only) ADM-11 G-6: the same area in another order of its points is the same, and a moved point is not', () => {
  const [ring] = westShape.coordinates[0]!;
  const open = ring!.slice(0, -1);
  const turned = [...open.slice(2), ...open.slice(0, 2), open[2]!];
  const as = (...rings: Position[][]): Outline => ({ type: 'MultiPolygon', coordinates: [rings] });
  expect(isSameArea(westShape, as(turned))).toBe(true);
  expect(isSameArea(westShape, as(turned.toReversed()))).toBe(true);
  expect(isSameArea(westShape, westWithMiddle)).toBe(true);
  expect(isSameArea(westShape, shape([0, 0], [400, 0], [400, 400], [0, 400.02]))).toBe(false);
  expect(isSameArea(westShape, as(ring!, [at(1, 1), at(2, 2), at(2, 1), at(1, 1)]))).toBe(false);
  expect(
    isSameArea(westWithMiddle, shape([0, 0], [400, 0], [401, 200], [400, 400], [0, 400])),
  ).toBe(false);
});
