import { expect, test, vi } from 'vitest';
import type { ChangedObject, CountedChanges } from '../domain/boundary-changes.ts';
import type { BoundaryFacts } from '../domain/boundary-draft.ts';
import { fingerprintOf, type OutlinedDistrict } from '../domain/outline.ts';
import { BoundaryChanges, type BoundaryChangesStore } from './boundary-changes.ts';
import type { OpenComplaintCounts } from './map-effects.ts';
import { unavailable } from './problems.ts';

const west: OutlinedDistrict = {
  ...{ districtId: 'west', name: { uk: 'Захід', en: 'West' } },
  outline: { type: 'MultiPolygon', coordinates: [] },
};
const base = fingerprintOf([west]);
const facts: BoundaryFacts = {
  ...{ cityId: 'city', releaseId: 'release', districts: [west], version: 4, base },
  ...{ savedBy: 'a', savedAt: new Date(0), draft: [west] },
};
const idOf = (index: number) => `object-${index}`;
const item = (index: number): ChangedObject => ({
  ...{ objectId: idOf(index), type: 'BUILDING', title: { uk: 'Б', en: 'B' }, detail: null },
  ...{ fromDistrictId: 'east', toDistrictId: 'west', bbox: [30, 50, 31, 51] },
});
/** 101 moved objects, of which 100 are listed. */
const many: CountedChanges = {
  groups: [
    { fromDistrictId: 'east', toDistrictId: 'west', buildings: 101, streetSegments: 0, areas: 0 },
  ],
  items: Array.from({ length: 100 }, (_it, index) => item(index)),
  movedIds: Array.from({ length: 101 }, (_it, index) => idOf(index)),
  buildings: [{ districtId: 'east', now: 101, after: 0 }],
};
const none: CountedChanges = { groups: [], items: [], movedIds: [], buildings: [] };
const open: OpenComplaintCounts = {
  objects: new Map([
    [idOf(0), 2],
    [idOf(100), 5],
    ['elsewhere', 9],
  ]),
  districts: new Map(),
};

function setUp(changes = many, now = facts) {
  const store = {
    count: vi.fn<BoundaryChangesStore['count']>((cityId, check) => {
      if (cityId !== 'city') return Promise.resolve(null);
      try {
        check(now);
        return Promise.resolve({ facts: now, changes });
      } catch (error) {
        return Promise.reject(error as Error);
      }
    }),
  };
  const count = vi.fn(() => Promise.resolve(open));
  return { store, count, changes: new BoundaryChanges(store, { count }) };
}
const wanted = { version: 4, base };

test('stage3-boundary-preview AC-05 (counting only) ADM-04 ADM-11 G-6: complaints on all moved objects are counted, not only on the listed ones', async () => {
  const { changes, count } = setUp();
  const answer = await changes.read('city', wanted);
  expect(answer).toMatchObject({ ...wanted, releaseId: 'release', openComplaints: 7 });
  expect(answer.items.map((it) => it.openComplaints).slice(0, 2)).toEqual([2, 0]);
  expect(answer.emptiedDistrictIds).toEqual(['east']);
  expect(count).toHaveBeenCalledExactlyOnceWith('city');
});

test('stage3-boundary-preview AC-05 (unknown is not zero) ADM-04 D-06 G-3: without an answer the number is not known', async () => {
  const { changes, count } = setUp();
  count.mockRejectedValue(new Error('No clear answer'));
  const answer = await changes.read('city', wanted);
  expect(answer.openComplaints).toBeNull();
  expect(new Set(answer.items.map((it) => it.openComplaints))).toEqual(new Set([null]));
  expect(answer.groups).toEqual(many.groups);

  // Nothing moved, so there is nothing to ask about.
  const quiet = setUp(none);
  quiet.count.mockReturnValue(new Promise(() => undefined));
  expect((await quiet.changes.read('city', wanted)).openComplaints).toBe(0);
});

test('stage3-boundary-preview AC-NFR-02 (the order only) ADM-11 G-4 G-6: complaints are asked for while the changes are counted', async () => {
  const { changes, count, store } = setUp();
  let give: () => void = () => undefined;
  const counted = new Promise<void>((resolve) => (give = resolve));
  store.count.mockImplementation(async (_cityId, check) => {
    check(facts);
    await counted;
    return { facts, changes: many };
  });
  const answer = changes.read('city', wanted);
  await vi.waitFor(() => expect(store.count).toHaveBeenCalledOnce());
  expect(count).toHaveBeenCalledOnce();
  give();
  expect((await answer).openComplaints).toBe(7);
});

test('stage3-boundary-preview AC-07 AC-08 AC-NFR-02 (the cases only) ADM-11: why there are no numbers', async () => {
  const conflict = (field: string, reason: string) => ({
    ...{ status: 409, code: 'CONFLICT', errors: [{ field, reason }] },
  });
  const read = (over: Partial<BoundaryFacts>, asked = wanted) =>
    setUp(many, { ...facts, ...over }).changes.read('city', asked);
  await expect(setUp().changes.read('other', wanted)).rejects.toMatchObject({ status: 404 });
  await expect(read({ releaseId: null })).rejects.toMatchObject(conflict('map', 'REQUIRED'));
  await expect(read({ version: 5 })).rejects.toMatchObject({
    ...{ status: 409, code: 'VERSION_CONFLICT' },
  });
  await expect(read({ draft: [] })).rejects.toMatchObject(conflict('draft', 'REQUIRED'));
  await expect(read({ base: 'old' })).rejects.toMatchObject(conflict('draft', 'INVALID'));
  await expect(read({}, { version: 4, base: 'x' })).rejects.toMatchObject(
    conflict('base', 'INVALID'),
  );
  const slow = setUp();
  slow.store.count.mockRejectedValue(unavailable());
  await expect(slow.changes.read('city', wanted)).rejects.toMatchObject({ status: 503 });
});

test('stage3-boundary-publish (backlog 1 of stage3-boundary-preview) ADM-11: a refused question asks for no complaints', async () => {
  const { changes, count } = setUp();
  await expect(changes.read('city', { version: 3, base })).rejects.toMatchObject({ status: 409 });
  await expect(changes.read('other', wanted)).rejects.toMatchObject({ status: 404 });
  expect(count).not.toHaveBeenCalled();
  await changes.read('city', wanted);
  expect(count).toHaveBeenCalledOnce();
});
