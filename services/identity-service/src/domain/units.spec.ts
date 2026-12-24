import { expect, test } from 'vitest';
import { unitId, unitsOf, uuidV5 } from './units.ts';

const district = {
  id: '11111111-1111-4111-8111-111111111112',
  name: { uk: 'Західний район', en: 'West District' },
};

test('makes standard version 5 UUIDs', () => {
  // The example of RFC 9562, appendix A.4.
  expect(uuidV5('6ba7b810-9dad-11d1-80b4-00c04fd430c8', 'www.example.com')).toBe(
    '2ed6657d-e927-568b-95e1-2665a8aea6a2',
  );
});

test('AC-31 D-02: five departments in every district, with different IDs', () => {
  const units = unitsOf([district, { ...district, id: '11111111-1111-4111-8111-111111111113' }]);
  expect(units).toHaveLength(10);
  expect(new Set(units.map(({ id }) => id)).size).toBe(10);
  expect(units[2]?.name).toEqual({
    uk: 'Електрослужба, Західний район',
    en: 'Electrical service, West District',
  });
});

/** catalog-service will take over these IDs. If this fails, stored staff units become invalid. */
test('D-02: unit IDs never change', () => {
  expect(unitId(district.id, 'electrical')).toMatchInlineSnapshot(
    `"7a2dcbcb-0af4-5366-a852-e82981e0b352"`,
  );
});
