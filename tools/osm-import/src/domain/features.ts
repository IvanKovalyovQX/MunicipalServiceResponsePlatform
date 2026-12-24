import { toPosition, type OsmElement, type OsmType, type OsmWay, type Position } from './osm.ts';
import { divideLine, findIntersections, splitAtIntersections } from './street-segments.ts';

export type ObjectType = 'BUILDING' | 'STREET_SEGMENT' | 'AREA';
export type Shape =
  | { readonly type: 'Point'; readonly coordinates: Position }
  | { readonly type: 'MultiLineString'; readonly coordinates: readonly (readonly Position[])[] };

export interface DistrictFeature {
  readonly name: { readonly uk: string; readonly en: string };
  /** Boundary lines in any order. */
  readonly shape: Shape;
}
export interface ObjectFeature {
  readonly type: ObjectType;
  readonly osmType: OsmType;
  readonly osmId: number;
  readonly address: string | null;
  /** Outline of a building or area, centre line of a street or centre of a stop. */
  readonly shape: Shape;
  readonly roadWidth: number | null;
}
export interface CityFeatures {
  readonly districts: readonly DistrictFeature[];
  readonly objects: readonly ObjectFeature[];
}

/** Typical carriageway width in metres. OSM rarely has the real one. */
export const ROAD_WIDTH_METRES: Readonly<Record<string, number>> = {
  motorway: 24,
  trunk: 22,
  primary: 18,
  secondary: 14,
  tertiary: 11,
  unclassified: 8,
  residential: 8,
  living_street: 6,
  pedestrian: 8,
  motorway_link: 8,
  trunk_link: 8,
  primary_link: 7,
  secondary_link: 7,
  tertiary_link: 6,
};
export const AREA_LEISURE = ['park', 'garden', 'playground'];

function outline(element: OsmElement): Shape | null {
  if (element.type === 'node') return { type: 'Point', coordinates: toPosition(element) };
  const lines =
    element.type === 'way'
      ? [element.geometry.map(toPosition)]
      : element.members.flatMap(({ type, role, geometry }) =>
          type === 'way' && geometry && ['outer', 'inner', ''].includes(role)
            ? [geometry.map(toPosition)]
            : [],
        );
  return lines.length > 0 ? { type: 'MultiLineString', coordinates: lines } : null;
}

function buildingAddress(tags: Readonly<Record<string, string>>): string | null {
  const street = tags['addr:street'] ?? tags['addr:place'];
  const number = tags['addr:housenumber'];
  return street && number ? `${street}, ${number}` : null;
}

function isArea({ type, tags = {} }: OsmElement): boolean {
  if (type === 'node') return tags.highway === 'bus_stop' || tags.railway === 'tram_stop';
  // A linear way with `place=square` or a private garden is not a public area.
  if (tags.access === 'private') return false;
  return AREA_LEISURE.includes(tags.leisure ?? '') || tags.place === 'square';
}

function streetSegments(streets: readonly OsmWay[]): ObjectFeature[] {
  const intersections = findIntersections(streets);
  const segments = new Map<string, ObjectFeature>();
  for (const { id, nodes, geometry, tags = {} } of streets) {
    const roadWidth = ROAD_WIDTH_METRES[tags.highway ?? ''] ?? null;
    const address = tags.name ?? null;
    for (const part of splitAtIntersections(nodes, geometry.map(toPosition), intersections)) {
      // OSM has streets drawn twice over the same nodes. Only the upper one could be selected.
      const key = [part.join(' '), part.toReversed().join(' ')].sort().join('|');
      divideLine(part).forEach((line, i) => {
        const existing = segments.get(`${key}#${i}`);
        if (existing && (existing.address !== null || address === null)) return;
        segments.set(`${key}#${i}`, {
          type: 'STREET_SEGMENT',
          osmType: 'way',
          osmId: id,
          address,
          shape: { type: 'MultiLineString', coordinates: [line] },
          roadWidth,
        });
      });
    }
  }
  return [...segments.values()];
}

export function extractFeatures(elements: readonly OsmElement[]): CityFeatures {
  const unique = [...new Map(elements.map((e) => [`${e.type}/${e.id}`, e])).values()];
  const districts: DistrictFeature[] = [];
  const objects: ObjectFeature[] = [];
  const streets: OsmWay[] = [];

  for (const element of unique) {
    const { type: osmType, id: osmId, tags = {} } = element;
    const shape = outline(element);
    if (!shape) continue;
    if (osmType === 'relation' && tags.boundary === 'administrative') {
      const uk = tags['name:uk'] ?? tags.name;
      if (uk) districts.push({ name: { uk, en: tags['name:en'] ?? uk }, shape });
    } else if (osmType !== 'node' && tags.building && tags.building !== 'no') {
      const address = buildingAddress(tags);
      objects.push({ type: 'BUILDING', osmType, osmId, address, shape, roadWidth: null });
    } else if (isArea(element)) {
      const address = tags.name ?? null;
      objects.push({ type: 'AREA', osmType, osmId, address, shape, roadWidth: null });
    } else if (element.type === 'way' && tags.highway && ROAD_WIDTH_METRES[tags.highway]) {
      streets.push(element);
    }
  }

  return { districts, objects: [...objects, ...streetSegments(streets)] };
}
