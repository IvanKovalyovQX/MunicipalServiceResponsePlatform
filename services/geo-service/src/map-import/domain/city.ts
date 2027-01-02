export interface CityIdentity {
  readonly id: string;
  readonly name: { readonly uk: string; readonly en: string };
  readonly timezone: string;
}

/** A district whose borders an admin edited, by its exterior rings of longitude and latitude. */
export interface KeptBorder {
  readonly districtId: string;
  readonly name: { readonly uk: string; readonly en: string };
  readonly rings: readonly (readonly (readonly [number, number])[])[];
}

/** Where the data of a city comes from. */
export interface CitySource {
  readonly osmRelationId: number;
  readonly districtAdminLevel: number;
  /** Their buildings are asked for besides, because OSM may have dropped or shrunk the district. */
  readonly keptBorders?: readonly KeptBorder[];
}

export interface CityConfig extends CityIdentity, CitySource {}
