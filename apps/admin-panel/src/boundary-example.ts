import type { BoundaryDraft, Outline, Position } from '@msrp/contracts';
import { rounded } from './boundary-shape.ts';

/** Metres from the south-west corner of a small city at 50 degrees north. */
const DEGREE = (6_371_008.8 * Math.PI) / 180;
export const at = (east: number, north: number): Position =>
  rounded([30 + east / DEGREE / Math.cos((50 * Math.PI) / 180), 50 + north / DEGREE]);
export const shape = (...ring: readonly (readonly [number, number])[]): Outline => ({
  type: 'MultiPolygon',
  coordinates: [[[...ring, ring[0]!].map(([east, north]) => at(east, north))]],
});

export const WEST = '11111111-1111-4111-8111-111111111111';
export const EAST = '22222222-2222-4222-8222-222222222222';
export const westShape = shape([0, 0], [400, 0], [400, 400], [0, 400]);
export const eastShape = shape([400, 0], [800, 0], [800, 400], [400, 400]);
/** West has a point in the middle of the shared side, and East has none there. */
export const westWithMiddle = shape([0, 0], [400, 0], [400, 200], [400, 400], [0, 400]);

/** Two squares with one side in common, as the server gives them. */
export const cityOf = (west = westShape, east = eastShape): BoundaryDraft => ({
  ...{ cityId: '33333333-3333-4333-8333-333333333333', version: 1, base: 'b'.repeat(64) },
  ...{ state: 'NONE', problems: { total: 0, newTotal: 0, items: [] } },
  districts: [
    { districtId: WEST, name: { uk: 'Західний', en: 'West' }, outline: west },
    { districtId: EAST, name: { uk: 'Східний', en: 'East' }, outline: east },
  ],
});
/** The same city after a save of these outlines. */
export const savedCity = (
  version: number,
  drafted: Readonly<Record<string, Outline>>,
  savedByMe = true,
): BoundaryDraft => {
  const city = cityOf();
  return {
    ...{ ...city, version, state: 'CURRENT' },
    draft: {
      ...{ savedAt: '2027-01-02T08:00:00.000Z', savedByMe },
      districts: city.districts.flatMap(({ districtId, name }) => {
        const outline = drafted[districtId];
        return outline ? [{ districtId, name, outline }] : [];
      }),
    },
  };
};
