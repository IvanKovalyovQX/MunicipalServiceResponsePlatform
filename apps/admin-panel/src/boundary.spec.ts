import type { BoundaryDraft, Problem } from '@msrp/contracts';
import { ApiError } from '@msrp/ui/http';
import { expect, test } from 'vitest';
import {
  areaAround,
  checkedOf,
  formatDegrees,
  hasNoMap,
  isChanged,
  isConflict,
  mayBeStored,
  refusalOf,
  resultOf,
  toDegrees,
} from './boundary.ts';

const none: BoundaryDraft = {
  ...{ cityId: 'c', version: 2, base: 'a'.repeat(64), state: 'NONE', districts: [] },
};
const current: BoundaryDraft = { ...none, state: 'CURRENT' };
const item = {
  ...{ kind: 'GAP' as const, districtIds: [], areaM2: 900, published: false },
  outline: { type: 'MultiPolygon' as const, coordinates: [] },
};

test('stage3-boundary-page AC-05 AC-06 (the choice only) ADM-03 G-1: "none" is said only when the server has looked', () => {
  const nothing = { total: 0, newTotal: 0, items: [] };
  for (const draft of [none, current]) {
    expect(checkedOf(draft)).toEqual({ kind: 'not-checked' });
    expect(checkedOf({ ...draft, problems: nothing })).toEqual({ kind: 'none' });
  }
  expect(checkedOf({ ...current, problems: { total: 1, newTotal: 0, items: [item] } })).toEqual({
    ...{ kind: 'some', isCut: false },
  });
  expect(checkedOf({ ...current, problems: { total: 140, newTotal: 0, items: [item] } })).toEqual({
    ...{ kind: 'some', isCut: true },
  });
  const old: BoundaryDraft = { ...current, state: 'OUT_OF_DATE' };
  for (const draft of [old, { ...old, problems: nothing }]) {
    expect(checkedOf(draft)).toEqual({ kind: 'out-of-date' });
  }
});

test('stage3-boundary-page AC-08 (the choice only) ADM-11 G-2: a refused discard is explained by what is read then', () => {
  expect(isChanged(new ApiError(409, 'VERSION_CONFLICT'))).toBe(true);
  for (const other of [
    ...[new ApiError(409, 'CONFLICT'), new ApiError(502, 'UPSTREAM_UNAVAILABLE')],
    ...[new ApiError(503, 'SERVICE_UNAVAILABLE'), new TypeError('no network'), undefined],
  ]) {
    expect(isChanged(other)).toBe(false);
  }
  expect(resultOf(true, none)).toBe('gone');
  expect(resultOf(true, current)).toBe('changed');
  // Nothing is known, so nothing is claimed.
  expect(resultOf(true, undefined)).toBeUndefined();
  expect(resultOf(false, undefined)).toBe('done');
  expect(resultOf(false, none)).toBe('done');
});

test('stage3-boundary-page AC-01 (the choice only) ADM-02: only the refusal about the map says that there is none', () => {
  const refusal = (field: string) =>
    new ApiError(409, 'CONFLICT', { errors: [{ field, reason: 'REQUIRED' }] });
  expect(hasNoMap(refusal('map'))).toBe(true);
  for (const other of [refusal('base'), new ApiError(409, 'CONFLICT'), new TypeError('x'), null]) {
    expect(hasNoMap(other)).toBe(false);
  }
});

const WEST = '11111111-1111-4111-8111-111111111111';
const EAST = '22222222-2222-4222-8222-222222222222';
const refused = (status: number, ...errors: NonNullable<Problem['errors']>) =>
  new ApiError(status, status === 409 ? 'CONFLICT' : 'VALIDATION_FAILED', { errors });
const tooLong = { field: 'districts.points', reason: 'TOO_LONG' as const };

