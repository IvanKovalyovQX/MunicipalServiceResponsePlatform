import type { MapReport } from '@msrp/contracts';
import {
  askedAbout,
  changed as altered,
  districtOf,
  districtsOf,
  keep,
  withDistricts,
  type Strip,
} from './fixtures/kept-district.ts';
import {
  building,
  cancel,
  ended,
  inGeo,
  liveRows,
  mapCity,
  place,
  publish,
  readUpdate,
  report,
  requests,
  stagedRows,
  start,
  withoutEast,
  type Edition,
  type MapCity,
} from './fixtures/map-update.ts';
import { rootVisitor } from './fixtures/people.ts';
import { expect, test } from './fixtures/test.ts';
import type { Visitor } from './fixtures/visitor.ts';

/**
 * stage3-edited-borders. Nothing in the panel sets the mark of an edited district yet, so the tests
 * set it. One after another: one map update runs at a time.
 */
test.describe.configure({ mode: 'serial', timeout: 240_000 });
const WEST = 'Західний район';
const EAST = 'Східний район';

let admin: Visitor;
const cities: MapCity[] = [];
test.beforeAll(async () => {
  admin = await rootVisitor('adminPanel');
});
test.afterAll(async () => {
  for (const city of cities) {
    const { update } = await readUpdate(admin, city.id);
    if (update) await cancel(admin, city.id, update.id);
    await city.close();
  }
});
async function published(change: (city: MapCity) => Edition = ({ first }) => first) {
  const city = await mapCity();
  cities.push(city);
  await city.serve(change(city));
  await city.command(true);
  return city;
}
async function publishReport(
  city: MapCity,
  isReady: () => Promise<void> = () => Promise.resolve(),
): Promise<MapReport> {
  const [id, found] = await report(admin, city.id);
  await isReady();
  await publish(admin, city.id, id, { reviewed: true }, 202);
  expect(await ended(admin, city.id)).toMatchObject({ id, state: 'PUBLISHED' });
  return found;
}
interface Placed {
  readonly id: string;
  readonly type: string;
  readonly address: string | null;
  readonly district: string;
  readonly status: string;
  readonly title: { readonly uk: string };
}
const objectsOf = (cityId: string) =>
  inGeo<Placed>(
    `SELECT o.id, o.type, o.address, d.name ->> 'uk' AS district, o.status, o.title
     FROM geo_object o JOIN district d ON d.id = o.district_id WHERE o.city_id = $1 ORDER BY o.id`,
    [cityId],
  );
const placesOf = async (cityId: string) =>
  (await objectsOf(cityId)).map(({ id, district, status }) => ({ id, district, status }));
const figures = ({ objects }: MapReport) =>
  Object.fromEntries(
    (['added', 'changed', 'hidden', 'returned'] as const).map((key) => [
      key,
      objects.reduce((sum, it) => sum + it[key], 0),
    ]),
  );
const inReport = ({ districts }: MapReport, uk: string) =>
  districts.find((it) => it.name.uk === uk);
const covers = async (cityId: string, districtId: string) =>
  (
    await inGeo<{ covers: boolean }>(
      `SELECT ST_Covers(ST_Buffer(c.boundary, 1e-9), d.boundary) AS covers
       FROM city c JOIN district d ON d.city_id = c.id WHERE c.id = $1 AND d.id = $2`,
      [cityId, districtId],
    )
  )[0]!.covers;

