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
  const street = (name: string, points: [node: number, x: number, y: number][]) =>
    elements.push({
      type: 'way',
      id: nextId++,
      tags: { highway: 'residential', name },
      nodes: points.map(([node]) => node),
      geometry: points.map(([, x, y]) => at(x, y)),
    });

  district('Західний район', 'West District', 0);
  district('Східний район', 'East District', 400);

  // The 400 m block between the crossings is divided in two at the district boundary.
  street('вулиця Центральна', [
    [1, 50, 200],
    [2, 200, 200],
    [3, 600, 200],
    [4, 750, 200],
  ]);
  street('вулиця Західна', [
    [5, 200, 50],
    [2, 200, 200],
    [6, 200, 350],
  ]);
  street('вулиця Східна', [
    [7, 600, 50],
    [3, 600, 200],
    [8, 600, 350],
  ]);
  street('провулок Тихий', [
    [9, 250, 330],
    [10, 350, 330],
  ]);
  street('провулок Ясний', [
    [11, 450, 330],
    [12, 550, 330],
  ]);

  for (const districtX of [0, 400]) {
    for (let i = 0; i < 9; i++) {
      const x = districtX + 60 + (i % 3) * 110;
      const y = 60 + Math.floor(i / 3) * 95;
      const tags = { building: 'yes', 'addr:street': 'вулиця Центральна' };
      area({ ...tags, 'addr:housenumber': `${districtX / 10 + i + 1}` }, x, y, 30, 18);
    }
    // Stands partly on the street, so the street outline must be cut around it.
    area({ building: 'yes' }, districtX + 290, 196, 25, 20);
  }

  area({ leisure: 'park', name: 'Тестовий парк' }, 60, 290, 70, 50);
  area({ place: 'square', name: 'Тестова площа' }, 650, 290, 70, 50);
  elements.push({
    type: 'node',
    id: nextId++,
    tags: { highway: 'bus_stop', name: 'Зупинка Центральна' },
    ...at(110, 190),
  });
  return elements;
}
