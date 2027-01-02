import type { LocalizedText } from '../domain/map.ts';
import type { JobFailure } from '../domain/boundary-publication.ts';
import type { OsmElement, Tags } from './domain/osm.ts';

/** Ends an update. It carries a code only: nothing that the source wrote may reach a log. */
export class UpdateFailure extends Error {
  constructor(
    readonly code: JobFailure,
    readonly districts: readonly LocalizedText[] = [],
  ) {
    super(code);
  }
}

/** The limit of OpenStreetMap itself. */
const MAX_TEXT = 255;
export const MAX_DISTRICTS = 100;

const isId = (value: unknown) => Number.isSafeInteger(value) && Number(value) > 0;
const isText = (value: unknown) =>
  typeof value === 'string' && (value.length <= MAX_TEXT || [...value].length <= MAX_TEXT);
const isWithin = (value: unknown, limit: number) =>
  typeof value === 'number' && Number.isFinite(value) && Math.abs(value) <= limit;
const isPlace = (value: unknown) => {
  if (typeof value !== 'object' || value === null) return false;
  const { lat, lon } = value as { lat?: unknown; lon?: unknown };
  return isWithin(lat, 90) && isWithin(lon, 180);
};

function hasTexts(tags: unknown): tags is Tags | undefined {
  if (tags === undefined) return true;
  if (typeof tags !== 'object' || tags === null) return false;
  return Object.entries(tags).every(([key, value]) => isText(key) && isText(value));
}

function isUsable(element: OsmElement): boolean {
  if (!isId(element.id) || !hasTexts(element.tags)) return false;
  if (element.type === 'node') return isPlace(element);
  if (element.type === 'way') {
    return element.nodes.every(isId) && element.geometry.every(isPlace);
  }
  return (element.members as readonly unknown[]).every((member) => {
    if (typeof member !== 'object' || member === null) return false;
    const { geometry } = member as { geometry?: unknown };
    return geometry === undefined || (Array.isArray(geometry) && geometry.every(isPlace));
  });
}

/** The same for the tags of the boundary, which come without anything else. */
export function checkTags(tags: unknown): Tags {
  if (!hasTexts(tags)) throw new UpdateFailure('SOURCE_INVALID');
  return tags ?? {};
}

/** Values from outside, before anything uses them. One wrong value refuses all of the data. */
export function checkSource(elements: readonly OsmElement[]): void {
  if (!elements.every(isUsable)) throw new UpdateFailure('SOURCE_INVALID');
}