test('stage3-edited-borders AC-01 ADM-02 ADM-04 D-02 O-1 G-1: a kept district that OpenStreetMap dropped stays with its houses', async () => {
  const city = await published();
  const { first, west, east, relation, freeId } = city;
  await keep((await districtOf(city.id, EAST)).id, undefined, false);
  const [before, places] = [await districtOf(city.id, EAST), await placesOf(city.id)];

  const dropped = withoutEast(city);
  // Only the request for the border of East gets its houses. One of West comes twice.
  await city.serve({
    ...dropped,
    buildings: {
      [west]: [...first.buildings[west]!, building(freeId + 50, '10', 300, 340)],
      [relation]: [...first.buildings[east]!, first.buildings[west]![0]!],
    },
  });
  const from = (await requests()).length;
  const found = await publishReport(city, async () => {
    // Before it is published: afterwards there are none in any case.
    const { update } = await readUpdate(admin, city.id);
    expect([update?.state, update?.warnings ?? []]).toEqual(['READY', []]);
  });
  const ofCity = (await askedAbout(city, from)).filter((it) => it.layer === 'buildings');
  expect(ofCity.map((it) => it.relation)).toEqual([west, relation]);
  expect(figures(found)).toEqual({ added: 1, changed: 0, hidden: 0, returned: 0 });
  expect(inReport(found, EAST)).toMatchObject({
    ...{ marks: [], edited: { isGone: true, otherBoundary: false } },
  });
  expect(inReport(found, WEST)).not.toHaveProperty('edited');
  expect(found.editedDistricts).toBe(1);

  const check = async () => {
    expect(await districtOf(city.id, EAST)).toEqual(before);
    expect(await covers(city.id, before.id)).toBe(true);
    const now = await placesOf(city.id);
    expect(now).toHaveLength(places.length + 1);
    expect(now).toEqual(expect.arrayContaining(places));
  };
  await check();
  await city.command(true);
  await check();
  const [id, again] = await report(admin, city.id);
  expect(again.upToDate).toBe(true);
  await cancel(admin, city.id, id);
});

test('stage3-edited-borders AC-02 ADM-02 ADM-04 D-02: a kept district that OpenStreetMap changed stays, and its neighbour follows', async () => {
  const city = await published();
  const { first, west, east } = city;
  await keep((await districtOf(city.id, EAST)).id, [350, 800]);
  const before = await districtOf(city.id, EAST);
  const other = { uk: 'Новий східний район', en: 'New East District' };
  const moved = (border: number) =>
    withDistricts(first, [
      altered(first, west, { strip: [0, 410] }),
      altered(first, east, { strip: [border, 800], ...other }),
    ]);
  await city.serve(moved(410));
  const found = await publishReport(city);
  const edited = { isGone: false, otherName: other, otherBoundary: true };
  expect(inReport(found, EAST)).toMatchObject({ marks: [], edited });
  expect(inReport(found, EAST)).not.toHaveProperty('oldName');
  expect(inReport(found, WEST)).toMatchObject({ marks: ['BOUNDARY'] });
  expect([found.editedDistricts, found.districts.length]).toEqual([1, 2]);
  expect(figures(found)).toMatchObject({ added: 0, hidden: 0 });
  expect(await districtOf(city.id, EAST)).toEqual(before);
  const follows = await inGeo<{ far: number }>(
    `SELECT ST_XMax(d.boundary) - ST_XMax(ST_GeomFromGeoJSON($2)) AS far FROM district d
     WHERE d.city_id = $1 AND d.name ->> 'uk' = $3`,
    [...[city.id, JSON.stringify({ type: 'Point', coordinates: [place(410, 0).lon, 49] })], WEST],
  );
  expect(Math.abs(follows[0]!.far)).toBeLessThan(1e-7);

  await city.serve(moved(420));
  const [id, again] = await report(admin, city.id);
  expect(again.upToDate).toBe(true);
  expect(inReport(again, EAST)).toMatchObject({ edited });
  await cancel(admin, city.id, id);
});

/** The district whose ID is the larger one must win, so that "the smaller ID" is always wrong. */
async function largerOf(city: MapCity) {
  const [low, high] = await districtsOf(city.id);
  const isEast = high!.name.uk === EAST;
  /** Distances from the side of the other district. */
  const strip = (from: number, to: number): Strip => (isEast ? [from, to] : [800 - to, 800 - from]);
  const house = (id: number, number: string, x: number, y: number) =>
    building(id, number, isEast ? x : 800 - x - 30, y);
  const [larger, smaller] = isEast ? [city.east, city.west] : [city.west, city.east];
  return { high: high!, low: low!, larger, smaller, strip, house };
}

