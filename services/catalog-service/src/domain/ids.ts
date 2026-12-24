import { createHash } from 'node:crypto';

/**
 * Never change it: together with the codes of departments and categories it fixes their IDs and
 * those of units, which staff roles and complaints refer to.
 */
const NAMESPACE = '5b0f6c1e-3a52-4d0b-9d0e-7a4b1c2d3e4f';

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

export const unitId = (districtId: string, departmentCode: string) =>
  uuidV5(NAMESPACE, `${districtId}:${departmentCode}`);
export const departmentId = (cityId: string, code: string) =>
  uuidV5(NAMESPACE, `${cityId}:${code}`);
export const categoryId = (cityId: string, code: string) =>
  uuidV5(NAMESPACE, `${cityId}:category:${code}`);
