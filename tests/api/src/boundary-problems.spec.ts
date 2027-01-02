import type { BoundaryDraft, Outline, Position } from '@msrp/contracts';
import {
  block,
  boundaryCity,
  closeBoundaryCities,
  EAST,
  listed,
  readDraft,
  ring,
  saveDraft,
  shape,
  WEST,
  type BoundaryCity,
} from './fixtures/boundary-city.ts';
import { readChanges } from './fixtures/boundary-changes.ts';
import { rootVisitor } from './fixtures/people.ts';
import { expect, test } from './fixtures/test.ts';
import type { Visitor } from './fixtures/visitor.ts';

/** stage3-boundary-drafts: what is found in a map and in its draft. Every test has its own city. */
let admin: Visitor;
test.beforeAll(async () => {
  admin = await rootVisitor('adminPanel');
});
test.afterAll(closeBoundaryCities);

const expectArea = (found: number | undefined, wanted: number) => {
  expect(found).toBeGreaterThan(wanted * 0.99);
  expect(found).toBeLessThan(wanted * 1.01);
};
const itemsOf = ({ problems }: BoundaryDraft) => {
  expect(problems).toBeDefined();
  expect(problems?.total).toBe(problems?.items.length);
  return problems!.items;
};
const sorted = (...ids: (string | undefined)[]) => ids.toSorted();
/** Above zero when the ring is counter-clockwise. */
const turn = (positions: readonly Position[]) =>
  positions
    .slice(1)
    .reduce((sum, [x, y], index) => sum + positions[index]![0] * y - x * positions[index]![1], 0);
const idsOf = ({ districts: [west, east, north] }: BoundaryCity) => ({
  ...{ west: west!, east: east!, north: north! },
});
const withHole = (size: number): Outline =>
  shape([block(0, 0, 400, 400), block(100, 100, size, size)]);

test('stage3-boundary-drafts AC-02 ADM-03 ADM-11 D-02 G-3: a city without a draft shows its outlines and its own gap', async () => {
  const city = await boundaryCity(withHole(50), EAST);
  const { west, east } = idsOf(city);
  const found = await readDraft(admin, city);
  expect(found).toMatchObject({ cityId: city.id, state: 'NONE', version: 0 });
  expect(found.base).toMatch(/^[0-9a-f]{64}$/);
  expect(found).not.toHaveProperty('draft');
  expect(found.districts.map((it) => it.districtId)).toEqual(sorted(west, east));
  expect(new Set(found.districts.flatMap(({ name }) => [name.uk, name.en])).size).toBe(4);

  const outlineOf = (id: string) => found.districts.find((it) => it.districtId === id)!.outline;
  const [area, ...more] = outlineOf(west).coordinates;
  expect([area?.length, more.length]).toEqual([2, 0]);
  const [exterior, hole] = area!;
  expect(turn(exterior!)).toBeGreaterThan(0);
  expect(turn(hole!)).toBeLessThan(0);
  const points = (positions: readonly Position[]) => new Set(positions.map(String));
  expect(points(exterior!)).toEqual(points(block(0, 0, 400, 400)));
  expect(points(hole!)).toEqual(points(block(100, 100, 50, 50)));
  expect(points(outlineOf(east).coordinates[0]![0]!)).toEqual(points(block(400, 0, 400, 400)));

  const [gap, ...others] = itemsOf(found);
  expect(others).toEqual([]);
  expect(gap).toMatchObject({ kind: 'GAP', districtIds: [west], published: true });
  expectArea(gap?.areaM2, 2_500);
  expect(points(gap!.outline.coordinates[0]![0]!)).toEqual(points(block(100, 100, 50, 50)));
});

test('stage3-boundary-drafts AC-07 ADM-03 D-05: a place between districts that only touch is enclosed too', async () => {
  const city = await boundaryCity(
    ...[[100, 0] as const, [0, 100] as const, [200, 100] as const, [100, 200] as const].map(
      ([x, y]) => shape([block(x, y, 100, 100)]),
    ),
  );
  const [gap, ...others] = itemsOf(await readDraft(admin, city));
  expect(others).toEqual([]);
  expect(gap).toMatchObject({ kind: 'GAP', published: true });
  expect(gap?.districtIds).toEqual(sorted(...city.districts));
  expectArea(gap?.areaM2, 10_000);
});

