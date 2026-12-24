import type { ObjectSearchItem } from '@msrp/contracts';
import { expect, test } from 'vitest';
import {
  correctedPath,
  idFrom,
  isObjectId,
  mapPath,
  objectPath,
  resultPath,
  unionBox,
  windowOrigin,
} from './map-location.ts';

const CITY = 'c0000000-0000-4000-8000-000000000001';
const WEST = 'd0000000-0000-4000-8000-000000000001';
const EAST = 'd0000000-0000-4000-8000-000000000002';
const HOUSE = 'a0000000-0000-4000-8000-000000000001';
const STREET = 'b0000000-0000-4000-8000-000000000001';
const west = `/cities/${CITY}/districts/${WEST}`;
const house = { id: HOUSE, cityId: CITY, districtId: WEST };

test('AC-10 MAP-04: an object and a street have an address', () => {
  const place = { cityId: CITY, districtId: WEST };
  expect(mapPath(place)).toBe(west);
  expect(mapPath({ ...place, objectId: HOUSE })).toBe(`${west}?object=${HOUSE}`);
  expect(mapPath({ ...place, streetId: STREET })).toBe(`${west}?street=${STREET}`);
  expect(mapPath({ ...place, streetId: STREET, objectId: HOUSE })).toBe(
    `${west}?street=${STREET}&object=${HOUSE}`,
  );
});

test.each([
  [HOUSE, true],
  [HOUSE.toUpperCase(), true],
  ['abc', false],
  ['', false],
  [null, false],
  [`${HOUSE}/nearby`, false],
  [` ${HOUSE}`, false],
])('AC-14 MAP-04: %j is an object ID: %s', (value, expected) => {
  expect(isObjectId(value)).toBe(expected);
});

test('AC-10 AC-14 MAP-04: an ID in capital letters is the same object', () => {
  expect(idFrom(new URLSearchParams({ object: HOUSE.toUpperCase() }), 'object')).toBe(HOUSE);
  expect(idFrom(new URLSearchParams({ object: HOUSE }), 'street')).toBeNull();
});

test('AC-15 MAP-04: the address of another district or city is corrected', () => {
  expect(correctedPath({ cityId: CITY, districtId: WEST }, house)).toBeNull();
  expect(correctedPath({ cityId: CITY, districtId: EAST }, house)).toBe(`${west}?object=${HOUSE}`);
  expect(correctedPath({ cityId: 'other', districtId: WEST }, house)).toBe(
    `${west}?object=${HOUSE}`,
  );
});

test('AC-29 AC-35: a street stays in view only in its own district', () => {
  const from = { cityId: CITY, districtId: WEST, streetId: STREET };
  expect(objectPath(from, house)).toBe(`${west}?street=${STREET}&object=${HOUSE}`);
  expect(objectPath({ ...from, districtId: EAST }, house)).toBe(`${west}?object=${HOUSE}`);
});

const result = (kind: ObjectSearchItem['kind'], segmentCount: number | null): ObjectSearchItem => ({
  ...{ id: HOUSE, kind, type: 'STREET_SEGMENT', segmentCount, districtId: WEST },
  districtName: { uk: 'Західний район', en: 'West District' },
  title: { uk: 'вулиця Західна', en: 'vulytsia Zakhidna' },
  detail: null,
  bbox: [0, 0, 1, 1],
});

test('AC-29 AC-30 MAP-06 DF-15: a street opens its sections, or its only section', () => {
  expect(resultPath(CITY, result('STREET', 2))).toBe(`${west}?street=${HOUSE}`);
  expect(resultPath(CITY, result('STREET', 1))).toBe(`${west}?object=${HOUSE}`);
  expect(resultPath(CITY, result('OBJECT', null))).toBe(`${west}?object=${HOUSE}`);
});

test('AC-29: the box around a street holds all its sections', () => {
  expect(unionBox([])).toBeNull();
  expect(unionBox([[1, 2, 3, 4]])).toEqual([1, 2, 3, 4]);
  expect(
    unionBox([
      [1, 5, 3, 6],
      [0, 7, 2, 8],
    ]),
  ).toEqual([0, 5, 3, 8]);
});

test('AC-11: only what this application stored in the history counts', () => {
  expect(windowOrigin(null)).toEqual({});
  expect(windowOrigin('text')).toEqual({});
  expect(windowOrigin({ closesWithBack: 'yes', clickedIn: 'x' })).toEqual({
    closesWithBack: false,
  });
  expect(windowOrigin({ closesWithBack: true, clickedIn: 5 })).toEqual({
    closesWithBack: true,
    clickedIn: 5,
  });
});
