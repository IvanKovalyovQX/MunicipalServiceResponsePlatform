import { expect, test } from 'vitest';
import type { BoundaryFacts } from '../domain/boundary-draft.ts';
import type { MapReport } from '../domain/map-report.ts';
import { fingerprintOf, type OutlinedDistrict } from '../domain/outline.ts';
import { BoundaryPublications, type NewPublication } from './boundary-publications.ts';
import type { MapUpdateSnapshot, StoredMapUpdate, StoredPublication } from './map-update.ts';

const NOW = new Date('2027-01-10T10:00:00Z');
const secondsAgo = (seconds: number) => new Date(NOW.getTime() - seconds * 1_000);
const west: OutlinedDistrict = {
  ...{ districtId: 'west', name: { uk: 'Захід', en: 'West' } },
  outline: { type: 'MultiPolygon', coordinates: [] },
};
const base = fingerprintOf([west]);
const facts: BoundaryFacts = {
  ...{ cityId: 'city-a', releaseId: 'release', districts: [west], version: 4, base },
  ...{ savedBy: 'staff-1', savedAt: new Date(0), draft: [west] },
};
const wanted = { version: 4, base, releaseId: 'release', newProblems: 2 };
const name = (text: string) => ({ uk: text, en: text });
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
  ...{ ...job, cityId, cityName: name(cityId) },
});

function setUp(over: Partial<MapUpdateSnapshot> = {}, now = facts, before = over) {
  const snapshot = (given: Partial<MapUpdateSnapshot>): MapUpdateSnapshot => ({
    city: {
      // Neither a disabled city nor one that was never open stands in the way.
      ...{ id: 'city-a', name: name('city-a'), enabled: false, hasSource: false },
      ...{ mapPublishedAt: NOW, isMapOutdated: false },
    },
    facts: { isStaged: true, newestReleaseId: 'release', dataVersion: 2 },
    ...{ update: null, running: null, borders: { last: null, running: null } },
    ...{ seenAt: secondsAgo(29.999), ...given },
  });
  const calls: string[] = [];
  const confirmed: NewPublication[] = [];
  const publications = new BoundaryPublications(
    {
      read: (cityId) => Promise.resolve(cityId === 'city-a' ? snapshot(before) : null),
      async confirming(cityId, work) {
        calls.push('locked');
        if (cityId !== 'city-a') return null;
        return work({
          ...{ facts: now, found: snapshot(over) },
          fail: (id, code) => Promise.resolve(void calls.push(`fail ${id} ${code}`)),
          failBorders: (id, code) => Promise.resolve(void calls.push(`fail ${id} ${code}`)),
          confirm: (it) => Promise.resolve(void confirmed.push(it)),
        });
      },
    },
    { now: () => NOW },
  );
  return { publications, calls, confirmed };
}
const refusal = (field: string, reason: string) => ({
  ...{ status: 409, code: 'CONFLICT', errors: [{ field, reason }] },
});

test('stage3-boundary-publish AC-03 (the cases only) ADM-11 D-12: what was seen is confirmed by the person of the session', async () => {
  const { publications, calls, confirmed } = setUp();
  const answer = await publications.confirm('city-a', wanted, 'staff-2');
  expect(confirmed).toEqual([
    { id: expect.any(String) as string, confirmedBy: 'staff-2', at: NOW, wanted },
  ]);
  expect(calls).toEqual(['locked']);
  expect(answer).toMatchObject({ cityId: 'city-a', processAnswers: true });
  await expect(publications.confirm('other', wanted, 'staff-2')).rejects.toMatchObject({
    status: 404,
  });
  await expect(publications.read('other')).rejects.toMatchObject({ status: 404 });
});

