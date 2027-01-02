import type { Outline, Position } from '@msrp/contracts';

/** What is known about the shapes themselves: distances, positions, points that districts share. */

export interface Shaped {
  readonly districtId: string;
  readonly outline: Outline;
}

const METRES_PER_DEGREE = (6_371_008.8 * Math.PI) / 180;
const scaleAt = (latitude: number) => Math.cos((latitude * Math.PI) / 180);

/** As the server saves it: 7 decimals, about a centimetre. */
export const rounded = ([longitude, latitude]: Position): Position => [
  Number(longitude.toFixed(7)),
  Number(latitude.toFixed(7)),
];
export const keyOf = ([longitude, latitude]: Position) => `${longitude},${latitude}`;
export const isSamePlace = (a: Position, b: Position) => a[0] === b[0] && a[1] === b[1];

/** On the ground. Good to half a percent within a city. */
export function metresBetween([x1, y1]: Position, [x2, y2]: Position): number {
  const east = (x2 - x1) * scaleAt((y1 + y2) / 2);
  return Math.hypot(east, y2 - y1) * METRES_PER_DEGREE;
}

export type Direction = 'north' | 'south' | 'west' | 'east';
export function stepFrom([x, y]: Position, direction: Direction, metres: number): Position {
  const degrees = metres / METRES_PER_DEGREE;
  if (direction === 'north') return rounded([x, Math.min(90, y + degrees)]);
  if (direction === 'south') return rounded([x, Math.max(-90, y - degrees)]);
  const across = degrees / scaleAt(y);
  return rounded([direction === 'east' ? x + across : x - across, y]);
}

const known = new WeakMap<Outline, ReadonlyMap<string, Position>>();
/** Every point once, in the order of the rings. A closing position is not a point of its own. */
export function pointsOf(outline: Outline): ReadonlyMap<string, Position> {
  const before = known.get(outline);
  if (before) return before;
  const points = new Map<string, Position>();
  for (const position of outline.coordinates.flat(2)) {
    const key = keyOf(position);
    if (!points.has(key)) points.set(key, position);
  }
  known.set(outline, points);
  return points;
}

/** The districts that have a point here, in the order of the list. */
export const ownersOf = <T extends Shaped>(districts: readonly T[], position: Position): T[] =>
  districts.filter(({ outline }) => pointsOf(outline).has(keyOf(position)));

/** Every ring with this position gets the other one, also where it closes the ring. */
export const withMoved = (outline: Outline, from: Position, to: Position): Outline => ({
  type: 'MultiPolygon',
  coordinates: outline.coordinates.map((area) =>
    area.map((ring) => ring.map((it) => (isSamePlace(it, from) ? to : it))),
  ),
});

const isSide = ([a, b]: readonly [Position, Position], from: Position, to: Position) =>
  (isSamePlace(a, from) && isSamePlace(b, to)) || (isSamePlace(a, to) && isSamePlace(b, from));
/** Every ring with this side, in either direction, gets the point in it. */
export const withInserted = (
  outline: Outline,
  side: readonly [Position, Position],
  point: Position,
): Outline => ({
  type: 'MultiPolygon',
  coordinates: outline.coordinates.map((area) =>
    area.map((ring) =>
      ring.flatMap((it, index) => {
        const next = ring[index + 1];
        return next && isSide(side, it, next) ? [it, point] : [it];
      }),
    ),
  ),
});

/** Without the place that closes it, and without a place that follows itself. */
const openRing = (ring: readonly Position[]) =>
  ring.filter((it, index) => {
    const next = ring[index + 1];
    return next !== undefined && !isSamePlace(it, next);
  });
const closed = (ring: readonly Position[]) => (ring[0] ? [...ring, ring[0]] : []);

/** Every ring with this point loses it. Nothing when one would keep fewer than three points. */
export function withRemoved(outline: Outline, point: Position): Outline | undefined {
  let isTooSmall = false;
  const coordinates = outline.coordinates.map((area) =>
    area.map((ring) => {
      if (!ring.some((it) => isSamePlace(it, point))) return ring;
      const kept = closed(ring.slice(0, -1).filter((it) => !isSamePlace(it, point)));
      const open = openRing(kept);
      if (new Set(open.map(keyOf)).size < 3) isTooSmall = true;
      return closed(open);
    }),
  );
  return isTooSmall ? undefined : { ...outline, coordinates };
}

