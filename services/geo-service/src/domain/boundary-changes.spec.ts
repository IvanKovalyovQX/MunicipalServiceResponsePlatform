import { expect, test } from 'vitest';
import { changesRefusalOf, isEmptied, obstaclesOf, type ChangeGroup } from './boundary-changes.ts';
import type { BoundaryFacts } from './boundary-draft.ts';
import { readWantedChanges } from './boundary-request.ts';
import { fingerprintOf, type OutlinedDistrict } from './outline.ts';

const district: OutlinedDistrict = {
  ...{ districtId: 'west', name: { uk: 'Захід', en: 'West' } },
  outline: { type: 'MultiPolygon', coordinates: [] },
};
const base = fingerprintOf([district]);
const facts: BoundaryFacts = {
  ...{ cityId: 'city', releaseId: 'release', districts: [district], version: 4, base },
  ...{ savedBy: 'a', savedAt: new Date(0), draft: [district] },
};

test('stage3-boundary-preview AC-07 AC-08 (the rule only) ADM-11 G-2: only exactly the draft that an admin sees is counted', () => {
  const refusal = (over: Partial<BoundaryFacts>, wanted = { version: 4, base }) =>
    changesRefusalOf({ ...facts, ...over }, wanted);
  expect(refusal({})).toBeNull();
  expect(refusal({ releaseId: null }, { version: 1, base: 'other' })).toEqual({ kind: 'no-map' });
  expect(refusal({ version: 5 })).toEqual({ kind: 'stale' });
  expect(refusal({ draft: [], base: null })).toEqual({ kind: 'no-draft' });
  expect(refusal({ base: 'of another map' })).toEqual({ kind: 'out-of-date' });
  expect(refusal({}, { version: 4, base: 'f'.repeat(64) })).toEqual({ kind: 'other-base' });
});

test('stage3-boundary-preview AC-03 (the rule only) ADM-11 D-02 D-04 G-1: what prevents a publication', () => {
  const group = (toDistrictId: string | null, buildings: number, areas = 0): ChangeGroup => ({
    ...{ fromDistrictId: 'east', toDistrictId, buildings, streetSegments: 0, areas },
  });
  const buildings = [
    { districtId: 'east', now: 3, after: 0 },
    { districtId: 'none-before', now: 0, after: 0 },
    { districtId: 'some-left', now: 3, after: 1 },
  ];
  expect(obstaclesOf({ groups: [group(null, 2, 1), group('west', 5)], buildings })).toEqual({
    ...{ outside: 3, emptiedDistrictIds: ['east'] },
  });
  expect(obstaclesOf({ groups: [group('west', 5)], buildings: [] })).toEqual({
    ...{ outside: 0, emptiedDistrictIds: [] },
  });
  expect([isEmptied({ now: 1, after: 0 }), isEmptied({ now: 0, after: 0 })]).toEqual([true, false]);
});

test('stage3-boundary-preview AC-08 (the request only) ADM-11: both the version and the base are needed', () => {
  const errors = (query: Record<string, unknown>) => {
    const read = readWantedChanges(query);
    return read.kind === 'wrong-fields' ? read.errors.map((it) => `${it.field} ${it.reason}`) : [];
  };
  expect(readWantedChanges({ version: '4', base, more: 'x' })).toEqual({
    ...{ kind: 'wanted', wanted: { version: 4, base } },
  });
  expect(errors({ version: '0', base })).toEqual([]);
  expect(errors({})).toEqual(['version REQUIRED', 'base REQUIRED']);
  for (const version of ['', 'x', '-1', '1.5', '1e3', ' 1', '99999999999', '4294967296', ['1']]) {
    expect(errors({ version, base }), String(version)).toEqual(['version INVALID']);
  }
  for (const wrong of ['', 'a'.repeat(63), 'A'.repeat(64), [base]]) {
    expect(errors({ version: '1', base: wrong }), String(wrong)).toEqual(['base INVALID']);
  }
});
