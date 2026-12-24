import { expect, test } from 'vitest';
import { extractFeatures } from './features.ts';
import { parseOverpassResponse, type OsmElement } from './osm.ts';
import { testCityElements } from './test-city.ts';

const square = [
  { lat: 0, lon: 0 },
  { lat: 0, lon: 1 },
  { lat: 1, lon: 1 },
  { lat: 0, lon: 0 },
];
const way = (id: number, tags: Record<string, string>): OsmElement => ({
  type: 'way',
  id,
  tags,
  nodes: [id * 10, id * 10 + 1, id * 10 + 2, id * 10],
  geometry: square,
});

test('the test city has 2 districts, 20 buildings, 10 street segments and 3 areas', () => {
  const { districts, objects } = extractFeatures(testCityElements());
  const count = (type: string) => objects.filter((object) => object.type === type).length;
  expect(districts).toHaveLength(2);
  expect([count('BUILDING'), count('STREET_SEGMENT'), count('AREA')]).toEqual([20, 10, 3]);
});

test('builds a building address only when it is complete', () => {
  const { objects } = extractFeatures([
    way(1, { building: 'yes', 'addr:street': 'вулиця Хорива', 'addr:housenumber': '4А' }),
    way(2, { building: 'yes', 'addr:street': 'вулиця Хорива' }),
  ]);
  expect(objects.map((object) => object.address)).toEqual(['вулиця Хорива, 4А', null]);
});

test('skips private gardens, footways and demolished buildings', () => {
  const { objects } = extractFeatures([
    way(1, { leisure: 'garden', access: 'private' }),
    way(2, { highway: 'footway' }),
    way(3, { building: 'no' }),
  ]);
  expect(objects).toEqual([]);
});

test('counts an element returned by two queries once', () => {
  const building = way(1, { building: 'yes' });
  expect(extractFeatures([building, building]).objects).toHaveLength(1);
});

test('refuses an incomplete Overpass response', () => {
  const body = JSON.stringify({ elements: [], remark: 'runtime error: Query timed out' });
  expect(() => parseOverpassResponse(body)).toThrow('Query timed out');
});

test('a street drawn twice in OSM gives one segment and keeps its name', () => {
  const geometry = [
    { lat: 0, lon: 0 },
    { lat: 0, lon: 0.001 },
  ];
  const street = (
    id: number,
    nodes: number[],
    line: typeof geometry,
    name?: string,
  ): OsmElement => ({
    type: 'way',
    id,
    nodes,
    geometry: line,
    tags: { highway: 'residential', ...(name && { name }) },
  });
  const { objects } = extractFeatures([
    street(1, [1, 2], geometry),
    street(2, [2, 1], geometry.toReversed(), 'вулиця Хорива'),
  ]);
  expect(objects.map(({ osmId, address }) => [osmId, address])).toEqual([[2, 'вулиця Хорива']]);
});
