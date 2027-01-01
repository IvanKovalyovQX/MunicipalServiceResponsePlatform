import type { Language } from './city-texts.ts';

export interface LocalizedText {
  readonly uk: string;
  readonly en: string;
}

/** West, south, east, north in WGS 84 degrees. */
export type BoundingBox = [number, number, number, number];

export interface City {
  readonly id: string;
  readonly name: LocalizedText;
  readonly timezone: string;
  readonly defaultLanguage: Language;
  readonly bbox: BoundingBox;
  readonly releaseId: string;
}

export interface District {
  readonly id: string;
  readonly cityId: string;
  readonly name: LocalizedText;
  readonly bbox: BoundingBox;
  readonly releaseId: string;
}

/**
 * What an import writes for every object. Raise it when the import starts to write something new:
 * cities with an older release are then imported again.
 */
export const MAP_DATA_VERSION = 2;

/** Keys are versioned by release, so published archives never change and can be cached forever. */
export function cityTilesKey(cityId: string, releaseId: string): string {
  return `${cityId}/${releaseId}/city.pmtiles`;
}

export function districtTilesKey(cityId: string, releaseId: string, districtId: string): string {
  return `${cityId}/${releaseId}/${districtId}.pmtiles`;
}

export type ObjectType = 'BUILDING' | 'STREET_SEGMENT' | 'AREA';

export interface MapObject {
  readonly id: string;
  readonly cityId: string;
  readonly districtId: string;
  readonly districtName: LocalizedText;
  readonly type: ObjectType;
  readonly status: 'ACTIVE' | 'HIDDEN';
  readonly title: LocalizedText;
  readonly detail: LocalizedText | null;
  readonly bbox: BoundingBox;
}

/** A single object, or a street that stands for all its sections in one district. */
export interface SearchResult extends Omit<MapObject, 'cityId' | 'status'> {
  readonly kind: 'OBJECT' | 'STREET';
  readonly segmentCount: number | null;
}

/** A city as other services see it. `enabled` says nothing about its map. */
export interface KnownCity {
  readonly id: string;
  readonly name: LocalizedText;
  readonly timezone: string;
  readonly enabled: boolean;
  readonly hasMap: boolean;
}

/** Whether residents see it: the rule of the public list. */
export const isPublished = ({ enabled, hasMap }: KnownCity): boolean => enabled && hasMap;

/** It has a map and was never open. Only the platform admin, the catalog and identity-service know it. */
export interface PreparedCity {
  readonly id: string;
  /** Active ones only. */
  readonly districts: readonly { readonly id: string; readonly name: LocalizedText }[];
}
