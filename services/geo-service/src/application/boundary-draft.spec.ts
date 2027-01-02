import type { Outline } from '@msrp/contracts';
import { expect, test, vi } from 'vitest';
import type { BoundaryFacts, ExaminedOutline, FoundProblem } from '../domain/boundary-draft.ts';
import { fingerprintOf, type OutlinedDistrict } from '../domain/outline.ts';
import { BoundaryDrafts, type BoundaryStore, type EditedDistrict } from './boundary-draft.ts';
import { unavailable } from './problems.ts';

const WEST = 'aaaaaaaa-0000-4000-8000-000000000001';
const EAST = 'aaaaaaaa-0000-4000-8000-000000000002';
const shape = (size: number): Outline => ({
  type: 'MultiPolygon',
  coordinates: [
    [
      [
        [30, 50],
        [30 + size, 50],
        [30, 51],
        [30, 50],
      ],
    ],
  ],
});
const named = (districtId: string, size: number): OutlinedDistrict => ({
  ...{ districtId, name: { uk: 'Р', en: 'D' }, outline: shape(size) },
});
const districts = [named(WEST, 1), named(EAST, 1)];
const base = fingerprintOf(districts);
const NOW = new Date('2027-01-10T10:00:00Z');
const BEFORE = new Date('2027-01-09T10:00:00Z');
const edited: EditedDistrict = {
  ...{ districtId: EAST, version: 3, canFollow: true, neighbourIds: [WEST] },
  ...{ followRequestedAt: null, osmGone: null },
};
const problem: FoundProblem = {
  ...{ kind: 'GAP', districtIds: [WEST], area: 400, published: false, outline: shape(1) },
};

/** A city in memory. An outline of this size covers the same area as the published one. */
const SAME_AREA = 1.5;
function setUp(over: Partial<BoundaryFacts> = {}) {
  let facts: BoundaryFacts = {
    ...{ cityId: 'city', releaseId: 'r', districts, version: 0 },
    ...{ base: null, savedBy: null, savedAt: null, draft: [], ...over },
  };
  const control = { finds: true, isValid: true };
  const save = vi.fn((after: BoundaryFacts) => {
    facts = after;
    return Promise.resolve();
  });
  const problems = vi.fn((shown: readonly OutlinedDistrict[]) =>
    control.finds && shown.length > 0
      ? Promise.resolve({ total: 1, newTotal: 1, items: [problem] })
      : Promise.reject(unavailable()),
  );
  const store: BoundaryStore = {
    read: async (cityId, mapOf) => {
      if (cityId !== 'city') return null;
      const shown = mapOf(facts);
      const found = shown && (await problems(shown).catch(() => null));
      return { facts, problems: found, edited: [edited] };
    },
    saving: async (cityId, outlines, work) => {
      if (cityId !== 'city') return null;
      const before = facts;
      const examined = outlines.map(({ outline }): ExaminedOutline => ({
        ...{ isValid: control.isValid, reason: 'Self-intersection', place: null, outline },
      }));
      const sameAsPublished = (sent: typeof outlines) =>
        Promise.resolve(
          new Set(
            sent
              .filter(({ outline }) =>
                [1, SAME_AREA].some((it) => JSON.stringify(shape(it)) === JSON.stringify(outline)),
              )
              .map((it) => it.districtId),
          ),
        );
      try {
        const edits = () => Promise.resolve([edited]);
        return await work({ facts, examined, sameAsPublished, save, problems, edited: edits });
      } catch (error) {
        facts = before;
        throw error;
      }
    },
  };
  return {
    ...{ drafts: new BoundaryDrafts(store, { now: () => NOW }), save, problems, control },
    now: () => facts,
    publish: (changed: readonly OutlinedDistrict[]) => {
      facts = { ...facts, districts: changed };
    },
  };
}
const wanted = (version: number, sizes: Record<string, number>, seen = base) => ({
  ...{ version, base: seen },
  districts: Object.entries(sizes).map(([districtId, size]) => ({
    ...{ districtId, outline: shape(size) },
  })),
});

test('stage3-boundary-drafts AC-01 AC-02 (the cases only) ADM-11: a city is read with and without a map', async () => {
  const { drafts, save } = setUp();
  expect(await drafts.read('city')).toMatchObject({
    ...{ state: 'NONE', base, facts: { version: 0, draft: [] } },
    problems: { total: 1, newTotal: 1, items: [{ kind: 'GAP', areaM2: 400 }] },
  });
  expect(save).not.toHaveBeenCalled();
  await expect(drafts.read('other')).rejects.toMatchObject({ status: 404 });
  await expect(drafts.save('other', wanted(0, {}), 'a')).rejects.toMatchObject({ status: 404 });
  const empty = setUp({ releaseId: null });
  const noMap = { status: 409, code: 'CONFLICT', errors: [{ field: 'map', reason: 'REQUIRED' }] };
  await expect(empty.drafts.read('city')).rejects.toMatchObject(noMap);
  await expect(empty.drafts.save('city', wanted(7, {}), 'a')).rejects.toMatchObject(noMap);
});

