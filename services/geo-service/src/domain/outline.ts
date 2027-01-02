import { createHash } from 'node:crypto';
import type { LocalizedText, Outline, Position } from '@msrp/contracts';

export interface OutlinedDistrict {
  readonly districtId: string;
  readonly name: LocalizedText;
  readonly outline: Outline;
}

/** About a centimetre. An admin sees and sends back outlines that were rounded in this way. */
const DECIMALS = 7;
export const rounded = (value: number) => Number(value.toFixed(DECIMALS));

export const isSamePosition = (a: Position, b: Position) => a[0] === b[0] && a[1] === b[1];
export const isSameOutline = (a: Outline, b: Outline) =>
  JSON.stringify(a.coordinates) === JSON.stringify(b.coordinates);

const isBefore = (a: Position, b: Position) => a[0] < b[0] || (a[0] === b[0] && a[1] < b[1]);

/** From its smallest position on, whichever one it was saved from. */
function canonicalRing(ring: readonly Position[]): Position[] {
  const open = ring.slice(0, -1);
  let first = 0;
  for (const [index, position] of open.entries()) {
    if (isBefore(position, open[first]!)) first = index;
  }
  return [...open.slice(first), ...open.slice(0, first)];
}
const canonicalArea = ([exterior = [], ...holes]: readonly Position[][]) =>
  JSON.stringify([
    canonicalRing(exterior),
    holes.map((it) => JSON.stringify(canonicalRing(it))).toSorted(),
  ]);

/**
 * ADM-11: what a draft is made on, which is the shown districts with their names and outlines. An
 * update that changes only houses or streets leaves it the same.
 */
export function fingerprintOf(districts: readonly OutlinedDistrict[]): string {
  const parts = districts
    .map(({ districtId, name, outline }) => [
      ...[districtId, name.uk, name.en],
      outline.coordinates.map(canonicalArea).toSorted(),
    ])
    .toSorted(([a], [b]) => (String(a) < String(b) ? -1 : 1));
  return createHash('sha256').update(JSON.stringify(parts)).digest('hex');
}
