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

/** Keys are versioned by release, so published archives never change and can be cached forever. */
export function cityTilesKey(cityId: string, releaseId: string): string {
  return `${cityId}/${releaseId}/city.pmtiles`;
}

export function districtTilesKey(cityId: string, releaseId: string, districtId: string): string {
  return `${cityId}/${releaseId}/${districtId}.pmtiles`;
}