test('stage3-boundary-drafts AC-08 AC-03 (the cases only) ADM-11 D-04 D-10: the version outlives a reset and a discard', async () => {
  const { drafts, save, problems } = setUp();
  const first = await drafts.save('city', wanted(0, { [WEST]: 2, [EAST]: 3 }), 'a');
  expect(first).toMatchObject({
    ...{ state: 'CURRENT', problems: { total: 1 } },
    facts: { version: 1, savedBy: 'a', savedAt: NOW, base },
  });
  // The problems are those of the map with the draft.
  expect(problems).toHaveBeenLastCalledWith([named(WEST, 2), named(EAST, 3)]);

  const stale = { status: 409, code: 'VERSION_CONFLICT' };
  for (const sizes of [{ [WEST]: 2, [EAST]: 3 }, {} as Record<string, number>]) {
    await expect(drafts.save('city', wanted(0, sizes), 'b')).rejects.toMatchObject(stale);
  }
  const again = await drafts.save('city', wanted(1, { [EAST]: 3, [WEST]: 2 }), 'b');
  expect(again.facts).toMatchObject({ version: 1, savedBy: 'a' });
  expect(save).toHaveBeenCalledTimes(1);

  // One goes back to the published outline, then the other.
  const one = await drafts.save('city', wanted(1, { [WEST]: SAME_AREA, [EAST]: 3 }), 'b');
  expect(one.facts).toMatchObject({ version: 2, draft: [named(EAST, 3)] });
  const none = await drafts.save('city', wanted(2, { [EAST]: 1 }), 'b');
  expect(none).toMatchObject({ state: 'NONE', facts: { version: 3, draft: [], base: null } });
  expect(none.problems).not.toBeNull();

  await drafts.save('city', wanted(3, { [WEST]: 2 }), 'a');
  await expect(drafts.save('city', wanted(1, { [WEST]: 4 }), 'b')).rejects.toMatchObject(stale);
  const discarded = await drafts.save('city', wanted(4, {}, 'f'.repeat(64)), 'b');
  expect(discarded).toMatchObject({ state: 'NONE', facts: { version: 5 }, problems: null });
  save.mockClear();
  expect((await drafts.save('city', wanted(5, {}), 'a')).facts.version).toBe(5);
  expect(save).not.toHaveBeenCalled();
});

test('stage3-boundary-drafts AC-08 (the time only) ADM-11: saving the same later keeps the time and the person', async () => {
  const draft = [named(WEST, 2)];
  const { drafts } = setUp({ version: 4, base, savedBy: 'a', savedAt: BEFORE, draft });
  const { facts } = await drafts.save('city', wanted(4, { [WEST]: 2 }), 'b');
  expect(facts).toMatchObject({ version: 4, savedAt: BEFORE, savedBy: 'a' });
  const changed = await drafts.save('city', wanted(4, { [WEST]: 3 }), 'b');
  expect(changed.facts).toMatchObject({ version: 5, savedAt: NOW, savedBy: 'b' });
});

test('stage3-boundary-drafts AC-09 (the cases only) ADM-11 D-06: a draft on other districts is only read or discarded', async () => {
  const { drafts, publish, save, problems, now } = setUp();
  const other = [named(WEST, 1), named(EAST, 9)];
  publish(other);
  const onBase = { status: 409, code: 'CONFLICT', errors: [{ field: 'base', reason: 'INVALID' }] };
  await expect(drafts.save('city', wanted(0, { [WEST]: 2 }), 'a')).rejects.toMatchObject(onBase);

  publish(districts);
  await drafts.save('city', wanted(0, { [WEST]: 2 }), 'a');
  publish(other);
  save.mockClear();
  problems.mockClear();
  const seen = fingerprintOf(other);
  expect(await drafts.read('city')).toMatchObject({
    ...{ state: 'OUT_OF_DATE', base: seen, problems: null },
    facts: { version: 1, draft: [named(WEST, 2)], districts: other },
  });
  await expect(drafts.save('city', wanted(1, { [WEST]: 2 }, seen), 'a')).rejects.toMatchObject({
    ...{ ...onBase, errors: [{ field: 'draft', reason: 'INVALID' }] },
  });
  expect(save).not.toHaveBeenCalled();
  expect(problems).not.toHaveBeenCalled();
  publish(districts);
  expect((await drafts.read('city')).state).toBe('CURRENT');
  publish(other);
  expect((await drafts.save('city', wanted(1, {}), 'a')).state).toBe('NONE');
  expect(now()).toMatchObject({ version: 2, draft: [] });
});

test('stage3-boundary-drafts AC-NFR-03 AC-04 (the cases only) ADM-03: what was not checked is never "no problems"', async () => {
  const { drafts, control, now } = setUp();
  control.isValid = false;
  await expect(drafts.save('city', wanted(0, { [WEST]: 2 }), 'a')).rejects.toMatchObject({
    ...{ status: 400, code: 'VALIDATION_FAILED' },
    errors: [{ field: 'districts.0.outline', reason: 'SELF_INTERSECTION', districtId: WEST }],
  });
  control.isValid = true;
  control.finds = false;
  await expect(drafts.save('city', wanted(0, { [WEST]: 2 }), 'a')).rejects.toMatchObject({
    ...{ status: 503, code: 'SERVICE_UNAVAILABLE' },
  });
  expect(now()).toMatchObject({ version: 0, draft: [] });
  expect(await drafts.read('city')).toMatchObject({ problems: null, facts: { version: 0 } });
});

test('stage3-district-follow AC-09 (the cases only) ADM-02 D-02: a reading, a save and a discard tell about edited districts', async () => {
  const { drafts, control } = setUp();
  expect((await drafts.read('city')).edited).toEqual([edited]);
  expect((await drafts.save('city', wanted(0, { [WEST]: 2 }), 'staff-1')).edited).toEqual([edited]);
  expect((await drafts.save('city', wanted(1, {}), 'staff-1')).edited).toEqual([edited]);
  // Also when nobody could look for problems.
  control.finds = false;
  expect(await drafts.read('city')).toMatchObject({ problems: null, edited: [edited] });
});