const runs = { running: inCity(update(), 'city-b') };
const borders = (cityId: string, over = {}) => ({
  borders: { last: null, running: inCity(publication(over), cityId) },
});
test.each([
  ['no map', {}, { releaseId: null }, refusal('map', 'REQUIRED')],
  ['no draft', {}, { draft: [] }, refusal('draft', 'REQUIRED')],
  ['another draft', runs, { version: 5 }, { status: 409, code: 'VERSION_CONFLICT' }],
  ['an old draft', runs, { base: 'old' }, refusal('draft', 'INVALID')],
  ['another map', runs, { releaseId: 'newer' }, refusal('releaseId', 'INVALID')],
  ['an update in another city', { ...runs, seenAt: null }, {}, refusal('mapJob', 'INVALID')],
  [
    'an update in this city',
    { running: inCity(update(), 'city-a') },
    {},
    refusal('mapJob', 'INVALID'),
  ],
  ['borders of another city', borders('city-b'), {}, refusal('mapJob', 'INVALID')],
  ['a silent process', { seenAt: secondsAgo(30) }, {}, refusal('importProcess', 'INVALID')],
  ['no process', { seenAt: null }, {}, refusal('importProcess', 'INVALID')],
] as const)(
  'stage3-boundary-publish AC-03 (the cases only) ADM-11 G-2 G-3: refused, and nothing is stored, with %s',
  async (_case, over, changed, problem) => {
    const { publications, calls, confirmed } = setUp(over, { ...facts, ...changed });
    await expect(publications.confirm('city-a', wanted, 'staff-2')).rejects.toMatchObject(problem);
    expect(confirmed).toEqual([]);
    expect(calls).toEqual(['locked']);
  },
);

test('stage3-boundary-publish AC-03 (the order only) ADM-11 G-4 G-7: a second press does not wait for the city that the job holds', async () => {
  const { publications, calls } = setUp(borders('city-a'));
  await expect(publications.confirm('city-a', wanted, 'staff-2')).rejects.toMatchObject(
    refusal('mapJob', 'INVALID'),
  );
  expect(calls).toEqual([]);
  // The other press came between the look and the lock.
  const late = setUp(borders('city-a'), facts, {});
  await expect(late.publications.confirm('city-a', wanted, 'staff-2')).rejects.toMatchObject(
    refusal('mapJob', 'INVALID'),
  );
  expect([late.calls, late.confirmed]).toEqual([['locked'], []]);
});

test('stage3-boundary-publish AC-06 (the cases only) ADM-11 G-3: dead jobs are saved as failed and stop nothing', async () => {
  const { publications, calls, confirmed } = setUp({
    running: inCity(update({ leaseUntil: NOW }), 'city-b'),
    ...borders('city-a', { state: 'CONFIRMED', confirmedAt: secondsAgo(300), leaseUntil: null }),
  });
  await publications.confirm('city-a', wanted, 'staff-2');
  expect(calls).toEqual(['locked', 'fail update-1 INTERRUPTED', 'fail borders-1 INTERRUPTED']);
  expect(confirmed).toHaveLength(1);
});

test('stage3-boundary-publish AC-06 AC-09 (what is told only) ADM-11: the last publication, the other job and a report that waits', async () => {
  const own = publication();
  const here = setUp({ borders: { last: own, running: inCity(own, 'city-a') } });
  expect(await here.publications.read('city-a')).toMatchObject({
    ...{
      otherJob: null,
      reportWaits: false,
      publication: { id: 'borders-1', state: 'PUBLISHING' },
    },
  });
  const dead = setUp({ borders: { last: publication({ leaseUntil: NOW }), running: null } });
  expect((await dead.publications.read('city-a')).publication).toMatchObject({
    ...{ state: 'FAILED', failureCode: 'INTERRUPTED' },
  });
  const elsewhere = { cityId: 'city-b', name: name('city-b') };
  for (const over of [runs, borders('city-b')]) {
    const view = await setUp(over).publications.read('city-a');
    expect(view).toMatchObject({ otherJob: elsewhere, publication: null });
  }
  const waiting = (upToDate: boolean) =>
    setUp({
      update: update({
        ...{ state: 'READY', finishedAt: secondsAgo(5) },
        report: { upToDate } as MapReport,
      }),
    }).publications.read('city-a');
  expect((await waiting(false)).reportWaits).toBe(true);
  // It has nothing to publish.
  expect((await waiting(true)).reportWaits).toBe(false);
});