/** West with parts of this size in metres that reach into East. */
const westInto = (...parts: readonly (readonly [y: number, width: number, height: number])[]) =>
  shape([
    ring(
      ...[[0, 0] as const, [400, 0] as const],
      ...parts.flatMap(([y, width, height]) => [
        ...[[400, y] as const, [400 + width, y] as const],
        ...[[400 + width, y + height] as const, [400, y + height] as const],
      ]),
      ...[[400, 400] as const, [0, 400] as const],
    ),
  ]);

test('stage3-boundary-drafts AC-06 ADM-03 D-05 G-3: overlaps are listed for each pair and each place', async () => {
  const north = shape([block(0, 400, 800, 400)]);
  const city = await boundaryCity(WEST, EAST, north);
  const ids = idsOf(city);
  const pair = {
    ...{ kind: 'OVERLAP', published: false, districtIds: sorted(ids.west, ids.east) },
  };
  // The sides that they share are nothing.
  expect(itemsOf(await readDraft(admin, city))).toEqual([]);

  const wide = itemsOf(
    await saveDraft(admin, city, { [ids.west]: shape([block(0, 0, 410, 400)]) }),
  );
  expect(listed(wide)).toEqual([pair]);
  expectArea(wide[0]?.areaM2, 4_000);
  const corners = new Set(wide[0]!.outline.coordinates[0]![0]!.map(String));
  expect(corners).toEqual(new Set(block(400, 0, 10, 400).map(String)));

  const larger = itemsOf(await saveDraft(admin, city, { [ids.west]: westInto([100, 11, 10]) }));
  expect(listed(larger)).toEqual([pair]);
  expectArea(larger[0]?.areaM2, 110);
  const small = await saveDraft(admin, city, { [ids.west]: westInto([100, 9, 10]) });
  expect([small.state, itemsOf(small)]).toEqual(['CURRENT', []]);

  const two = itemsOf(
    await saveDraft(admin, city, { [ids.west]: westInto([100, 20, 20], [200, 30, 20]) }),
  );
  expect(listed(two)).toEqual([pair, pair]);
  expectArea(two[0]?.areaM2, 600);
  expectArea(two[1]?.areaM2, 400);

  // All three cover the square of 20 m around the corner in which they meet.
  const three = itemsOf(
    await saveDraft(admin, city, {
      [ids.west]: shape([
        ring(
          ...([
            [0, 0],
            [400, 0],
            [400, 390],
            [410, 390],
          ] as const),
          ...([
            [410, 410],
            [390, 410],
            [390, 400],
            [0, 400],
          ] as const),
        ),
      ]),
      [ids.east]: shape([
        ring(
          ...([
            [400, 0],
            [800, 0],
            [800, 400],
            [410, 400],
          ] as const),
          ...([
            [410, 410],
            [390, 410],
            [390, 390],
            [400, 390],
          ] as const),
        ),
      ]),
      [ids.north]: shape([
        ring(
          ...([
            [0, 400],
            [390, 400],
            [390, 390],
            [410, 390],
          ] as const),
          ...([
            [410, 400],
            [800, 400],
            [800, 800],
            [0, 800],
          ] as const),
        ),
      ]),
    }),
  );
  const pairs = [
    ...[sorted(ids.west, ids.east), sorted(ids.west, ids.north), sorted(ids.east, ids.north)],
  ];
  expect(three).toHaveLength(3);
  expect(new Set(three.map((it) => it.districtIds.join()))).toEqual(
    new Set(pairs.map((it) => it.join())),
  );
  for (const { areaM2, kind } of three) {
    expect(kind).toBe('OVERLAP');
    expectArea(areaM2, 400);
  }

  const inside = itemsOf(
    await saveDraft(admin, city, { [ids.west]: shape([block(500, 100, 100, 100)]) }),
  ).filter(({ kind }) => kind === 'OVERLAP');
  expect(listed(inside)).toEqual([pair]);
  expectArea(inside[0]?.areaM2, 10_000);
});

test('stage3-boundary-drafts AC-06 (many places) ADM-03 D-05: the 100 largest of 101 overlaps are listed', async () => {
  const city = await boundaryCity(WEST, EAST);
  const { west } = idsOf(city);
  const teeth = Array.from({ length: 101 }, (_it, index) => [
    ...([index * 3.9 + 1, index === 50 ? 60 : 70 + index / 10, 2] as const),
  ]) as [number, number, number][];
  const { problems } = await saveDraft(admin, city, { [west]: westInto(...teeth) });
  expect([problems?.total, problems?.items.length]).toEqual([101, 100]);
  const areas = problems!.items.map(({ areaM2 }) => areaM2);
  expect(areas).toEqual(areas.toSorted((a, b) => b - a));
  expectArea(areas[0], 160);
  expect(areas.at(-1)).toBeGreaterThan(130);
});

