import type { Outline, Position } from '@msrp/contracts';
import { expect, test } from 'vitest';
import {
  changedDraft,
  isSameDraft,
  problemsOf,
  refusalOf,
  stateOf,
  withDraft,
  type BoundaryFacts,
  type ExaminedOutline,
  type FoundProblem,
} from './boundary-draft.ts';
import { fingerprintOf } from './outline.ts';

const WEST = 'aaaaaaaa-0000-4000-8000-000000000001';
const EAST = 'aaaaaaaa-0000-4000-8000-000000000002';
const square = (west: number, size = 1): Outline => ({
  type: 'MultiPolygon',
  coordinates: [
    [
      [
        [west, 50],
        [west + size, 50],
        [west + size, 51],
        [west, 51],
        [west, 50],
      ],
    ],
  ],
});
const west = { districtId: WEST, name: { uk: 'Захід', en: 'West' }, outline: square(30) };
const east = { districtId: EAST, name: { uk: 'Схід', en: 'East' }, outline: square(31) };
const at = new Date('2027-01-10T10:00:00Z');
const districts = [west, east];
const base = fingerprintOf(districts);
const facts = (over: Partial<BoundaryFacts> = {}): BoundaryFacts => ({
  ...{ cityId: 'city', releaseId: 'r', districts, version: 3, base, savedBy: 'a', savedAt: at },
  ...{ draft: [{ ...west, outline: square(30, 2) }], ...over },
});
const good = (outline = square(30, 3)): ExaminedOutline => ({
  ...{ isValid: true, reason: null, place: null, outline },
});
const bad = (reason: string, place: Position | null = [30.123456789, 50]): ExaminedOutline => ({
  ...{ ...good(), isValid: false, reason, place },
});
const wanted = (...ids: string[]) => ({
  ...{ version: 3, base, districts: ids.map((id) => ({ districtId: id, outline: square(30, 3) })) },
});

test('stage3-boundary-drafts AC-09 (the rule only) ADM-11 D-06: what counts as another map', () => {
  expect(base).toMatch(/^[0-9a-f]{64}$/);
  // The same squares from another position, and in another order.
  const turned = square(30);
  const ring = turned.coordinates[0]![0]!;
  turned.coordinates[0]![0] = [...ring.slice(2), ring[1]!, ring[2]!];
  expect(fingerprintOf([east, { ...west, outline: turned }])).toBe(base);

  const changes = {
    added: [...districts, { ...east, districtId: 'aaaaaaaa-0000-4000-8000-000000000003' }],
    hidden: [west],
    renamed: [west, { ...east, name: { uk: 'Схід', en: 'Eastern' } }],
    'renamed in Ukrainian': [west, { ...east, name: { uk: 'Східний', en: 'East' } }],
    moved: [west, { ...east, outline: square(31, 1.0000001) }],
  };
  for (const [what, changed] of Object.entries(changes)) {
    expect(fingerprintOf(changed), what).not.toBe(base);
    expect(stateOf(facts({ districts: changed })), what).toBe('OUT_OF_DATE');
  }
  expect(stateOf(facts())).toBe('CURRENT');
  expect(stateOf(facts({ draft: [], base: null }))).toBe('NONE');
});

test('stage3-boundary-drafts AC-01 AC-04 AC-08 AC-09 (the rule only) ADM-11: the first reason to refuse is told', () => {
  const other = { base: 'f'.repeat(64) };
  // Each of them also has the faults of all that follow.
  const broken = facts({ ...other, releaseId: null, version: 9 });
  const wrong = { ...wanted(WEST, 'unknown'), ...other };
  const shapes = [bad('Self-intersection'), good()];
  expect(refusalOf(broken, wrong, shapes)).toEqual({ kind: 'no-map' });
  expect(refusalOf({ ...broken, releaseId: 'r' }, wrong, shapes)).toEqual({ kind: 'stale' });
  expect(refusalOf(facts(other), wrong, shapes)).toEqual({ kind: 'out-of-date' });
  expect(refusalOf(facts(), wrong, shapes)).toEqual({ kind: 'other-base' });
  // A first save is held to what was seen too.
  expect(refusalOf(facts({ draft: [] }), wrong, shapes)).toEqual({ kind: 'other-base' });
  expect(refusalOf(facts(), wanted(WEST, 'unknown'), shapes)).toMatchObject({
    kind: 'wrong-districts',
    errors: [{ field: 'districts.0.outline' }, { field: 'districts.1.districtId' }],
  });
  expect(refusalOf(facts(), wanted(WEST), [good()])).toBeNull();

  // Discarding needs the version and nothing else.
  const discard = { ...wanted(), ...other };
  expect(refusalOf(facts(other), discard, [])).toBeNull();
  expect(refusalOf(facts(other), { ...discard, version: 2 }, [])).toEqual({ kind: 'stale' });
});

