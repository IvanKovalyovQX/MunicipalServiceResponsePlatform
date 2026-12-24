import { toPosition, type OsmElement, type OsmType, type OsmWay, type Position } from './osm.ts';
import { divideLine, findIntersections, splitAtIntersections } from './street-segments.ts';

export type ObjectType = 'BUILDING' | 'STREET_SEGMENT' | 'AREA';
export type Shape =
  | { readonly type: 'Point'; readonly coordinates: Position }
  | { readonly type: 'MultiLineString'; readonly coordinates: readonly (readonly Position[])[] };

export interface DistrictFeature {
  readonly osmId: number;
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
  /** The parts of a building's address. */
  readonly street?: string;
  readonly houseNumber?: string;
  readonly nameEn?: string;
  readonly oldNames?: readonly string[];
  /** Named streets that meet each end of a street segment. */
  readonly crossings?: readonly (readonly string[])[];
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

type Tags = Readonly<Record<string, string>>;

function buildingAddress(tags: Tags): Pick<ObjectFeature, 'address' | 'street' | 'houseNumber'> {
  const street = tags['addr:street'] ?? tags['addr:place'];
  const houseNumber = tags['addr:housenumber'];
  if (!street || !houseNumber) return { address: null };
  return { address: `${street}, ${houseNumber}`, street, houseNumber };
}

function names(tags: Tags): Pick<ObjectFeature, 'address' | 'nameEn' | 'oldNames'> {
  if (!tags.name) return { address: null };
  const oldNames = [tags.old_name, tags['old_name:uk']]
    .flatMap((value) => value?.split(';') ?? [])
    .map((value) => value.trim())
    .filter((value) => value !== '');
  return { address: tags.name, nameEn: tags['name:en'], oldNames: [...new Set(oldNames)] };
}

/** The first and last node of every part that `splitAtIntersections` returns. */
function partEnds(nodes: readonly number[], intersections: ReadonlySet<number>) {
  const inner = nodes.slice(1, -1).filter((node) => intersections.has(node));
  const cuts = [nodes[0]!, ...inner, nodes.at(-1)!];
  return cuts.slice(1).map((to, i) => [cuts[i]!, to] as const);
}

function streetsByNode(streets: readonly OsmWay[]): Map<number, Set<string>> {
  const result = new Map<number, Set<string>>();
  for (const { nodes, tags = {} } of streets) {
    if (!tags.name) continue;
    for (const node of nodes) result.set(node, (result.get(node) ?? new Set()).add(tags.name));
  }
  return result;
}

function isArea({ type, tags = {} }: OsmElement): boolean {
  if (type === 'node') return tags.highway === 'bus_stop' || tags.railway === 'tram_stop';
  // A linear way with `place=square` or a private garden is not a public area.
  if (tags.access === 'private') return false;
  return AREA_LEISURE.includes(tags.leisure ?? '') || tags.place === 'square';
}

function streetSegments(streets: readonly OsmWay[]): ObjectFeature[] {
  const intersections = findIntersections(streets);
  const namesAt = streetsByNode(streets);
  const segments = new Map<string, ObjectFeature>();
  for (const { id, nodes, geometry, tags = {} } of streets) {
    const roadWidth = ROAD_WIDTH_METRES[tags.highway ?? ''] ?? null;
    const own = names(tags);
    const { address } = own;
    const ends = partEnds(nodes, intersections);
    const crossing = (node: number) => [...(namesAt.get(node) ?? [])].filter((n) => n !== address);
    const parts = splitAtIntersections(nodes, geometry.map(toPosition), intersections);
    for (const [p, part] of parts.entries()) {
      // OSM has streets drawn twice over the same nodes. Only the upper one could be selected.
      const key = [part.join(' '), part.toReversed().join(' ')].sort().join('|');
      divideLine(part).forEach((line, i, lines) => {
        const existing = segments.get(`${key}#${i}`);
        if (existing && (existing.address !== null || address === null)) return;
        segments.set(`${key}#${i}`, {
          type: 'STREET_SEGMENT',
          osmType: 'way',
          osmId: id,
          ...own,
          shape: { type: 'MultiLineString', coordinates: [line] },
          roadWidth,
          // A long street is also cut between intersections, where nothing meets it.
          crossings: [
            i === 0 ? crossing(ends[p]![0]) : [],
            i === lines.length - 1 ? crossing(ends[p]![1]) : [],
          ],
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
      if (uk) districts.push({ osmId, name: { uk, en: tags['name:en'] ?? uk }, shape });
    } else if (osmType !== 'node' && tags.building && tags.building !== 'no') {
      const address = buildingAddress(tags);
      objects.push({ type: 'BUILDING', osmType, osmId, ...address, shape, roadWidth: null });
    } else if (isArea(element)) {
      objects.push({ type: 'AREA', osmType, osmId, ...names(tags), shape, roadWidth: null });
    } else if (element.type === 'way' && tags.highway && ROAD_WIDTH_METRES[tags.highway]) {
      streets.push(element);
    }
  }

  return { districts, objects: [...objects, ...streetSegments(streets)] };
}