test('stage3-boundary-drafts AC-07 ADM-03 D-02 D-05 G-3: gaps are listed at the edge and inside, and those of the published map are marked', async () => {
  const city = await boundaryCity(WEST, EAST);
  const { west, east } = idsOf(city);
  const gap = { kind: 'GAP', published: false, districtIds: [west] };
  const edge = itemsOf(await saveDraft(admin, city, { [west]: shape([block(10, 0, 390, 400)]) }));
  expect(listed(edge)).toEqual([gap]);
  expectArea(edge[0]?.areaM2, 4_000);

  const between = itemsOf(
    await saveDraft(admin, city, {
      [west]: shape([
        ring(
          ...([
            [0, 0],
            [400, 0],
            [400, 100],
            [385, 100],
          ] as const),
          ...([
            [385, 130],
            [400, 130],
            [400, 400],
            [0, 400],
          ] as const),
        ),
      ]),
      [east]: shape([
        ring(
          ...([
            [400, 0],
            [800, 0],
            [800, 400],
            [400, 400],
          ] as const),
          ...([
            [400, 130],
            [415, 130],
            [415, 100],
            [400, 100],
          ] as const),
        ),
      ]),
    }),
  );
  expect(listed(between)).toEqual([{ ...gap, districtIds: sorted(west, east) }]);
  expectArea(between[0]?.areaM2, 900);

  // Outwards, which is where nobody was before.
  const outwards = { [west]: shape([block(-10, 0, 410, 400)]) };
  expect(itemsOf(await saveDraft(admin, city, outwards))).toEqual([]);

  const notched = (width: number) =>
    shape([
      ring(
        ...([
          [0, 0],
          [400, 0],
          [400, 400],
          [0, 400],
        ] as const),
        ...([
          [0, 110],
          [width, 110],
          [width, 100],
          [0, 100],
        ] as const),
      ),
    ]);
  const larger = itemsOf(await saveDraft(admin, city, { [west]: notched(11) }));
  expect(listed(larger)).toEqual([gap]);
  expectArea(larger[0]?.areaM2, 110);
  const small = await saveDraft(admin, city, { [west]: notched(9) });
  expect([small.state, itemsOf(small)]).toEqual(['CURRENT', []]);

  const old = await boundaryCity(withHole(50), EAST);
  const holed = idsOf(old).west;
  const grown = itemsOf(await saveDraft(admin, old, { [holed]: withHole(60) }));
  expect(listed(grown)).toEqual([{ ...gap, districtIds: [holed] }]);
  expectArea(grown[0]?.areaM2, 3_600);
  const shrunk = itemsOf(await saveDraft(admin, old, { [holed]: withHole(40) }));
  expect(listed(shrunk)).toEqual([{ ...gap, districtIds: [holed], published: true }]);
  expectArea(shrunk[0]?.areaM2, 1_600);
});

test('stage3-boundary-page AC-04 (the mark of an overlap) ADM-03 D-12: an overlap of the published map is marked, and not when a draft enlarges it', async () => {
  const city = await boundaryCity(shape([block(0, 0, 410, 400)]), EAST);
  const { west, east } = idsOf(city);
  const pair = { kind: 'OVERLAP', districtIds: sorted(west, east) };
  const own = itemsOf(await readDraft(admin, city));
  expect(listed(own)).toEqual([{ ...pair, published: true }]);
  expectArea(own[0]?.areaM2, 4_000);

  // A change elsewhere leaves the mark.
  const elsewhere = { [east]: shape([block(400, 0, 420, 400)]) };
  const same = itemsOf(await saveDraft(admin, city, elsewhere));
  expect(listed(same)).toEqual([{ ...pair, published: true }]);

  const larger = { [west]: shape([block(0, 0, 420, 400)]) };
  const grown = itemsOf(await saveDraft(admin, city, larger));
  expect(listed(grown)).toEqual([{ ...pair, published: false }]);
  expectArea(grown[0]?.areaM2, 8_000);
});

