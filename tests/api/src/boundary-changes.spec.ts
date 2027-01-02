import type { BoundaryDraft } from '@msrp/contracts';
import { photo } from 'media-service/test-files';
import {
  addObject,
  area,
  changesPath,
  destinations,
  readChanges,
  reshape,
  type Box,
  type Given,
  type Placed,
} from './fixtures/boundary-changes.ts';
import {
  at,
  block,
  boundaryCity,
  changeOf,
  closeBoundaryCities,
  EAST,
  newestRelease,
  pathOf,
  readDraft,
  release,
  saveDraft,
  sendDraft,
  shape,
  WEST,
  type BoundaryCity,
  type Outlines,
} from './fixtures/boundary-city.ts';
import {
  asStaff,
  categoryIn,
  closeAs,
  MARKER,
  photoInCity,
  submitted,
} from './fixtures/complaints.ts';
import { inGeo, liveRows } from './fixtures/map-update.ts';
import { unitCount, withoutMap } from './fixtures/own-city.ts';
import { rootVisitor, signedInResident, unitsOf } from './fixtures/people.ts';
import { authors, member, UNKNOWN } from './fixtures/staff-work.ts';
import { expect, test } from './fixtures/test.ts';
import { Visitor } from './fixtures/visitor.ts';

/** stage3-boundary-preview: what a saved draft would change. Every test has cities of its own. */
test.describe.configure({ mode: 'serial', timeout: 120_000 });

let admin: Visitor;
let root: Visitor;
test.beforeAll(async () => {
  [admin, root] = await Promise.all([rootVisitor('adminPanel'), rootVisitor()]);
});
test.afterAll(closeBoundaryCities);

const idsOf = ({ districts: [west, east, third] }: BoundaryCity) => ({
  ...{ west: west!, east: east!, third: third! },
});
/** The shared border at `x`, in both districts. */
const border = (city: BoundaryCity, x: number): Outlines => ({
  [idsOf(city).west]: area(0, 0, x, 400),
  [idsOf(city).east]: area(x, 0, 800 - x, 400),
});
const storedDraft = async ({ id }: BoundaryCity) => [
  await inGeo('SELECT b::text AS row FROM boundary_draft b WHERE city_id = $1', [id]),
  await inGeo(
    `SELECT b::text AS row FROM boundary_draft_district b WHERE city_id = $1 ORDER BY district_id`,
    [id],
  ),
];
const changesOf = async (city: BoundaryCity, outlines: Outlines) =>
  readChanges(admin, city, await saveDraft(admin, city, outlines));

/** What a later test asks about again: the city of AC-01 with its draft. */
let first: { city: BoundaryCity; draft: BoundaryDraft; h1: Placed; h2: Placed };
test('stage3-boundary-preview AC-01 ADM-11 ADM-04 D-05 G-10: the objects that change district, each with its rectangle, and nothing else changes', async () => {
  const city = await boundaryCity(WEST, EAST);
  const { west, east } = idsOf(city);
  const add = (box: Box, more: Partial<Given> = {}) =>
    addObject(city.id, east, { box, title: `об’єкт ${box[0]}`, ...more });
  const h1 = await add([420, 100, 20, 20]);
  const h3 = await add([470, 100, 40, 20]);
  const h2 = await add([590, 100, 20, 20]);
  const street = await add([410, 200, 80, 2], { type: 'STREET_SEGMENT' });
  const park = await add([430, 250, 50, 50], { type: 'AREA' });
  await add([440, 150, 20, 20], { status: 'HIDDEN' });
  await addObject(city.id, west, { box: [100, 100, 20, 20] });

  const draft = await saveDraft(admin, city, border(city, 500));
  const before = [await liveRows(city.id), await storedDraft(city)];
  const found = await readChanges(admin, city, draft);
  const fromTo = { fromDistrictId: east, toDistrictId: west };
  expect(found).toMatchObject({
    ...{ version: 1, base: draft.base, releaseId: await newestRelease(city.id) },
    moved: {
      total: 4,
      groups: [{ ...fromTo, buildings: 2, streetSegments: 1, areas: 1 }],
    },
    ...{ outside: { total: 0, groups: [], items: [] }, emptiedDistrictIds: [], openComplaints: 0 },
  });
  expect(found.moved.items).toEqual(
    [
      [street, 'STREET_SEGMENT'] as const,
      [h1, 'BUILDING'] as const,
      [park, 'AREA'] as const,
      [h3, 'BUILDING'] as const,
    ].map(([{ id, title, detail }, type]) => ({
      ...{ objectId: id, type, title, detail, ...fromTo, openComplaints: 0 },
      bbox: expect.any(Array) as number[],
    })),
  );
  for (const [index, { bbox }] of [street, h1, park, h3].entries()) {
    for (const [side, value] of found.moved.items[index]!.bbox.entries()) {
      expect(value).toBeCloseTo(bbox[side]!, 7);
    }
  }
  expect([await liveRows(city.id), await storedDraft(city)]).toEqual(before);
  first = { city, draft, h1, h2 };
});

