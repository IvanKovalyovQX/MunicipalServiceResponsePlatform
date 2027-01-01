/** Elements as returned by Overpass `out body geom`. */
export type Position = [lon: number, lat: number];
export type OsmType = 'node' | 'way' | 'relation';
type Tags = Readonly<Record<string, string>>;
interface LatLon {
  readonly lat: number;
  readonly lon: number;
}

export interface OsmNode extends LatLon {
  readonly type: 'node';
  readonly id: number;
  readonly tags?: Tags;
}
export interface OsmWay {
  readonly type: 'way';
  readonly id: number;
  readonly tags?: Tags;
  readonly nodes: readonly number[];
  readonly geometry: readonly LatLon[];
}
export interface OsmRelation {
  readonly type: 'relation';
  readonly id: number;
  readonly tags?: Tags;
  readonly members: readonly {
    readonly type: OsmType;
    readonly role: string;
    readonly geometry?: readonly LatLon[];
  }[];
}
export type OsmElement = OsmNode | OsmWay | OsmRelation;

export const toPosition = ({ lon, lat }: LatLon): Position => [lon, lat];

/** Checks the response envelope. Overpass reports timeouts with status 200 and a `remark`. */
export function parseOverpassResponse(text: string): OsmElement[] {
  const parsed: unknown = JSON.parse(text);
  if (typeof parsed !== 'object' || parsed === null || !('elements' in parsed)) {
    throw new Error('Overpass response has no elements');
  }
  if ('remark' in parsed) throw new Error(`Overpass: ${String(parsed.remark)}`);
  if (!Array.isArray(parsed.elements)) throw new Error('Overpass elements is not a list');
  return parsed.elements.filter(isOsmElement);
}

function isOsmElement(value: unknown): value is OsmElement {
  if (typeof value !== 'object' || value === null || !('type' in value) || !('id' in value)) {
    return false;
  }
  if (value.type === 'node') return 'lat' in value && 'lon' in value;
  if (value.type === 'way') {
    if (!('nodes' in value) || !('geometry' in value)) return false;
    const { nodes, geometry } = value;
    return Array.isArray(nodes) && Array.isArray(geometry) && nodes.length === geometry.length;
  }
  return value.type === 'relation' && 'members' in value && Array.isArray(value.members);
}
