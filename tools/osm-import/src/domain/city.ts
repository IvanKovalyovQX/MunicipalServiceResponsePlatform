export interface CityIdentity {
  readonly id: string;
  readonly name: { readonly uk: string; readonly en: string };
  readonly timezone: string;
}

export interface CityConfig extends CityIdentity {
  readonly osmRelationId: number;
  readonly districtAdminLevel: number;
}