/** The object is in `P`, which the draft moves away. By the ID alone `U` would get it, not `D`. */
async function threeDistricts(isMarked: boolean) {
  const city = await boundaryCity(WEST, EAST, area(0, 400, 800, 100));
  const [U, P, D] = city.districts.toSorted() as [string, string, string];
  await reshape(U, area(50, 50, 200, 200), isMarked);
  await reshape(P, WEST);
  await reshape(D, EAST);
  const object = await addObject(city.id, P, { box: [100, 100, 20, 20] });
  const found = await changesOf(city, {
    [P]: area(0, 300, 400, 100),
    [D]: shape([block(400, 0, 400, 400)], [block(60, 60, 100, 100)]),
  });
  return { U, D, to: destinations(found)[object.id] };
}
test('stage3-boundary-preview AC-02 ADM-02 D-13 G-1: of equal shares the present district comes first, then an edited one, then the smaller ID', async () => {
  const wide = await boundaryCity(WEST, EAST);
  const { west, east } = idsOf(wide);
  const h4 = await addObject(wide.id, east, { box: [450, 100, 20, 20] });
  const h5 = await addObject(wide.id, east, { box: [390, 100, 40, 20] });
  const marked = await addObject(wide.id, east, { box: [392, 200, 38, 20], edited: true });
  const found = destinations(await changesOf(wide, { [west]: area(0, 0, 500, 400) }));
  expect(found).toEqual({ [h5.id]: west });
  expect(Object.keys(found)).not.toContain(h4.id);
  expect(Object.keys(found)).not.toContain(marked.id);

  const unmarked = await threeDistricts(false);
  expect(unmarked.to).toBe(unmarked.D);
  const bothEdited = await threeDistricts(true);
  expect(bothEdited.to).toBe(bothEdited.U);
});

test('stage3-boundary-preview AC-02 ADM-02 D-04 D-13 G-1: a district that only touches an object takes it', async () => {
  for (const isTouching of [true, false]) {
    const city = await boundaryCity(WEST, EAST);
    const { west, east } = idsOf(city);
    const object = await addObject(city.id, west, { box: [100, 100, 20, 20] });
    const found = await changesOf(city, {
      [west]: area(0, 0, 50, 400),
      [east]: area(isTouching ? 120 : 121, 0, 600, 400),
    });
    expect(destinations(found)).toEqual({ [object.id]: isTouching ? east : null });
  }
});