test('stage3-boundary-move AC-02 AC-06 (what the server finds) ADM-02 ADM-03 G-1: a shared point that moves in both districts leaves no gap', async () => {
  const corners = [[0, 0] as const, [400, 0] as const];
  const far = [[800, 0] as const, [800, 400] as const];
  const city = await boundaryCity(WEST, EAST);
  const { west, east } = idsOf(city);
  const westMoved = shape([ring(...corners, [390, 400], [0, 400])]);
  const eastMoved = shape([ring([400, 0], ...far, [390, 400])]);
  // The control: one of them alone leaves what the other one does not have.
  const alone = itemsOf(await saveDraft(admin, city, { [west]: westMoved }));
  expect(listed(alone)).toEqual([
    { kind: 'GAP', published: false, districtIds: sorted(west, east) },
  ]);
  expectArea(alone[0]?.areaM2, 2_000);
  const both = await saveDraft(admin, city, { [west]: westMoved, [east]: eastMoved });
  expect(itemsOf(both)).toEqual([]);
  expect(both.draft?.districts.map((it) => it.districtId)).toEqual(sorted(west, east));

  // West has a point on the side of East, which has none there.
  const withPoint = shape([ring(...corners, [400, 200], [400, 400], [0, 400])]);
  const side = await boundaryCity(withPoint, EAST);
  const ids = idsOf(side);
  const read = await readDraft(admin, side);
  const pointsOf = (id: string) =>
    read.districts.find((it) => it.districtId === id)!.outline.coordinates[0]![0]!.length;
  expect([pointsOf(ids.west), pointsOf(ids.east)]).toEqual([6, 5]);
  const inwards = shape([ring(...corners, [390, 200], [400, 400], [0, 400])]);
  const follows = shape([ring([400, 0], ...far, [400, 400], [390, 200])]);
  const gap = itemsOf(await saveDraft(admin, side, { [ids.west]: inwards }));
  expect(listed(gap)).toEqual([
    { kind: 'GAP', published: false, districtIds: sorted(ids.west, ids.east) },
  ]);
  expectArea(gap[0]?.areaM2, 2_000);
  const drafted = { [ids.west]: inwards, [ids.east]: follows };
  expect(itemsOf(await saveDraft(admin, side, drafted))).toEqual([]);

  // A later save of both, where only West is different, keeps East.
  const later = {
    ...drafted,
    [ids.west]: shape([ring([0, 0], [400, 0], [390, 200], [400, 400], [0, 410])]),
  };
  const last = await saveDraft(admin, side, later);
  expect(itemsOf(last)).toEqual([]);
  expect(last.draft?.districts.map((it) => it.districtId)).toEqual(sorted(ids.west, ids.east));
});

test('stage3-boundary-points AC-02 (the server only) ADM-02 ADM-03 G-3: a point added on a shared side and moved is stored for both, and one that changes nothing for one of them is not', async () => {
  const city = await boundaryCity(WEST, EAST);
  const { west, east } = idsOf(city);
  const westWith = (x: number, south = 0) =>
    shape([ring([0, south], [400, 0], [x, 200], [400, 400], [0, 400])]);
  const eastWith = (x: number) =>
    shape([ring([400, 0], [800, 0], [800, 400], [400, 400], [x, 200])]);
  // The control: West alone reaches into East.
  const alone = itemsOf(await saveDraft(admin, city, { [west]: westWith(420) }));
  expect(listed(alone)).toEqual([
    { kind: 'OVERLAP', published: false, districtIds: sorted(west, east) },
  ]);
  expectArea(alone[0]?.areaM2, 4_000);
  const both = await saveDraft(admin, city, { [west]: westWith(420), [east]: eastWith(420) });
  expect(itemsOf(both)).toEqual([]);
  expect(both.draft?.districts.map((it) => it.districtId)).toEqual(sorted(west, east));

  // On the straight side: West has another change too, and East is as it was published.
  const one = await saveDraft(admin, city, { [west]: westWith(400, -10), [east]: eastWith(400) });
  expect(one.draft?.districts.map((it) => it.districtId)).toEqual([west]);
  expect(one.draft?.districts[0]?.outline.coordinates[0]![0]).toHaveLength(6);
  const read = await readDraft(admin, city);
  const stillEast = read.districts.find((it) => it.districtId === east);
  expect(stillEast?.outline.coordinates[0]![0]).toHaveLength(5);
  expect(itemsOf(read)).toEqual([]);
});