test('stage3-edited-borders AC-03 ADM-02 D-03 O-2 O-4 G-2 G-5: who gets what lies in two districts', async () => {
  const city = await published();
  const { first, freeId } = city;
  const { high, low, larger, smaller, strip, house } = await largerOf(city);
  const [HIGH, LOW] = [high.name.uk, low.name.uk];
  const ofLow = house(freeId + 50, '90', 210, 345);
  const ofHigh = house(freeId + 51, '90', 260, 345);
  const back = house(freeId + 52, '91', 210, 370);
  const fresh = [
    ...[house(freeId + 53, '90', 310, 345), house(freeId + 54, '92', 190, 300)],
    house(freeId + 55, '93', 390, 300),
  ];
  const edition = (border: number, more: readonly ReturnType<typeof building>[]): Edition => ({
    ...first,
    districts: [
      altered(first, smaller, { strip: strip(0, border) }),
      altered(first, larger, { strip: strip(border, 800) }),
    ],
    buildings: { ...first.buildings, [smaller]: [...first.buildings[smaller]!, ...more] },
  });
  await city.serve(edition(250, [ofLow, ofHigh, back]));
  await city.command(true);
  await city.serve(edition(250, [ofLow, ofHigh]));
  await city.command(true);
  const inStreet = async (number: string) =>
    (await objectsOf(city.id)).filter((it) => it.address === `вулиця Центральна, ${number}`);
  const old = await inStreet('90');
  expect(old.map((it) => it.district).toSorted()).toEqual([HIGH, LOW].toSorted());
  expect(await inStreet('91')).toMatchObject([{ district: LOW, status: 'HIDDEN' }]);

  await keep(high.id, strip(200, 800));
  const all = [ofLow, ofHigh, back, ...fresh];
  await city.serve(edition(400, all));
  const before = await placesOf(city.id);
  const found = await publishReport(city);
  expect(figures(found)).toMatchObject({ added: 3, hidden: 0, returned: 1 });
  const now = await inStreet('90');
  for (const { id, district } of old)
    expect(now.find((it) => it.id === id)).toMatchObject({ district });
  const added = now.filter((it) => !old.some(({ id }) => id === it.id));
  expect(added.map((it) => it.district)).toEqual([HIGH]);
  // Two in one district are told apart, and one alone is not.
  const titles = (district: string) =>
    now.filter((it) => it.district === district).map((it) => it.title.uk);
  expect(new Set(titles(HIGH)).size).toBe(2);
  expect(titles(HIGH).every((it) => it.length > titles(LOW)[0]!.length)).toBe(true);
  expect(await inStreet('91')).toMatchObject([{ district: LOW, status: 'ACTIVE' }]);
  expect(await inStreet('92')).toMatchObject([{ district: LOW }]);
  expect(await inStreet('93')).toMatchObject([{ district: HIGH }]);
  // A section of a street on the very edge of a district can go to the other one.
  const houses = new Set(
    (await objectsOf(city.id)).filter((it) => it.type === 'BUILDING').map(({ id }) => id),
  );
  const own = (places: typeof before) => places.filter(({ id }) => houses.has(id));
  const active = own(before).filter(({ status }) => status === 'ACTIVE');
  const placed = await objectsOf(city.id);
  // Only what differs, so that a failure names the house.
  const moved = active.flatMap(({ id, district }) => {
    const after = placed.find((it) => it.id === id)!;
    return after.district === district ? [] : [{ from: district, ...after }];
  });
  expect(moved).toEqual([]);

  // A district over the same ground with another ID and name is not taken for the kept one.
  const newId = freeId + 60;
  const served = edition(400, all);
  const places = await placesOf(city.id);
  await city.serve({
    ...served,
    districts: [
      served.districts.find((it) => it.id === smaller)!,
      altered(served, larger, { newId, uk: 'Інший район', en: 'Another District' }),
    ],
    buildings: {
      [smaller]: served.buildings[smaller]!,
      [newId]: served.buildings[larger]!,
    },
  });
  const second = await publishReport(city);
  expect(figures(second)).toEqual({ added: 0, changed: 0, hidden: 0, returned: 0 });
  expect(second.movedObjects).toBe(0);
  expect(inReport(second, 'Інший район')).toMatchObject({ marks: ['NEW'] });
  expect(inReport(second, HIGH)).toMatchObject({ marks: [], edited: { isGone: true } });
  expect(await placesOf(city.id)).toEqual(places);
  expect((await districtsOf(city.id)).map((it) => it.status)).toEqual([
    'ACTIVE',
    'ACTIVE',
    'ACTIVE',
  ]);
});

