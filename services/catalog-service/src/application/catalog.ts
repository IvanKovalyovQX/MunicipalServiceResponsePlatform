import type { Category, CityLimits, LocalizedText, RejectionReason, Unit } from '@msrp/contracts';
import type {
  CityFilters,
  CityStructure,
  CityUnit,
  FileLimits,
  SubmissionRules,
} from '@msrp/contracts/internal';
import type { PreparedCity, PublishedDistrict } from '../domain/published.ts';

export interface PageRequest {
  readonly afterId: string | null;
  readonly limit: number;
}

/**
 * `UNKNOWN_CITY`: no such city, or this reader may not see it. `NOT_READY`: nothing is known about
 * it yet. `UNKNOWN_CURSOR`: the page to continue from does not exist.
 */
export type Refusal = 'UNKNOWN_CITY' | 'NOT_READY' | 'UNKNOWN_CURSOR';

/** Reads the catalog from its own database only: no request waits for geo-service. */
export interface CatalogReader {
  isReady(): Promise<boolean>;
  /** Active units, one more than `limit` when more follow. */
  activeUnits(cityId: string, page: PageRequest): Promise<Unit[] | Refusal>;
  categories(cityId: string, page: PageRequest): Promise<Category[] | Refusal>;
  /**
   * Every unit, also of a city that is no longer published. `ROLES` is for the service that gives
   * roles: it also has a city that waits to be opened, with units as active as in an open one.
   */
  allUnits(cityId: string, audience: 'ROLES' | 'SERVICES'): Promise<CityUnit[] | Refusal>;
  /** Hidden districts and deleted departments too, of one moment. Also of a disabled city. */
  structure(cityId: string): Promise<CityStructure | Refusal>;
  /** By what staff filter complaints, also in a disabled city, where they go on working. */
  filters(cityId: string): Promise<CityFilters | Refusal>;
  /** Also of a disabled city. `NOT_READY` when a setting is missing: there is no built-in value. */
  fileLimits(cityId: string): Promise<FileLimits | Refusal>;
  /** What residents are told about a published city, with the sizes that really apply. */
  cityLimits(cityId: string): Promise<CityLimits | Refusal>;
  /** What staff can choose, also in a disabled city, where they go on working. */
  rejectionReasons(cityId: string): Promise<RejectionReason[] | Refusal>;
  /** Everything that a new complaint of this category in this district depends on. */
  submissionRules(
    cityId: string,
    categoryId: string,
    districtId: string,
  ): Promise<SubmissionRules | Refusal>;
}

/** Complete lists of what geo-service publishes. Throws `IncompleteReadError` otherwise. */
export interface PublishedCities {
  cityIds(): Promise<string[]>;
  districts(cityId: string): Promise<PublishedDistrict[]>;
  /** Those that have a map and were never open. */
  preparedCities(): Promise<PreparedCity[]>;
}

export interface CatalogWriter {
  applyCityList(cityIds: readonly string[]): Promise<void>;
  /**
   * All or nothing: districts, units and, once, the initial data of the city. It is open from
   * here on, for every reader at the same moment.
   */
  applyCity(cityId: string, districts: readonly PublishedDistrict[], now: Date): Promise<void>;
  /** The same for a city that was never open. Only the panel sees it. */
  applyPreparedCity(city: PreparedCity, now: Date): Promise<void>;
  /** Every other city is no longer waiting to be opened. */
  keepPrepared(cityIds: readonly string[]): Promise<void>;
  markSynced(now: Date): Promise<void>;
}

export interface WriterLock {
  /** Runs `work` unless another instance is synchronising. False when it was skipped. */
  exclusively(work: (writer: CatalogWriter) => Promise<void>): Promise<boolean>;
}

export const unitName = (department: LocalizedText, district: LocalizedText): LocalizedText => ({
  uk: `${department.uk}, ${district.uk}`,
  en: `${department.en}, ${district.en}`,
});