/** The points before and after this one, in the first ring that has it. */
export function besideIn(
  outline: Outline,
  point: Position,
): { readonly before: Position; readonly after: Position } | undefined {
  for (const ring of outline.coordinates.flat()) {
    const open = ring.slice(0, -1);
    const index = open.findIndex((it) => isSamePlace(it, point));
    if (index < 0) continue;
    return { before: open.at(index - 1)!, after: open[(index + 1) % open.length]! };
  }
  return undefined;
}

/** The sides that meet in this point: its neighbours before and after it, for each ring. */
export function sidesAt(districts: readonly Shaped[], position: Position): Position[][] {
  const sides = new Map<string, Position[]>();
  for (const ring of districts.flatMap(({ outline }) => outline.coordinates.flat())) {
    const open = ring.slice(0, -1);
    for (const [index, it] of open.entries()) {
      if (!isSamePlace(it, position)) continue;
      for (const next of [open.at(index - 1)!, open[(index + 1) % open.length]!]) {
        sides.set(keyOf(next), [next, position]);
      }
    }
  }
  return [...sides.values()];
}

/** In metres. A point this near to a side of a neighbour lies on that side. */
const ON_SIDE = 0.05;

/** How far along the side the point lies, from 0 to 1, or nothing when it is not on it. */
function placeOnSide(point: Position, from: Position, to: Position): number | null {
  const scale = scaleAt(from[1]);
  const [x, y] = [(to[0] - from[0]) * scale, to[1] - from[1]];
  const [px, py] = [(point[0] - from[0]) * scale, point[1] - from[1]];
  const length = x * x + y * y;
  if (length === 0) return null;
  const along = (px * x + py * y) / length;
  if (along <= 0 || along >= 1) return null;
  const away = Math.hypot(px - along * x, py - along * y) * METRES_PER_DEGREE;
  return away <= ON_SIDE ? along : null;
}

interface Corner {
  readonly key: string;
  readonly position: Position;
  readonly owners: ReadonlySet<string>;
}
/** All points of the map from west to east, so that those near a side are found at once. */
function cornersOf(districts: readonly Shaped[]): Corner[] {
  const found = new Map<string, { key: string; position: Position; owners: Set<string> }>();
  for (const { districtId, outline } of districts) {
    for (const [key, position] of pointsOf(outline)) {
      const corner = found.get(key) ?? { key, position, owners: new Set<string>() };
      corner.owners.add(districtId);
      found.set(key, corner);
    }
  }
  return [...found.values()].sort((a, b) => a.position[0] - b.position[0]);
}
function firstFrom(corners: readonly Corner[], west: number): number {
  let [low, high] = [0, corners.length];
  while (low < high) {
    const middle = (low + high) >> 1;
    if (corners[middle]!.position[0] < west) low = middle + 1;
    else high = middle;
  }
  return low;
}

export interface Joined<T extends Shaped> {
  readonly districts: readonly T[];
  /** By district, the points that it did not have itself. */
  readonly added: ReadonlyMap<string, ReadonlySet<string>>;
}

/**
 * A point that lies on a side of a neighbour which has no point there becomes a point of both.
 * Otherwise moving it would tear the two apart. A district without such a place stays the same
 * object.
 */