test('stage3-boundary-preview AC-02 ADM-02 D-13 G-1: every object is where a full assignment puts it', async () => {
  const city = await boundaryCity(WEST, EAST, area(0, 400, 800, 200));
  const { west, east, third: north } = idsOf(city);
  const add = (districtId: string, ...box: Parameters<typeof area>) =>
    addObject(city.id, districtId, { box }).then(({ id }) => id);
  // West and East exchange their places. East has a hole there, and North moves by a hair.
  const lifted = block(0, 400, 800, 200).map(
    ([x, y]) => [x, y === at(0, 400)[1] ? Number((y + 1e-7).toFixed(7)) : y] as [number, number],
  );
  const expected = {
    [await add(west, 50, 50, 20, 20)]: east,
    [await add(east, 700, 50, 20, 20)]: west,
    [await add(east, 390, 100, 30, 20)]: west,
    [await add(west, 380, 150, 30, 20)]: east,
    [await add(west, 210, 210, 20, 20)]: null,
    [await add(west, 190, 210, 30, 20)]: east,
  };
  const staying = [
    await add(north, 100, 396, 20, 14),
    await add(north, 300, 550, 20, 20),
    await add(north, 500, 400, 20, 20),
  ];
  const found = destinations(
    await changesOf(city, {
      [west]: EAST,
      [east]: shape([block(0, 0, 400, 400), block(200, 200, 50, 50).toReversed()]),
      [north]: shape([lifted]),
    }),
  );
  expect(found).toEqual(expected);
  for (const id of staying) expect(Object.keys(found)).not.toContain(id);
});

test('stage3-boundary-preview AC-03 ADM-02 D-02 D-04 G-1: objects in no district and a district without buildings are named', async () => {
  const city = await boundaryCity(WEST, EAST);
  const { east } = idsOf(city);
  const out = await Promise.all([
    addObject(city.id, east, { box: [720, 100, 20, 20] }),
    addObject(city.id, east, { box: [760, 100, 20, 20] }),
    addObject(city.id, east, { box: [710, 200, 50, 50], type: 'AREA' }),
  ]);
  await addObject(city.id, east, { box: [500, 100, 20, 20] });
  // Partly outside, so it is still in East.
  await addObject(city.id, east, { box: [690, 300, 20, 20] });
  const found = await changesOf(city, { [east]: area(400, 0, 300, 400) });
  expect(found.moved).toEqual({ total: 0, groups: [], items: [] });
  expect(found.outside).toMatchObject({
    total: 3,
    groups: [{ fromDistrictId: east, buildings: 2, streetSegments: 0, areas: 1 }],
  });
  expect(destinations(found)).toEqual(Object.fromEntries(out.map(({ id }) => [id, null])));
  expect([found.emptiedDistrictIds, found.openComplaints]).toEqual([[], 0]);

  const other = await boundaryCity(WEST, EAST, area(0, 400, 800, 100));
  const ids = idsOf(other);
  const house = await addObject(other.id, ids.east, { box: [500, 100, 20, 20] });
  const own = await addObject(other.id, ids.east, { box: [600, 100, 20, 20], edited: true });
  await addObject(other.id, ids.east, { box: [792, 100, 5, 5], status: 'HIDDEN' });
  const draft = await saveDraft(admin, other, {
    ...border(other, 790),
    [ids.third]: area(0, 400, 800, 120),
  });
  // A building that an admin edited stays in East.
  const kept = await readChanges(admin, other, draft);
  expect([destinations(kept), kept.emptiedDistrictIds]).toEqual([{ [house.id]: ids.west }, []]);
  await inGeo(`UPDATE geo_object SET status = 'HIDDEN' WHERE id = $1`, [own.id]);
  const emptied = await readChanges(admin, other, draft);
  expect(emptied.emptiedDistrictIds).toEqual([ids.east]);
  expect(destinations(emptied)).toEqual({ [house.id]: ids.west });
});

