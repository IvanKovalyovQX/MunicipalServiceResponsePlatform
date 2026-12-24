import { readFileSync } from 'node:fs';
import type { Unit } from '@msrp/contracts';
import { expect, test } from 'vitest';
import { categoryId, departmentId, unitId, uuidV5 } from './ids.ts';
import { INITIAL_CATEGORIES } from './initial-data.ts';
import { unitName } from '../application/catalog.ts';

const DISTRICT = '11111111-1111-4111-8111-111111111112';
const CITY = '11111111-1111-4111-8111-111111111111';

test('makes standard version 5 UUIDs', () => {
  // The example of RFC 9562, appendix A.4.
  expect(uuidV5('6ba7b810-9dad-11d1-80b4-00c04fd430c8', 'www.example.com')).toBe(
    '2ed6657d-e927-568b-95e1-2665a8aea6a2',
  );
});

/** If this fails, stored staff units become invalid. */
test('AC-03 ADM-06: unit IDs never change', () => {
  expect(unitId(DISTRICT, 'electrical')).toMatchInlineSnapshot(
    `"7a2dcbcb-0af4-5366-a852-e82981e0b352"`,
  );
});

test('AC-03 ADM-06: IDs of departments and categories follow the documented names', () => {
  const NAMESPACE = '5b0f6c1e-3a52-4d0b-9d0e-7a4b1c2d3e4f';
  expect(departmentId(CITY, 'road')).toBe(uuidV5(NAMESPACE, `${CITY}:road`));
  expect(categoryId(CITY, 'road')).toBe(uuidV5(NAMESPACE, `${CITY}:category:road`));
  expect([departmentId(CITY, 'road'), categoryId(CITY, 'road')]).toMatchInlineSnapshot(`
    [
      "bdbcd889-a216-508c-b2d0-15250e787c1b",
      "d7afaf2c-cb68-55aa-a86d-0db0519d9fcf",
    ]
  `);
});

test('AC-30 STF-03: the test city has the same units as before the move from identity', () => {
  // The full answer of the last release that derived units in identity-service.
  const file = new URL('../../test/fixtures/units-before-the-move.json', import.meta.url);
  const before = JSON.parse(readFileSync(file, 'utf8')) as Unit[];
  const districts = [...new Set(before.map(({ districtId }) => districtId))];
  const now = districts.flatMap((districtId) => {
    const first = before.find((unit) => unit.districtId === districtId);
    const [uk = '', en = ''] = [first?.name.uk, first?.name.en].map((name) => name?.split(', ')[1]);
    return INITIAL_CATEGORIES.map(({ code, department }) => ({
      id: unitId(districtId, code),
      districtId,
      name: unitName(department, { uk, en }),
    }));
  });
  expect(before).toHaveLength(10);
  expect(now).toEqual(before);
});