export function joinSides<T extends Shaped>(districts: readonly T[]): Joined<T> {
  const corners = cornersOf(districts);
  const added = new Map<string, Set<string>>();
  const withPoints = (districtId: string, ring: readonly Position[]): Position[] => {
    const more = added.get(districtId) ?? new Set<string>();
    const result = ring.flatMap((from, index) => {
      const to = ring[index + 1];
      if (!to) return [from];
      const margin = (ON_SIDE * 2) / METRES_PER_DEGREE / scaleAt(from[1]);
      const [west, east] = [Math.min(from[0], to[0]) - margin, Math.max(from[0], to[0]) + margin];
      const here: { along: number; corner: Corner }[] = [];
      for (let at = firstFrom(corners, west); at < corners.length; at += 1) {
        const corner = corners[at]!;
        if (corner.position[0] > east) break;
        if (corner.owners.has(districtId) || more.has(corner.key)) continue;
        const along = placeOnSide(corner.position, from, to);
        if (along !== null) here.push({ along, corner });
      }
      for (const { corner } of here) more.add(corner.key);
      here.sort((a, b) => a.along - b.along);
      return [from, ...here.map(({ corner }) => corner.position)];
    });
    if (more.size > 0) added.set(districtId, more);
    return result;
  };
  const joined = districts.map((district) => {
    const { districtId, outline } = district;
    const coordinates = outline.coordinates.map((area) =>
      area.map((ring) => withPoints(districtId, ring)),
    );
    const isSame = !added.has(districtId);
    return isSame ? district : { ...district, outline: { ...outline, coordinates } };
  });
  return { districts: joined, added };
}

/**
 * Without the points that it was given for editing and that change nothing. One that no longer lies
 * between the points beside it, because these were moved, belongs to the border and stays.
 */
export function withoutAdded(outline: Outline, added: ReadonlySet<string> | undefined): Outline {
  if (!added || added.size === 0) return outline;
  const ofBorder = (it: Position) => !added.has(keyOf(it));
  const withoutThem = (ring: Position[]): Position[] => {
    const open = ring.slice(0, -1);
    const first = open.findIndex(ofBorder);
    if (first < 0) return ring;
    // From a point of the border to itself, so that every other one has such points around it.
    const round = [...open.slice(first), ...open.slice(0, first), open[first]!];
    const gone = new Set<string>();
    let from = 0;
    for (let to = 1; to < round.length; to += 1) {
      if (!ofBorder(round[to]!)) continue;
      for (const it of round.slice(from + 1, to)) {
        if (placeOnSide(it, round[from]!, round[to]!) !== null) gone.add(keyOf(it));
      }
      from = to;
    }
    if (gone.size === 0) return ring;
    const kept = open.filter((it) => !gone.has(keyOf(it)));
    return [...kept, kept[0]!];
  };
  return { ...outline, coordinates: outline.coordinates.map((area) => area.map(withoutThem)) };
}

export const isSameOutline = (a: Outline, b: Outline) =>
  a === b || JSON.stringify(a.coordinates) === JSON.stringify(b.coordinates);

/** A tenth of a millimetre, in degrees: only what the server takes for straight too. */
const STRAIGHT = 1e-9;
function corneredRing(ring: readonly Position[]): string {
  const open = ring.slice(0, -1);
  const isStraight = ([x, y]: Position, [x1, y1]: Position, [x2, y2]: Position) => {
    const [across, up] = [x2 - x1, y2 - y1];
    const length = Math.hypot(across, up);
    const along = (x - x1) * across + (y - y1) * up;
    const away = Math.abs((x - x1) * up - (y - y1) * across);
    return length > 0 && along > 0 && along < length * length && away / length < STRAIGHT;
  };
  const kept: Position[] = [];
  for (const [index, it] of open.entries()) {
    const before = kept.at(-1) ?? open.at(-1)!;
    if (!isStraight(it, before, open[(index + 1) % open.length]!)) kept.push(it);
  }
  const keys = kept.map(keyOf);
  const from = (list: string[]) => {
    const first = list.indexOf(list.toSorted()[0]!);
    return [...list.slice(first), ...list.slice(0, first)].join(' ');
  };
  return [from(keys), from(keys.toReversed())].toSorted()[0]!;
}
/** The same area, whatever the order of its rings, their direction and the points between. */
export function isSameArea(a: Outline, b: Outline): boolean {
  const textOf = ({ coordinates }: Outline) =>
    coordinates
      .map(([exterior = [], ...holes]) =>
        [corneredRing(exterior), ...holes.map(corneredRing).toSorted()].join('|'),
      )
      .toSorted()
      .join('||');
  return isSameOutline(a, b) || textOf(a) === textOf(b);
}
