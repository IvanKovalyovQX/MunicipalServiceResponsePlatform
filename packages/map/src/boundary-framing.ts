import type { BoundingBox, Outline, Position } from '@msrp/contracts';

/** What holds all of these outlines, or nothing when there is none. */
export function boundsOf(outlines: readonly Outline[]): BoundingBox | null {
  let [west, south, east, north] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [x, y] of outlines.flatMap(({ coordinates }) => coordinates.flat(2))) {
    west = Math.min(west, x);
    south = Math.min(south, y);
    east = Math.max(east, x);
    north = Math.max(north, y);
  }
  return west <= east ? [west, south, east, north] : null;
}

const WORLD: BoundingBox = [-180, -85, 180, 85];
interface Outlined {
  readonly outline: Outline;
}
/** All borders, also of a draft that leaves the published map. */
export const firstView = (published: readonly Outlined[], draft: readonly Outlined[]) =>
  boundsOf([...published, ...draft].map(({ outline }) => outline)) ?? WORLD;

type Ring = readonly Position[];

/** Twice the area, in square degrees. Good enough to compare the parts of one district. */
const sizeOf = (ring: Ring) =>
  Math.abs(
    ring.reduce((sum, [x, y], index) => {
      const [nextX, nextY] = ring[(index + 1) % ring.length]!;
      return sum + x * nextY - nextX * y;
    }, 0),
  );

/** Where the edges cross a parallel, from west to east. Between each two of them lies the area. */
function crossings(rings: readonly Ring[], y: number): number[] {
  const found = rings.flatMap((ring) =>
    ring.flatMap(([x, from], index) => {
      const next = ring[index + 1];
      if (!next || from > y === next[1] > y) return [];
      return [x + ((y - from) / (next[1] - from)) * (next[0] - x)];
    }),
  );
  return found.sort((a, b) => a - b);
}

const LINES = 15;

/**
 * A point inside the largest part of a district, in the middle of a wide place, for its name. The
 * library would write the name once in every tile.
 */
export function namePoint({ coordinates }: Outline): Position | null {
  const [largest] = coordinates.toSorted((a, b) => sizeOf(b[0] ?? []) - sizeOf(a[0] ?? []));
  const box = largest && boundsOf([{ type: 'MultiPolygon', coordinates: [largest] }]);
  if (!largest || !box) return null;
  const [, south, , north] = box;
  let best: { readonly width: number; readonly point: Position } | null = null;
  for (let line = 1; line <= LINES; line += 1) {
    const y = south + ((north - south) * line) / (LINES + 1);
    const edges = crossings(largest, y);
    for (let index = 0; index + 1 < edges.length; index += 2) {
      const width = edges[index + 1]! - edges[index]!;
      if (!best || width > best.width) best = { width, point: [edges[index]! + width / 2, y] };
    }
  }
  return best?.point ?? null;
}