/** East has 120 houses between x 400 and 500. By title, by ID and by age they stand otherwise. */
let many: { city: BoundaryCity; draft: BoundaryDraft; order: string[] };
test('stage3-boundary-preview AC-06 ADM-11 D-05 O-4 G-10: of 120 objects the same first 100 by name are listed', async () => {
  const city = await boundaryCity(WEST, EAST);
  const { west, east } = idsOf(city);
  const houses = await Promise.all(
    Array.from({ length: 120 }, async (_it, index) => {
      // Groups of three with one title and one sort key.
      const group = Math.floor(index / 3);
      const sortKey = `k${String((group * 17) % 40).padStart(3, '0')}`;
      const box = [405 + (index % 12) * 7, 10 + Math.floor(index / 12) * 30, 5, 5] as const;
      const title = `дім ${100 - group}`;
      return { ...(await addObject(city.id, east, { box, title, sortKey })), sortKey };
    }),
  );
  const order = houses
    .toSorted((a, b) => (a.sortKey + a.id < b.sortKey + b.id ? -1 : 1))
    .map(({ id }) => id);
  expect(order).not.toEqual(houses.map(({ id }) => id));
  const draft = await saveDraft(admin, city, border(city, 500));
  const answers = [];
  for (const language of ['uk', 'en']) {
    const path = changesPath(city, draft);
    const answer = await admin.call('GET', path, undefined, 200, { 'accept-language': language });
    answers.push((await answer.json()) as Awaited<ReturnType<typeof readChanges>>);
  }
  for (const { moved } of answers) {
    expect(moved).toMatchObject({
      total: 120,
      groups: [{ fromDistrictId: east, toDistrictId: west, buildings: 120, areas: 0 }],
    });
    expect(moved.items.map(({ objectId }) => objectId)).toEqual(order.slice(0, 100));
  }
  expect(answers[0]).toEqual(answers[1]);
  many = { city, draft, order };
});

test('stage3-boundary-preview AC-05 AC-08 ADM-04 D-05 D-06 D-12 G-6 G-7: open complaints on all moved objects are counted, and nothing else is said about them', async () => {
  const SOON = { timeout: 30_000 };
  const cities = [first.city, many.city];
  await Promise.all(cities.map(({ id }) => expect.poll(() => unitCount(id), SOON).toBe(10)));
  const people = await authors(3);
  const [executor, ...categories] = await Promise.all([
    member(root, 'EXECUTOR', { cityId: first.city.id, units: await unitsOf(first.city.id) }),
    ...cities.map(({ id }) => categoryIn(people[0]!, id)),
  ]);
  const image = await photo('png', 80, 60);
  const about = async (of: number, which: number, objectId: string) => {
    const author = people[which]!;
    const mediaIds = [await photoInCity(author, cities[of]!.id, image)];
    return submitted(author, { objectId, categoryId: categories[of], mediaIds });
  };
  const open = await about(0, 0, first.h1.id);
  const taken = await about(0, 1, first.h1.id);
  const closed = await about(0, 2, first.h1.id);
  const staying = await about(0, 0, first.h2.id);
  await asStaff((fixture) => fixture.take(taken.id, { staffId: executor.id }));
  await closeAs(executor.visitor, closed.id);

  const found = await readChanges(admin, first.city, first.draft);
  expect(found.openComplaints).toBe(2);
  expect(found.moved.items.map((it) => [it.objectId, it.openComplaints])).toEqual(
    found.moved.items.map((it) => [it.objectId, it.objectId === first.h1.id ? 2 : 0]),
  );
  const text = JSON.stringify(found);
  for (const { id } of [open, taken, closed, staying]) expect(text).not.toContain(id);
  expect(text).not.toContain(MARKER);
  expect(text).not.toMatch(/author|status|IN_PROGRESS|description/i);

  // On the last of the 120 objects, which is not listed.
  await about(1, 1, many.order.at(-1)!);
  const all = await readChanges(admin, many.city, many.draft);
  expect(all.openComplaints).toBe(1);
  expect(all.moved.items.every((it) => it.openComplaints === 0)).toBe(true);
});