test('stage3-boundary-move AC-07 (the reasons only) ADM-03 G-11: every wrong district is named, with its place when that is known', () => {
  const place: [number, number] = [30.5, 50.5];
  const field = 'districts.outline';
  const failure = refused(
    400,
    { field, reason: 'SELF_INTERSECTION', districtId: WEST, place },
    { field, reason: 'INVALID', districtId: EAST },
  );
  expect(refusalOf(failure)).toEqual({
    kind: 'shapes',
    shapes: [
      { districtId: WEST, kind: 'crosses', place },
      { districtId: EAST, kind: 'notArea' },
    ],
  });
  for (const large of [refused(400, tooLong), refused(413)]) {
    expect(refusalOf(large)).toEqual({ kind: 'tooLarge' });
  }
});

test('stage3-boundary-move AC-07 AC-08 (the choice only) ADM-11 G-2 G-6: a save without an answer may be stored, and a refused one is not', () => {
  const [lost, down, upstream] = [
    new TypeError('no network'),
    new ApiError(503, 'SERVICE_UNAVAILABLE'),
    new ApiError(502, 'UPSTREAM_UNAVAILABLE'),
  ];
  for (const failure of [lost, down, upstream]) {
    expect(refusalOf(failure)).toEqual({ kind: 'failed' });
    expect(mayBeStored(failure)).toBe(true);
  }
  for (const failure of [
    ...[refused(400, tooLong), refused(413), new ApiError(401, 'UNAUTHENTICATED')],
    ...[new ApiError(403, 'FORBIDDEN'), new ApiError(409, 'VERSION_CONFLICT')],
  ]) {
    expect(mayBeStored(failure)).toBe(false);
  }
  const ended = new ApiError(401, 'UNAUTHENTICATED');
  expect(refusalOf(ended)).toEqual({ kind: 'other', failure: ended });
});

test('stage3-boundary-move AC-08 (the choice only) ADM-11 G-6: another version, other districts and an out-of-date draft are conflicts', () => {
  const because = (field: string) => refused(409, { field, reason: 'INVALID' });
  for (const conflict of [
    ...[new ApiError(409, 'VERSION_CONFLICT'), because('base'), because('draft')],
  ]) {
    expect(isConflict(conflict)).toBe(true);
  }
  for (const other of [
    ...[because('map'), refused(409), refused(400, { field: 'base', reason: 'INVALID' })],
    ...[new ApiError(503, 'SERVICE_UNAVAILABLE'), new TypeError('no network'), undefined],
  ]) {
    expect(isConflict(other)).toBe(false);
  }
});

test('stage3-boundary-move AC-02 (the coordinates only) ADM-02 G-10: 7 decimals in the language, and a comma or a point when typed', () => {
  expect(formatDegrees(50.45, 'en')).toBe('50.4500000');
  expect(formatDegrees(50.45, 'uk')).toBe('50,4500000');
  for (const locale of ['en', 'uk']) {
    for (const value of [-30.1234567, 0, 179.9999999]) {
      expect(toDegrees(formatDegrees(value, locale), 180)).toBe(value);
    }
  }
  expect(toDegrees(' 50,45 ', 90)).toBe(50.45);
  expect(toDegrees('\u221250.45', 90)).toBe(-50.45);
  expect([toDegrees('90', 90), toDegrees('-180', 180)]).toEqual([90, -180]);
  for (const wrong of ['', ' ', '90.0000001', '-91', '50.', '.5', '1e1', '0x10', '50 45', 'x']) {
    expect(toDegrees(wrong, 90), wrong).toBeUndefined();
  }
  expect(toDegrees('50,450.1', 90)).toBeUndefined();
});

test('stage3-boundary-move AC-07 (the place only) ADM-03: the area around a place is closed and has it in the middle', () => {
  const ring = areaAround([30.5, 50.5]).coordinates[0]![0]!;
  expect(ring).toHaveLength(5);
  expect(ring[0]).toEqual(ring[4]);
  const middle = (axis: 0 | 1) => (ring[0]![axis] + ring[2]![axis]) / 2;
  expect(middle(0)).toBeCloseTo(30.5, 9);
  expect(middle(1)).toBeCloseTo(50.5, 9);
});
