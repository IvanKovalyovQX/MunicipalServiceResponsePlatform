import { expect, test } from 'vitest';
import {
  followRefusalOf,
  readFollow,
  requestTime,
  waitsSince,
  type FollowFacts,
} from './district-follow.ts';

const at = (second: number) => new Date(Date.UTC(2027, 0, 10, 10, 0, second));
const edited: FollowFacts = {
  ...{ districtId: 'east', name: { uk: 'Схід', en: 'East' }, version: 3, osmId: 7 },
  ...{ editedAt: at(1), requestedAt: null, isInDraft: false },
};
const waiting = { ...edited, requestedAt: at(2) };
const follow = { follow: true, version: 3 };
const withdraw = { follow: false, version: 3 };

test('stage3-district-follow AC-08 (the cases only) ADM-04 G-4: a new border ends the request', () => {
  expect(waitsSince(edited)).toBeNull();
  expect(waitsSince(waiting)).toEqual(at(2));
  expect(waitsSince({ ...waiting, editedAt: at(3) })).toBeNull();
  expect(waitsSince({ ...waiting, editedAt: at(2) })).toBeNull();
  expect(waitsSince({ editedAt: null, requestedAt: at(2) })).toBeNull();
});

test('stage3-district-follow AC-01 (the time only) ADM-04: a request is later than the mark, whatever the clocks say', () => {
  expect(requestTime(at(1), at(5))).toEqual(at(5));
  for (const now of [at(1), at(0)]) expect(requestTime(at(1), now) > at(1)).toBe(true);
});

test('stage3-district-follow AC-01 AC-08 (the cases only) ADM-04: an edited district can follow, and take it back', () => {
  expect(followRefusalOf(edited, follow, true)).toBeNull();
  expect(followRefusalOf(waiting, withdraw, true)).toBeNull();
  // What stops a request does not stop its end.
  const stuck = { ...waiting, osmId: null, isInDraft: true };
  expect(followRefusalOf(stuck, withdraw, false)).toBeNull();
});

test.each([
  ['unknown', null, follow, true, 'unknown-district'],
  ['older', { ...edited, editedAt: null }, { ...follow, version: 2 }, true, 'stale'],
  ['older, to take back', waiting, { ...withdraw, version: 2 }, true, 'stale'],
  ['not edited', { ...edited, editedAt: null, osmId: null }, follow, true, 'other-state'],
  ['not edited, to take back', { ...waiting, editedAt: null }, withdraw, true, 'other-state'],
  ['already waiting', { ...waiting, osmId: null }, follow, false, 'other-state'],
  ['not waiting', edited, withdraw, true, 'other-state'],
  ['without an OSM ID', { ...edited, osmId: null, isInDraft: true }, follow, false, 'no-osm-id'],
  ['in a city without a source', { ...edited, isInDraft: true }, follow, false, 'no-source'],
  ['in the draft', { ...edited, isInDraft: true }, follow, true, 'in-draft'],
] as const)(
  'stage3-district-follow AC-03 (the cases and their order only) ADM-04 D-03 D-04 G-6 G-13: refused when the district is %s',
  (_case, facts, wanted, hasSource, refusal) => {
    expect(followRefusalOf(facts, wanted, hasSource)).toBe(refusal);
  },
);

test('stage3-district-follow AC-02 (the body only) ADM-04: only an answer to both questions is accepted', () => {
  expect(readFollow(follow)).toEqual({ kind: 'wanted', wanted: follow });
  expect(readFollow(withdraw)).toEqual({ kind: 'wanted', wanted: withdraw });
  for (const body of [undefined, null, 'x', 1, [], { ...follow, more: 1 }]) {
    expect(readFollow(body), JSON.stringify(body)).toMatchObject({ kind: 'wrong-body' });
  }
  expect(readFollow({})).toMatchObject({
    errors: [
      { field: 'follow', reason: 'REQUIRED' },
      { field: 'version', reason: 'REQUIRED' },
    ],
  });
  for (const version of [0, -1, 1.5, '3', null, 2_147_483_647]) {
    expect(readFollow({ follow: true, version }), String(version)).toEqual({
      ...{ kind: 'wrong-fields', errors: [{ field: 'version', reason: 'INVALID' }] },
    });
  }
  expect(readFollow({ follow: 'true', version: 3 })).toEqual({
    ...{ kind: 'wrong-fields', errors: [{ field: 'follow', reason: 'INVALID' }] },
  });
});