test('stage3-edited-borders AC-04 ADM-02 D-03: also without an edited district a house in two districts stays', async () => {
  const city = await published();
  const { first } = city;
  const { high, larger, smaller, strip } = await largerOf(city);
  const places = await placesOf(city.id);
  await city.serve(
    withDistricts(first, [
      altered(first, smaller, { strip: strip(0, 530) }),
      altered(first, larger, { strip: strip(400, 800) }),
    ]),
  );
  const both = () =>
    inGeo<{ id: string; district_id: string }>(
      `SELECT o.id, o.district_id FROM geo_object o
       WHERE o.city_id = $1 AND o.type = 'BUILDING' AND o.address IS NOT NULL AND 2 = (
         SELECT count(*) FROM district d WHERE d.city_id = $1 AND ST_Covers(d.boundary, o.geometry))
       ORDER BY o.id`,
      [city.id],
    );
  expect(await both()).toEqual([]);
  await city.command(true);
  const shared = await both();
  expect(shared.length).toBeGreaterThan(0);
  for (const { id, district_id: district } of shared) {
    expect(district).toBe(high.id);
    expect(places.find((it) => it.id === id)?.district).toBe(high.name.uk);
  }
  const [id, found] = await report(admin, city.id);
  expect(found.upToDate).toBe(true);
  expect([figures(found), found.editedDistricts]).toEqual([
    ...[{ added: 0, changed: 0, hidden: 0, returned: 0 }, 0],
  ]);
  for (const district of found.districts) expect(district).not.toHaveProperty('edited');
  await cancel(admin, city.id, id);
});

test('stage3-edited-borders AC-05 (the server only) ADM-02 D-04 O-3 O-5 G-1 G-4 G-5: what would lose or double a kept district is refused before a report', async () => {
  const city = await published();
  const { first, west, east } = city;
  const kept = await districtOf(city.id, EAST);
  await keep(kept.id);
  const broken = first.districts.map((it) => {
    const { members, ...rest } = altered(first, it.id, {});
    return {
      ...rest,
      members: members.map((member) => ({ ...member, geometry: member.geometry?.slice(0, 2) })),
    };
  });
  const cases: [string, Edition, string[], string | undefined][] = [
    ['NO_DISTRICTS', withDistricts(first, broken), [], 'The data has no districts'],
    [
      'DISTRICT_NAME_TAKEN',
      withDistricts(first, [
        altered(first, west, { uk: EAST, en: 'Another English name' }),
        altered(first, east, { uk: 'Вільна назва', en: 'Free name' }),
      ]),
      [EAST],
      'OpenStreetMap gives the name of a district with edited borders to another district: East District',
    ],
    [
      'DISTRICT_EMPTIED',
      { ...first, buildings: { ...first.buildings, [east]: [] } },
      [EAST],
      undefined,
    ],
  ];
  const [live, staged] = [await liveRows(city.id), await stagedRows(city.id)];
  for (const [code, edition, districts, sentence] of cases) {
    await city.serve(edition);
    await start(admin, city.id);
    const { state, failure, report: none } = await ended(admin, city.id);
    expect([state, failure?.code, none]).toEqual(['FAILED', code, undefined]);
    expect(failure?.districts?.map(({ uk }) => uk) ?? [], code).toEqual(districts);
    expect(await stagedRows(city.id), code).toEqual(staged);
    if (sentence) {
      const { code: exit, output } = await city.run(['--refresh', '--publish']);
      expect([code, exit]).toEqual([code, 1]);
      expect(output).toContain(sentence);
    }
    expect(await liveRows(city.id), code).toEqual(live);
  }
});
