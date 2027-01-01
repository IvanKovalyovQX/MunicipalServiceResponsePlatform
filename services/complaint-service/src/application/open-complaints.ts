/** What geo-service shows before a new map is published (ADM-04). */
export interface OpenComplaintCounts {
  readonly objects: readonly { readonly objectId: string; readonly count: number }[];
  readonly districts: readonly { readonly districtId: string; readonly count: number }[];
}
export interface OpenComplaintStore {
  /** Nobody has closed or rejected them yet, whatever their moderation. */
  count(cityId: string): Promise<OpenComplaintCounts>;
}
