import type { BoundingBox, GeoObject, ObjectSearchItem } from '@msrp/contracts';

/** The addresses of the map: `/cities/{c}/districts/{d}?street={id}&object={id}&view=report`. */
export interface MapLocation {
  readonly cityId: string;
  readonly districtId: string;
  readonly objectId?: string | null;
  /** Any section of the street that is being viewed. */
  readonly streetId?: string | null;
  /** Instead of the object itself, the form of a complaint about it. */
  readonly isReport?: boolean;
}

const UUID = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;
/** Anything else in an address cannot be an object, so there is no need to ask for it. */
export const isObjectId = (value: string | null): value is string =>
  value !== null && UUID.test(value);

/** Links may be copied with capital letters, but the map and the server know small ones. */
export const idFrom = (query: URLSearchParams, name: 'object' | 'street'): string | null =>
  query.get(name)?.toLowerCase() ?? null;

export function mapPath(location: MapLocation): string {
  const { cityId, districtId, objectId, streetId, isReport } = location;
  const query = new URLSearchParams();
  if (streetId) query.set('street', streetId);
  if (objectId) query.set('object', objectId);
  if (objectId && isReport) query.set('view', 'report');
  const search = query.size > 0 ? `?${query}` : '';
  return `/cities/${encodeURIComponent(cityId)}/districts/${encodeURIComponent(districtId)}${search}`;
}

type Placed = Pick<GeoObject, 'id' | 'cityId' | 'districtId'>;

/** The address of another object. The street stays in view only in its own district. */
export const objectPath = (from: MapLocation, { id, cityId, districtId }: Placed): string =>
  mapPath({
    cityId,
    districtId,
    objectId: id,
    streetId: districtId === from.districtId ? from.streetId : null,
    isReport: from.isReport,
  });

/** The correct address of an object that is not in the district of this one, otherwise null. */
export function correctedPath(from: MapLocation, object: Placed): string | null {
  if (object.cityId === from.cityId && object.districtId === from.districtId) return null;
  return objectPath(from, object);
}

/** What choosing a search result opens. A street with one section has nothing to choose from. */
export function resultPath(
  cityId: string,
  { kind, id, districtId, segmentCount }: ObjectSearchItem,
): string {
  const isStreet = kind === 'STREET' && segmentCount !== 1;
  return mapPath({ cityId, districtId, ...(isStreet ? { streetId: id } : { objectId: id }) });
}

/** The smallest box around all the given ones. */
export function unionBox(boxes: readonly BoundingBox[]): BoundingBox | null {
  const [first, ...rest] = boxes;
  if (!first) return null;
  return rest.reduce<BoundingBox>(
    (a, b) => [
      Math.min(a[0], b[0]),
      Math.min(a[1], b[1]),
      Math.max(a[2], b[2]),
      Math.max(a[3], b[3]),
    ],
    first,
  );
}

/** What the page remembers about how a window was opened. It is kept in the browser history. */
export interface WindowOrigin {
  /** The previous entry of the history is the same page without the window. */
  readonly closesWithBack?: boolean;
  /** The map in which the object was clicked, so it is already in sight there. */
  readonly clickedIn?: number;
  /** The number of the complaint that has just been sent about this object. */
  readonly submitted?: number;
}

export function windowOrigin(state: unknown): WindowOrigin {
  if (typeof state !== 'object' || state === null) return {};
  const { closesWithBack, clickedIn, submitted } = state as Record<string, unknown>;
  return {
    closesWithBack: closesWithBack === true,
    ...(typeof clickedIn === 'number' ? { clickedIn } : {}),
    ...(typeof submitted === 'number' ? { submitted } : {}),
  };
}