test('stage3-boundary-points AC-04 (the server only) ADM-02 ADM-03 G-2: a shared point that is removed from both districts leaves no gap and no overlap', async () => {
  const bentWest = shape([ring([0, 0], [400, 0], [390, 200], [400, 400], [0, 400])]);
  const bentEast = shape([ring([400, 0], [800, 0], [800, 400], [400, 400], [390, 200])]);
  const city = await boundaryCity(bentWest, bentEast);
  const { west, east } = idsOf(city);
  expect(itemsOf(await readDraft(admin, city))).toEqual([]);
  const alone = itemsOf(await saveDraft(admin, city, { [west]: WEST }));
  expect(listed(alone)).toEqual([
    { kind: 'OVERLAP', published: false, districtIds: sorted(west, east) },
  ]);
  expectArea(alone[0]?.areaM2, 2_000);
  const both = await saveDraft(admin, city, { [west]: WEST, [east]: EAST });
  expect(itemsOf(both)).toEqual([]);
  expect(both.draft?.districts.map((it) => it.districtId)).toEqual(sorted(west, east));
});

test('stage3-boundary-points AC-06 (the server only) ADM-02 ADM-03 D-14: a gap between two borders is listed no more after their points are joined', async () => {
  // East has a point on the side that West gets.
  const eastSide = shape([ring([400, 0], [800, 0], [800, 400], [400, 400], [400, 200])]);
  const city = await boundaryCity(WEST, eastSide);
  const { west, east } = idsOf(city);
  const other = shape([ring([400, 0], [810, 0], [800, 400], [400, 400], [400, 200])]);
  const apart = shape([ring([0, 0], [400, 0], [370, 400], [0, 400])]);
  const open = itemsOf(await saveDraft(admin, city, { [west]: apart, [east]: other }));
  expect(listed(open)).toEqual([
    { kind: 'GAP', published: false, districtIds: sorted(west, east) },
  ]);
  expectArea(open[0]?.areaM2, 6_000);
  const joined = shape([ring([0, -10], [400, 0], [400, 200], [400, 400], [0, 400])]);
  const closed = await saveDraft(admin, city, { [west]: joined, [east]: other });
  expect(itemsOf(closed)).toEqual([]);
  expect(closed.draft?.districts.map((it) => it.districtId)).toEqual(sorted(west, east));
});

test('stage3-boundary-preview AC-04 (the server only) ADM-03 D-03 O-2 G-3: a place that the draft adds is counted and listed first', async () => {
  const city = await boundaryCity(WEST, EAST);
  const { east } = idsOf(city);
  expect((await readDraft(admin, city)).problems).toEqual({ total: 0, newTotal: 0, items: [] });
  const moved = { [east]: shape([block(410, 0, 390, 400)]) };
  const draft = await saveDraft(admin, city, moved);
  expect(draft.problems).toMatchObject({ total: 1, newTotal: 1, items: [{ published: false }] });
  expect(await readChanges(admin, city, draft)).toMatchObject({
    ...{ moved: { total: 0 }, outside: { total: 0 }, emptiedDistrictIds: [], openComplaints: 0 },
  });

  // 101 published places of 900 m², and a new one of 200 m².
  const holes = Array.from({ length: 101 }, (_it, index) =>
    block(3 + (index % 11) * 36, 3 + Math.floor(index / 11) * 36, 30, 30).toReversed(),
  );
  const worn = await boundaryCity(shape([block(0, 0, 400, 400), ...holes]), EAST);
  const before = (await readDraft(admin, worn)).problems;
  expect([before?.total, before?.newTotal, before?.items.length]).toEqual([101, 0, 100]);
  const { problems } = await saveDraft(admin, worn, {
    [idsOf(worn).east]: shape([block(400.5, 0, 399.5, 400)]),
  });
  expect([problems?.total, problems?.newTotal, problems?.items.length]).toEqual([102, 1, 100]);
  const areas = problems!.items.map(({ areaM2 }) => areaM2);
  expect(areas).toEqual(areas.toSorted((a, b) => b - a));
  const fresh = problems!.items.filter(({ published }) => !published);
  expect(fresh).toHaveLength(1);
  expectArea(fresh[0]?.areaM2, 200);
  expect(problems!.items.at(-1)).toEqual(fresh[0]);
});
