import { destinations, publishAsEdited, readChanges, area } from './fixtures/boundary-changes.ts';
import { pathOf, saveDraft } from './fixtures/boundary-city.ts';
import { districtOf } from './fixtures/kept-district.ts';
import { building, inGeo, mapCity, place, type MapCity } from './fixtures/map-update.ts';
import { rootVisitor } from './fixtures/people.ts';
import { expect, test } from './fixtures/test.ts';

/** stage3-boundary-preview: the import puts every object where the preview said. */
let city: MapCity | undefined;
test.afterAll(async () => {
  if (!city) return;
  await inGeo('DELETE FROM boundary_draft_district WHERE city_id = $1', [city.id]);
  await inGeo('DELETE FROM boundary_draft WHERE city_id = $1', [city.id]);
  await city.close();
});
const districtsOfObjects = async (cityId: string) =>
  Object.fromEntries(
    (
      await inGeo<{ id: string; district: string }>(
        `SELECT id, district_id AS district FROM geo_object
         WHERE city_id = $1 AND status = 'ACTIVE' ORDER BY id`,
        [cityId],
      )
    ).map(({ id, district }) => [id, district]),
  );

test('stage3-boundary-preview AC-02 ADM-02 ADM-11 D-13 G-1: an import after the publication gives every object the district that the preview named', async () => {
  test.setTimeout(180_000);
  const admin = await rootVisitor('adminPanel');
  city = await mapCity();
  const { first, west, east, freeId, relation, id } = city;
  const inEast = [
    // Wholly in both, mostly in East, across the new border, and far away.
    ...[building(freeId + 50, '90', 450, 340), building(freeId + 51, '91', 392, 300)],
    ...[building(freeId + 52, '92', 490, 300), building(freeId + 53, '93', 700, 340)],
  ];
  const border = place(400, 0).lon;
  const edition = {
    ...first,
    // None of them crosses the border, where an import would divide it again.
    streets: first.streets.filter((it) => {
      const sides = it.type === 'way' ? it.geometry.map(({ lon }) => lon < border) : [];
      return new Set(sides).size === 1;
    }),
    buildings: { [west]: first.buildings[west]!, [east]: [...first.buildings[east]!, ...inEast] },
  };
  expect(edition.streets.length).toBeGreaterThan(0);
  await city.serve(edition);
  await city.command(true);
  const before = await districtsOfObjects(id);
  const [WEST, EAST] = [
    await districtOf(id, 'Західний район'),
    await districtOf(id, 'Східний район'),
  ];
  const target = { id, path: pathOf(id), districts: [WEST.id, EAST.id] };
  const draft = await saveDraft(admin, target, { [WEST.id]: area(0, 0, 500, 400) });
  const moves = destinations(await readChanges(admin, target, draft));
  expect(Object.values(moves).length).toBeGreaterThan(0);
  expect(new Set(Object.values(moves))).toEqual(new Set([WEST.id]));
  expect(Object.values(before).filter((it) => it === EAST.id).length).toBeGreaterThan(
    Object.keys(moves).length,
  );

  await publishAsEdited(id, WEST.id);
  const all = Object.values(edition.buildings).flat();
  await city.serve({ ...edition, buildings: { ...edition.buildings, [relation]: all } });
  await city.command(true);
  expect(await districtsOfObjects(id)).toEqual({ ...before, ...moves });
});
