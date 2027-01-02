import type { BoundaryDraft } from '@msrp/contracts';
import { ApiError } from '@msrp/ui/http';
import { expect, test } from 'vitest';
import { checkedOf, hasNoMap, isChanged, resultOf } from './boundary.ts';

const none: BoundaryDraft = {
  ...{ cityId: 'c', version: 2, base: 'a'.repeat(64), state: 'NONE', districts: [] },
};
const current: BoundaryDraft = { ...none, state: 'CURRENT' };
const item = {
  ...{ kind: 'GAP' as const, districtIds: [], areaM2: 900, published: false },
  outline: { type: 'MultiPolygon' as const, coordinates: [] },
};

test('stage3-boundary-page AC-05 AC-06 (the choice only) ADM-03 G-1: "none" is said only when the server has looked', () => {
  const nothing = { total: 0, items: [] };
  for (const draft of [none, current]) {
    expect(checkedOf(draft)).toEqual({ kind: 'not-checked' });
    expect(checkedOf({ ...draft, problems: nothing })).toEqual({ kind: 'none' });
  }
  expect(checkedOf({ ...current, problems: { total: 1, items: [item] } })).toEqual({
    ...{ kind: 'some', isCut: false },
  });
  expect(checkedOf({ ...current, problems: { total: 140, items: [item] } })).toEqual({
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
