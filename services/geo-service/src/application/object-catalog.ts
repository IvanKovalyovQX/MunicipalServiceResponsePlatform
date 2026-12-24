import type { MapObject, SearchResult } from '../domain/map.ts';
import type { Page, PageRequest } from '../domain/page.ts';
import type { ParsedQuery } from '../domain/search-text.ts';

export interface SearchRequest {
  readonly cityId: string;
  readonly query: Extract<ParsedQuery, { problem: null }>;
  readonly offset: number;
  readonly limit: number;
}
export interface SearchResults {
  readonly items: readonly SearchResult[];
  readonly hasMore: boolean;
}

/** The search did not finish in time, or the city has no search data yet. */
export class SearchUnavailableError extends Error {}

/** Read access to map objects of published cities. Null means that there is no such object or city. */
export interface ObjectCatalog {
  getObject(id: string): Promise<MapObject | null>;
  listSegments(id: string, request: PageRequest): Promise<Page<MapObject> | null>;
  listNearby(id: string): Promise<readonly MapObject[] | null>;
  search(request: SearchRequest): Promise<SearchResults | null>;
}

export const OBJECT_CATALOG = Symbol('ObjectCatalog');