const conflictOn = (field: string, reason: string) => ({
  ...{ code: 'CONFLICT', errors: [{ field, reason }] },
});
async function refused(path: string, status: number, wanted: Record<string, unknown>) {
  expect(await (await admin.get(path, status)).json()).toMatchObject(wanted);
}

test('stage3-boundary-preview AC-07 (the server only) ADM-11 D-03 G-2: only the draft that was seen is counted, on the newest map', async () => {
  const city = await boundaryCity(WEST, EAST);
  const { west } = idsOf(city);
  const house = await addObject(city.id, idsOf(city).east, { box: [420, 100, 20, 20] });
  const older = await saveDraft(admin, city, border(city, 450));
  const draft = await saveDraft(admin, city, border(city, 500));
  expect(draft.version).toBe(older.version + 1);
  await refused(changesPath(city, older), 409, { code: 'VERSION_CONFLICT' });
  const otherBase = { ...draft, base: 'f'.repeat(64) };
  await refused(changesPath(city, otherBase), 409, conflictOn('base', 'INVALID'));
  const before = await readChanges(admin, city, draft);
  await release(city.id);
  const after = await readChanges(admin, city, draft);
  expect(after.releaseId).toBe(await newestRelease(city.id));
  expect(after.releaseId).not.toBe(before.releaseId);
  expect(after).toEqual({ ...before, releaseId: after.releaseId });
  expect(destinations(after)).toEqual({ [house.id]: west });
});

test('stage3-boundary-preview AC-08 ADM-11 ROLE-02 D-12 G-7: only a platform admin, and only a current draft', async () => {
  const [city, disabled, mapless] = await Promise.all(
    [1, 2, 3].map(() => boundaryCity(WEST, EAST)),
  );
  const empty = await readDraft(admin, city!);
  await refused(changesPath(city!, empty), 409, conflictOn('draft', 'REQUIRED'));
  const draft = await saveDraft(admin, city!, border(city!, 500));
  await readChanges(admin, city!, draft);
  await inGeo(`UPDATE city SET status = 'DISABLED' WHERE id = $1`, [disabled!.id]);
  await readChanges(admin, disabled!, await saveDraft(admin, disabled!, border(disabled!, 500)));
  await withoutMap(mapless!.id);
  await refused(changesPath(mapless!, empty), 409, conflictOn('map', 'REQUIRED'));
  const unknown = { path: pathOf(UNKNOWN) };
  await refused(changesPath(unknown, draft), 404, { code: 'NOT_FOUND' });
  const { path } = city!;
  for (const [query, field, reason] of [
    [`base=${draft.base}`, 'version', 'REQUIRED'],
    [`version=1`, 'base', 'REQUIRED'],
    [`version=x&base=${draft.base}`, 'version', 'INVALID'],
  ]) {
    await refused(`${path}/changes?${query}`, 400, {
      ...{ code: 'VALIDATION_FAILED', errors: [{ field, reason }] },
    });
  }

  const staff = await Promise.all(
    (['EXECUTOR', 'CONTROLLER', 'PORTAL_ADMIN'] as const).map((role) => member(root, role)),
  );
  const { visitor: resident } = await signedInResident();
  for (const [visitor, status] of [
    ...staff.map((it) => [it.visitor, 403] as const),
    ...[resident, await Visitor.open('adminPanel')].map((it) => [it, 401] as const),
  ]) {
    for (const target of [city!, unknown]) await visitor.get(changesPath(target, draft), status);
  }

  // The published districts change: the draft is out of date.
  await reshape(idsOf(city!).east, area(400, 0, 390, 400));
  const old = await readDraft(admin, city!);
  expect(old).toMatchObject({ state: 'OUT_OF_DATE', version: draft.version });
  await refused(changesPath(city!, old), 409, conflictOn('draft', 'INVALID'));
  await sendDraft(admin, city!, changeOf(old, {}), 200);
  const gone = await readDraft(admin, city!);
  await refused(changesPath(city!, gone), 409, conflictOn('draft', 'REQUIRED'));
});