test('stage3-boundary-drafts AC-04 AC-05 (the reasons only) ADM-03 D-09: a wrong shape is named with its place', () => {
  const errorsFor = (shape: ExaminedOutline, id = EAST) => {
    const found = refusalOf(facts(), wanted(id), [shape]);
    return found?.kind === 'wrong-districts' ? found.errors : found;
  };
  const field = 'districts.0.outline';
  const place = [30.1234568, 50];
  for (const reason of ['Self-intersection', 'Ring Self-intersection']) {
    expect(errorsFor(bad(reason)), reason).toEqual([
      { field, reason: 'SELF_INTERSECTION', districtId: EAST, place },
    ]);
  }
  for (const reason of ['Hole lies outside shell', 'Nested shells', 'Duplicate Rings', 'New']) {
    expect(errorsFor(bad(reason)), reason).toEqual([
      { field, reason: 'INVALID', districtId: EAST, place },
    ]);
  }
  expect(errorsFor(bad('New', null))).toEqual([{ field, reason: 'INVALID', districtId: EAST }]);
  expect(errorsFor(good(), 'unknown')).toEqual([
    { field: 'districts.0.districtId', reason: 'INVALID', districtId: 'unknown' },
  ]);
});

test('stage3-boundary-drafts AC-03 AC-08 (the rule only) ADM-11 D-04: a change takes the place of the whole draft', () => {
  const sent = [{ districtId: EAST, outline: square(31, 2) }];
  const by = { actorId: 'b', at };
  const after = changedDraft(facts(), sent, by);
  expect(after).toEqual({
    ...facts({ version: 4, savedBy: 'b', draft: [{ ...east, outline: square(31, 2) }] }),
  });
  expect(withDraft(after)).toEqual([west, { ...east, outline: square(31, 2) }]);
  expect(changedDraft(after, [], by)).toMatchObject({ version: 5, base: null, draft: [] });

  expect(isSameDraft(sent, after.draft)).toBe(true);
  expect(isSameDraft([...sent, { districtId: WEST, outline: square(30) }], after.draft)).toBe(
    false,
  );
  expect(isSameDraft([{ ...sent[0]!, outline: square(31, 3) }], after.draft)).toBe(false);
  expect(isSameDraft([], after.draft)).toBe(false);
  expect(isSameDraft([], [])).toBe(true);
});

test('stage3-boundary-drafts AC-06 (order and limit only) ADM-03 D-05: the 100 largest are listed and all are counted', () => {
  const problem = (area: number, kind: FoundProblem['kind'] = 'GAP', ids = [WEST]) => ({
    ...{ area, kind, districtIds: ids, published: false, outline: square(30) },
  });
  // The store gives the largest 100, and how many there are in all.
  const found = Array.from({ length: 100 }, (_it, index) => problem(1_001.4 + index));
  const { total, newTotal, items } = problemsOf({ total: 101, newTotal: 7, items: found });
  expect([total, newTotal, items.length, items[0]?.areaM2, items.at(-1)?.areaM2]).toEqual([
    ...[101, 7, 100, 1_100, 1_001],
  ]);
  expect(items[0]).not.toHaveProperty('area');
  const even = [
    problem(5, 'OVERLAP'),
    problem(5, 'GAP', [EAST]),
    problem(5),
    problem(6, 'OVERLAP'),
  ];
  expect(
    problemsOf({ total: 4, newTotal: 4, items: even }).items.map((it) => [
      it.areaM2,
      it.kind,
      ...it.districtIds,
    ]),
  ).toEqual([
    ...[
      [6, 'OVERLAP', WEST],
      [5, 'GAP', WEST],
      [5, 'GAP', EAST],
      [5, 'OVERLAP', WEST],
    ],
  ]);
  expect(problemsOf({ total: 0, newTotal: 0, items: [] })).toEqual({
    total: 0,
    newTotal: 0,
    items: [],
  });
});
