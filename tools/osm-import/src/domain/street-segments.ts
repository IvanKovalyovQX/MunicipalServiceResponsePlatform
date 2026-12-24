import type { Position } from './osm.ts';

export const MAX_SEGMENT_METRES = 300;
const EARTH_RADIUS_METRES = 6_371_008.8;
const radians = (degrees: number) => (degrees * Math.PI) / 180;

export function distance([lon1, lat1]: Position, [lon2, lat2]: Position): number {
  const a =
    Math.sin(radians(lat2 - lat1) / 2) ** 2 +
    Math.cos(radians(lat1)) * Math.cos(radians(lat2)) * Math.sin(radians(lon2 - lon1) / 2) ** 2;
  return 2 * EARTH_RADIUS_METRES * Math.asin(Math.sqrt(a));
}

export function lineLength(line: readonly Position[]): number {
  return line.reduce((sum, point, i) => sum + (i > 0 ? distance(line[i - 1]!, point) : 0), 0);
}

/** Nodes used more than once are intersections, including where a street crosses itself. */
export function findIntersections(ways: readonly { nodes: readonly number[] }[]): Set<number> {
  const seen = new Set<number>();
  const shared = new Set<number>();
  for (const { nodes } of ways) {
    for (const node of nodes) (seen.has(node) ? shared : seen).add(node);
  }
  return shared;
}

export function splitAtIntersections(
  nodes: readonly number[],
  line: readonly Position[],
  intersections: ReadonlySet<number>,
): Position[][] {
  const parts: Position[][] = [];
  let current: Position[] = [];
  line.forEach((point, i) => {
    current.push(point);
    const isInner = i > 0 && i < line.length - 1;
    if (isInner && intersections.has(nodes[i]!)) {
      parts.push(current);
      current = [point];
    }
  });
  if (current.length > 1) parts.push(current);
  return parts;
}

/** Divides a line into the fewest equal parts that are no longer than `max`. */
export function divideLine(line: readonly Position[], max = MAX_SEGMENT_METRES): Position[][] {
  const total = lineLength(line);
  if (total === 0) return [];
  // The tolerance keeps rounding errors from splitting a line of exactly `max`.
  const count = Math.max(1, Math.ceil(total / max - 1e-6));
  const step = total / count;
  const parts: Position[][] = [];
  let current: Position[] = [line[0]!];
  let travelled = 0;
  for (let i = 1; i < line.length; i++) {
    const from = line[i - 1]!;
    const to = line[i]!;
    const length = distance(from, to);
    while (parts.length < count - 1 && travelled + length >= step * (parts.length + 1)) {
      const ratio = (step * (parts.length + 1) - travelled) / length;
      const cut: Position = [
        from[0] + (to[0] - from[0]) * ratio,
        from[1] + (to[1] - from[1]) * ratio,
      ];
      parts.push([...current, cut]);
      current = [cut];
    }
    current.push(to);
    travelled += length;
  }
  parts.push(current);
  return parts;
}
