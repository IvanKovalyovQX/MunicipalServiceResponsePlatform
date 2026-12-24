import type { CityIdentity } from './city.ts';
import type { OsmElement } from './osm.ts';

/**
 * A small fictional city: 2 districts, 20 buildings, 10 street segments, 3 areas.
 * It has the same format as OSM data, so seeding uses the same steps as a real import.
 */
export const TEST_CITY: CityIdentity = {
  id: '11111111-1111-4111-8111-111111111111',
  name: { uk: 'Тестове місто', en: 'Test City' },
  timezone: 'Europe/Kyiv',
};

/** Only for API tests, which need a second city to check access between cities. */
export const SECOND_TEST_CITY: CityIdentity = {
  id: '22222222-2222-4222-8222-222222222222',
  name: { uk: 'Друге тестове місто', en: 'Second Test City' },
  timezone: 'Europe/Kyiv',
};

const ORIGIN = { lat: 49, lon: 31 };
const METRES_PER_DEGREE = 111_195;

/** Converts metres east and north of the origin to degrees. */
function at(x: number, y: number) {
  return {
    lat: ORIGIN.lat + y / METRES_PER_DEGREE,
    lon: ORIGIN.lon + x / (METRES_PER_DEGREE * Math.cos((ORIGIN.lat * Math.PI) / 180)),
  };
}

function rectangle(x: number, y: number, width: number, height: number) {
  return [at(x, y), at(x + width, y), at(x + width, y + height), at(x, y + height), at(x, y)];
}

/** Cities must not share OSM IDs, so each one starts from its own `firstId`. */
export function testCityElements(firstId = 1): OsmElement[] {
  let nextId = firstId;
  const elements: OsmElement[] = [];
  const area = (tags: Record<string, string>, ...box: [number, number, number, number]) => {
    const id = nextId++;
    const nodes = [0, 1, 2, 3, 0].map((corner) => id * 1000 + corner);
    elements.push({ type: 'way', id, tags, nodes, geometry: rectangle(...box) });
  };
  const district = (uk: string, en: string, x: number) =>
    elements.push({
      type: 'relation',
      id: nextId++,
      tags: { boundary: 'administrative', name: uk, 'name:en': en },
      members: [{ type: 'way', role: 'outer', geometry: rectangle(x, 0, 400, 400) }],
    });
  const street = (
    tags: Record<string, string>,
    points: [node: number, x: number, y: number][],
    id = nextId++,
  ) =>
    elements.push({
      type: 'way',
      id,
      tags: { highway: 'residential', ...tags },
      nodes: points.map(([node]) => node),
      geometry: points.map(([, x, y]) => at(x, y)),
    });

  district('Західний район', 'West District', 0);
  district('Східний район', 'East District', 400);

  // The 400 m block between the crossings is divided in two at the district boundary.
  street({ name: 'вулиця Центральна', 'name:en': 'Tsentralna Street' }, [
    [1, 50, 200],
    [2, 200, 200],
    [3, 600, 200],
    [4, 750, 200],
  ]);
  street({ name: 'вулиця Західна' }, [
    [5, 200, 50],
    [2, 200, 200],
  ]);
  street({ name: 'вулиця Мар’яна Ґудзя', old_name: 'вулиця Стара Ярмаркова' }, [
    [7, 600, 50],
    [3, 600, 200],
    [8, 600, 350],
  ]);
  street({ name: 'провулок Тихий' }, [
    [1, 50, 200],
    [9, 50, 330],
  ]);
  street({ name: 'провулок Ясний' }, [
    [11, 450, 330],
    [12, 550, 330],
  ]);

  // The IDs of these elements must not change: installations match their objects by them.
  const houses = [
    ['1', '2', '3', '4', '5', '6', '7', '8', '2'],
    ['41', '12/2', '7-В', '44', '45', '46', '47', '48', '1'],
  ];
  for (const [d, numbers] of houses.entries()) {
    const districtX = d * 400;
    for (const [i, number] of numbers.entries()) {
      const x = districtX + 60 + (i % 3) * 110;
      const y = 60 + Math.floor(i / 3) * 95;
      const tags = { building: 'yes', 'addr:street': 'вулиця Центральна' };
      area({ ...tags, 'addr:housenumber': number }, x, y, 30, 18);
    }
    // Stands partly on the street, so the street outline must be cut around it.
    area({ building: 'yes' }, districtX + 290, 196, 25, 20);
  }

  area({ leisure: 'park', name: 'Тестовий парк' }, 55, 240, 75, 100);
  nextId++; // A square that existed in an earlier version.
  elements.push({
    type: 'node',
    id: nextId++,
    tags: { highway: 'bus_stop', name: 'Зупинка Центральна' },
    ...at(110, 190),
  });
  street(
    {},
    [
      [2, 200, 200],
      [6, 200, 350],
    ],
    nextId++,
  );
  // Lies inside the park.
  area({ leisure: 'playground' }, 80, 300, 25, 20);
  return elements;
}
