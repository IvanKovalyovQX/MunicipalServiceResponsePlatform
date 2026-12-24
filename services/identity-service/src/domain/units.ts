import { createHash } from 'node:crypto';
import type { CityRef, Unit } from '@msrp/contracts';

/** Never change it: together with the codes below it fixes unit IDs for catalog-service (D-02). */
const NAMESPACE = '5b0f6c1e-3a52-4d0b-9d0e-7a4b1c2d3e4f';

const DEPARTMENTS = [
  { code: 'public-amenities', uk: 'Служба благоустрою', en: 'Public amenities' },
  { code: 'plumbing', uk: 'Сантехнічна служба', en: 'Plumbing service' },
  { code: 'electrical', uk: 'Електрослужба', en: 'Electrical service' },
  { code: 'road', uk: 'Дорожня служба', en: 'Road service' },
  { code: 'repair', uk: 'Ремонтна служба', en: 'Repair service' },
] as const;

/** RFC 9562 version 5. */
export function uuidV5(namespace: string, name: string): string {
  const hash = createHash('sha1')
    .update(Buffer.from(namespace.replaceAll('-', ''), 'hex'))
    .update(name)
    .digest()
    .subarray(0, 16);
  hash.writeUInt8((hash.readUInt8(6) & 0x0f) | 0x50, 6);
  hash.writeUInt8((hash.readUInt8(8) & 0x3f) | 0x80, 8);
  const hex = hash.toString('hex');
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20),
  ].join('-');
}

export const unitId = (districtId: string, code: string) =>
  uuidV5(NAMESPACE, `${districtId}:${code}`);

/** Every department in every district, in a stable order. */
export function unitsOf(districts: readonly CityRef[]): Unit[] {
  return districts.flatMap((district) =>
    DEPARTMENTS.map(({ code, uk, en }) => ({
      id: unitId(district.id, code),
      districtId: district.id,
      name: { uk: `${uk}, ${district.name.uk}`, en: `${en}, ${district.name.en}` },
    })),
  );
}
