import type { GeoObject, GeoObjectPage, NearbyObjects, ObjectSearchPage } from '@msrp/contracts';
import { ProblemError } from '@msrp/service-kit';
import { Controller, Get, Inject, Param, Query } from '@nestjs/common';
import {
  OBJECT_CATALOG,
  SearchUnavailableError,
  type ObjectCatalog,
} from '../application/object-catalog.ts';
import type { SearchLimits } from '../domain/search-text.ts';
import { AllowEveryone } from './access.ts';
import { encodeCursor, parsePageRequest, parseUuid } from './pagination.ts';
import { nextSearchCursor, parseLimit, parseSearchRequest } from './search-request.ts';

export const SEARCH_LIMITS_OPTION = Symbol('SEARCH_LIMITS');
const MAX_SEGMENTS = 200;

type RawQuery = Record<string, unknown>;

function found<T>(value: T | null, title = 'Object not found'): T {
  if (value === null) throw new ProblemError(404, 'NOT_FOUND', title);
  return value;
}

@Controller('api/v1/objects')
export class ObjectsController {
  constructor(
    @Inject(OBJECT_CATALOG) private readonly catalog: ObjectCatalog,
    @Inject(SEARCH_LIMITS_OPTION) private readonly limits: SearchLimits,
  ) {}

  /** Before `:id`, which would take `search` for an ID. */
  @Get('search')
  @AllowEveryone()
  async searchObjects(@Query() query: RawQuery): Promise<ObjectSearchPage> {
    const request = parseSearchRequest(query, this.limits);
    try {
      const results = found(await this.catalog.search(request), 'City not found');
      return {
        items: [...results.items],
        nextCursor: nextSearchCursor(request, results.hasMore),
      };
    } catch (error) {
      if (!(error instanceof SearchUnavailableError)) throw error;
      throw new ProblemError(503, 'SERVICE_UNAVAILABLE', 'Search is temporarily unavailable');
    }
  }

  @Get(':id')
  @AllowEveryone()
  async getObject(@Param('id') id: string): Promise<GeoObject> {
    return found(await this.catalog.getObject(parseUuid('id', id)));
  }

  @Get(':id/segments')
  @AllowEveryone()
  async listStreetSegments(
    @Param('id') id: string,
    @Query() { cursor, limit }: RawQuery,
  ): Promise<GeoObjectPage> {
    const { afterId } = parsePageRequest({ cursor });
    const request = { afterId, limit: parseLimit(limit, 50, MAX_SEGMENTS) };
    const page = found(await this.catalog.listSegments(parseUuid('id', id), request));
    return { items: [...page.items], nextCursor: encodeCursor(page.nextAfterId) };
  }

  @Get(':id/nearby')
  @AllowEveryone()
  async listNearbyObjects(@Param('id') id: string): Promise<NearbyObjects> {
    return { items: [...found(await this.catalog.listNearby(parseUuid('id', id)))] };
  }
}
