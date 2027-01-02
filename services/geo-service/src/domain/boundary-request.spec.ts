import { expect, test } from 'vitest';
import { readDraft } from './boundary-request.ts';

const WEST = 'aaaaaaaa-0000-4000-8000-000000000001';
const EAST = 'aaaaaaaa-0000-4000-8000-000000000002';
const base = 'ab'.repeat(32);
const ring = [
  ...[
    [30, 50],
    [31, 50],
    [31, 51],
  ],
  [30, 50],
];
const shape = (...rings: unknown[]) => ({ type: 'MultiPolygon', coordinates: [rings] });
const body = (...districts: unknown[]) => ({ version: 0, base, districts });
const one = (outline: unknown, districtId: unknown = WEST) => body({ districtId, outline });
const errorsOf = (value: unknown) => {
  const read = readDraft(value);
  return read.kind === 'wrong-fields' ? read.errors : read.kind;
};
/** A ring that goes to and fro, with this many positions. */
const long = (count: number) => [
  ...Array.from({ length: count - 1 }, (_it, index) => [30 + (index % 7) / 10, 50]),
  [30, 50],
];

test('stage3-boundary-drafts AC-05 (the form only) ADM-03 D-09: the body itself', () => {
  for (const wrong of [undefined, null, 'x', 1, [], { ...body(), force: true }]) {
    expect(errorsOf(wrong)).toBe('wrong-body');
  }
  expect(errorsOf({})).toEqual(
    ['version', 'base', 'districts'].map((field) => ({ field, reason: 'REQUIRED' })),
  );
  for (const version of [-1, 2_147_483_647, 1.5, '1', null]) {
    expect(errorsOf({ ...body(), version })).toEqual([{ field: 'version', reason: 'INVALID' }]);
  }
  for (const wrong of [base.slice(1), base.toUpperCase(), `${base}a`, 5]) {
    expect(errorsOf({ ...body(), base: wrong })).toEqual([{ field: 'base', reason: 'INVALID' }]);
  }
  expect(errorsOf({ ...body(), districts: {} })).toEqual([
    { field: 'districts', reason: 'INVALID' },
  ]);
  expect(readDraft({ ...body(), version: 2_147_483_646 }).kind).toBe('wanted');
});

test('stage3-boundary-drafts AC-05 (the form only) ADM-03 D-09: each wrong district is named', () => {
  const good = { districtId: EAST, outline: shape(ring) };
  expect(
    errorsOf(
      body(
        ...[good, 5, { ...good, name: 'x' }, { outline: shape(ring) }],
        ...[{ districtId: 'x', outline: shape(ring) }, { districtId: WEST }],
        { ...good, districtId: EAST.toUpperCase() },
      ),
    ),
  ).toEqual([
    { field: 'districts.1', reason: 'INVALID' },
    { field: 'districts.2', reason: 'INVALID' },
    { field: 'districts.3.districtId', reason: 'REQUIRED' },
    { field: 'districts.4.districtId', reason: 'INVALID' },
    { field: 'districts.5.outline', reason: 'REQUIRED', districtId: WEST },
    { field: 'districts.6.districtId', reason: 'INVALID', districtId: EAST },
  ]);
});

const closed = (...positions: unknown[]) => shape([...positions, positions[0]]);
const [a, b, c] = ring;
test.each([
  ['another type', { type: 'Polygon', coordinates: [ring] }],
  ['a system of coordinates', { ...shape(ring), crs: { type: 'name' } }],
  ['a box', { ...shape(ring), bbox: [30, 50, 31, 51] }],
  ['no object', [ring]],
  ['no coordinates', { type: 'MultiPolygon' }],
  ['no areas', { type: 'MultiPolygon', coordinates: [] }],
  ['an area without rings', shape()],
  ['a ring without positions', shape([])],
  ['a level too few', { type: 'MultiPolygon', coordinates: [ring] }],
  ['a level too many', shape([ring])],
  ['three numbers', closed([30, 50, 1], b, c)],
  ['one number', closed([30], b, c)],
  ['a text', closed(['30', 50], b, c)],
  ['no number', closed([Number.NaN, 50], b, c)],
  ['an endless number', closed([Infinity, 50], b, c)],
  ['a latitude of 91', closed([30, 91], b, c)],
  ['a longitude of 181', closed([-181, 50], b, c)],
  ['an open ring', shape([a, b, c, [30, 51]])],
  ['three positions', shape([a, b, a])],
  ['two different positions', shape([a, b, a, b, a])],
  ['two after rounding', shape([a, b, [31, 50.00000001], a])],
  ['a wrong hole', shape(ring, [a, b, c])],
])(
  'stage3-boundary-drafts AC-05 AC-NFR-03 (the form only) ADM-03 D-09: an outline with %s is refused',
  (_what, outline) => {
    expect(errorsOf(one(outline))).toEqual([
      { field: 'districts.0.outline', reason: 'INVALID', districtId: WEST },
    ]);
  },
);

test('stage3-boundary-drafts AC-05 (limits only) D-09: 100 districts and 10,000 positions are the most', () => {
  const many = (count: number) => body(...Array.from({ length: count }, () => 5));
  expect(errorsOf(many(101))).toEqual([{ field: 'districts', reason: 'TOO_LONG' }]);
  expect(errorsOf(many(100))).toHaveLength(100);

  // Over two districts and a hole, with the closing positions.
  const sized = (last: number) =>
    body(
      { districtId: WEST, outline: shape(long(4_000), long(3_000)) },
      { districtId: EAST, outline: shape(long(last)) },
    );
  expect(readDraft(sized(3_000)).kind).toBe('wanted');
  // And nothing else is named.
  expect(errorsOf({ ...sized(3_001), version: 'x' })).toEqual([
    { field: 'districts.points', reason: 'TOO_LONG' },
  ]);
});

test('stage3-boundary-drafts AC-03 (the form only) ADM-11 D-09: outlines are rounded and made anew', () => {
  const sent = one(
    {
      type: 'MultiPolygon',
      coordinates: [[closed([30.123456789, 50], b, c).coordinates[0]![0], ring], [ring]],
    },
    WEST.toUpperCase(),
  );
  const read = readDraft(sent);
  expect(read).toEqual({
    kind: 'wanted',
    wanted: {
      ...{ version: 0, base },
      districts: [
        {
          districtId: WEST,
          outline: {
            type: 'MultiPolygon',
            coordinates: [[[[30.1234568, 50], b, c, [30.1234568, 50]], ring], [ring]],
          },
        },
      ],
    },
  });
});
