import { expect, test } from 'vitest';
import type { FollowFacts } from '../domain/district-follow.ts';
import { DistrictFollowing, type FollowChange } from './district-following.ts';
import type { MapUpdateSnapshot, StoredMapUpdate, StoredPublication } from './map-update.ts';

const NOW = new Date('2027-01-10T10:00:00Z');
const secondsAgo = (seconds: number) => new Date(NOW.getTime() - seconds * 1_000);
const name = { uk: 'Схід', en: 'East' };
const east: FollowFacts = {
  ...{ districtId: 'east', name, version: 3, osmId: 7, editedAt: secondsAgo(60) },
  ...{ requestedAt: null, isInDraft: false },
};
const update = (over: Partial<StoredMapUpdate> = {}): StoredMapUpdate => ({
  ...{ id: 'update-1', state: 'PREPARING', startedBy: 'staff-1', startedAt: secondsAgo(60) },
  ...{ finishedAt: null, leaseUntil: secondsAgo(-30), waitingForImport: false },
  ...{ failureCode: null, failureDistricts: null, report: null, notDrawn: null },
  ...{ confirmedAt: null, confirmedBy: null, releaseId: 'release', dataVersion: 2, ...over },
});
const publication = (over: Partial<StoredPublication> = {}): StoredPublication => ({
  ...{ id: 'borders-1', state: 'PUBLISHING', confirmedBy: 'staff-2' },
  ...{ confirmedAt: secondsAgo(60), leaseUntil: secondsAgo(-30), waitingForImport: false },
  ...{ failureCode: null, finishedAt: null, notDrawn: null, ...over },
});
const inCity = <T extends object>(job: T, cityId: string) => ({
  ...{ ...job, cityId, cityName: name },
});

function setUp(
  over: Partial<MapUpdateSnapshot> = {},
  facts: FollowFacts | null = east,
  before = over,
) {
  const snapshot = (given: Partial<MapUpdateSnapshot>): MapUpdateSnapshot => ({
    city: {
      ...{ id: 'city-a', name, enabled: false, hasSource: true },
      ...{ mapPublishedAt: NOW, isMapOutdated: false },
    },
    facts: { isStaged: true, newestReleaseId: 'release', dataVersion: 2 },
    ...{ update: null, running: null, borders: { last: null, running: null } },
    // A silent process refuses nothing.
    ...{ seenAt: null, ...given },
  });
  const calls: string[] = [];
  const saved: FollowChange[] = [];
  const following = new DistrictFollowing(
    {
      read: (cityId) => Promise.resolve(cityId === 'city-a' ? snapshot(before) : null),
      async following(cityId, _districtId, work) {
        calls.push('locked');
        if (cityId !== 'city-a') return null;
        return work({
          ...{ facts, found: snapshot(over) },
          fail: (id, code) => Promise.resolve(void calls.push(`fail ${id} ${code}`)),
          failBorders: (id, code) => Promise.resolve(void calls.push(`fail ${id} ${code}`)),
          save: (change) => Promise.resolve(void saved.push(change)),
        });
      },
    },
    { now: () => NOW },
  );
  const change = (follow: boolean, cityId = 'city-a', version = 3) =>
    following.change(cityId, 'east', { follow, version }, 'staff-1');
  return { change, calls, saved };
}
const refusal = (field: string, reason: string) => ({
  ...{ status: 409, code: 'CONFLICT', errors: [{ field, reason }] },
});

test('stage3-district-follow AC-01 AC-10 (the cases only) ADM-04 ADM-10: a request and its end are saved with what was before', async () => {
  const asked = setUp();
  await asked.change(true);
  const state = { districtId: 'east', name, manuallyEditedAt: east.editedAt };
  expect(asked.saved).toEqual([
    {
      ...{ action: 'DISTRICT_FOLLOW_REQUESTED', actorId: 'staff-1', at: NOW },
      before: { ...state, followRequestedAt: null },
      after: { ...state, followRequestedAt: NOW },
    },
  ]);
  const since = secondsAgo(10);
  const waits = setUp({}, { ...east, requestedAt: since });
  await waits.change(false);
  expect(waits.saved).toEqual([
    {
      ...{ action: 'DISTRICT_FOLLOW_WITHDRAWN', actorId: 'staff-1', at: NOW },
      before: { ...state, followRequestedAt: since },
      after: { ...state, followRequestedAt: null },
    },
  ]);
  // One that a newer border ended is not told as waiting.
  const ended = setUp({}, { ...east, requestedAt: secondsAgo(90) });
  await ended.change(true);
  expect(ended.saved[0]?.before.followRequestedAt).toBeNull();
});

const borders = (cityId: string, over = {}) => ({
  borders: { last: null, running: inCity(publication(over), cityId) },
});
test.each([
  ['an update of another city', { running: inCity(update(), 'city-b') }],
  ['an update of this city', { running: inCity(update(), 'city-a') }],
  ['borders of this city', borders('city-a')],
  ['borders of another city', borders('city-b')],
] as const)(
  'stage3-district-follow AC-03 (the cases only) ADM-04 D-03 G-5: nothing is stored while there is %s',
  async (_case, over) => {
    // Known before the lock, for which a publication would make it wait.
    const early = setUp(over, null);
    await expect(early.change(true)).rejects.toMatchObject(refusal('mapJob', 'INVALID'));
    expect(early.calls).toEqual([]);
    // Or begun in between. It comes before what is wrong with the district.
    const late = setUp(over, null, {});
    await expect(late.change(true)).rejects.toMatchObject(refusal('mapJob', 'INVALID'));
    expect([late.calls, late.saved]).toEqual([['locked'], []]);
  },
);

test('stage3-district-follow AC-03 (the cases only) ADM-04 G-5: a dead job refuses nothing', async () => {
  const dead = { leaseUntil: secondsAgo(1) };
  for (const over of [
    { running: inCity(update(dead), 'city-b') },
    borders('city-a', { ...dead, state: 'PUBLISHING' }),
  ]) {
    const { change, calls, saved } = setUp(over);
    await change(true);
    expect(calls[1]).toMatch(/^fail .* INTERRUPTED$/);
    expect(saved).toHaveLength(1);
  }
});

test.each([
  ['unknown', null, { status: 404 }],
  ['of another version', { ...east, version: 4 }, { status: 409, code: 'VERSION_CONFLICT' }],
  ['not edited', { ...east, editedAt: null }, refusal('district', 'INVALID')],
  ['without an OSM ID', { ...east, osmId: null }, refusal('osmId', 'REQUIRED')],
  ['in the draft', { ...east, isInDraft: true }, refusal('draft', 'INVALID')],
] as const)(
  'stage3-district-follow AC-03 (the answers only) ADM-04: nothing is stored for a district that is %s',
  async (_case, facts, problem) => {
    const { change, saved } = setUp({}, facts);
    await expect(change(true)).rejects.toMatchObject(problem);
    expect(saved).toEqual([]);
  },
);

test('stage3-district-follow AC-03 (the answers only) ADM-04 G-13: an unknown city, and one without a source', async () => {
  const { change, calls } = setUp();
  await expect(change(true, 'other')).rejects.toMatchObject({ status: 404 });
  expect(calls).toEqual([]);
  const city = {
    ...{ id: 'city-a', name, enabled: true, hasSource: false },
    ...{ mapPublishedAt: NOW, isMapOutdated: false },
  };
  await expect(setUp({ city }).change(true)).rejects.toMatchObject(refusal('source', 'REQUIRED'));
});
