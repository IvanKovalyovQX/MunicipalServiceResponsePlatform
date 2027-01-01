import type { CityPage, DistrictPage } from '@msrp/contracts';
import { ProblemError } from '@msrp/service-kit';
import { Controller, Get, Inject, Param, Query } from '@nestjs/common';
import { MAP_CATALOG, type MapCatalog } from '../application/map-catalog.ts';
import { cityTilesKey, districtTilesKey } from '../domain/map.ts';
import { AllowEveryone } from './access.ts';
import { encodeCursor, parsePageRequest, parseUuid } from './pagination.ts';

export const TILES_PUBLIC_URL = Symbol('TILES_PUBLIC_URL');

@Controller('api/v1/cities')
export class CitiesController {
  constructor(
    @Inject(MAP_CATALOG) private readonly catalog: MapCatalog,
    @Inject(TILES_PUBLIC_URL) private readonly tilesUrl: string,
  ) {}

  @Get()
  @AllowEveryone()
  async listCities(@Query() query: Record<string, unknown>): Promise<CityPage> {
    const page = await this.catalog.listCities(parsePageRequest(query));
    return {
      items: page.items.map(({ id, name, timezone, defaultLanguage, bbox, releaseId }) => ({
        id,
        name,
        timezone,
        defaultLanguage,
        bbox,
        tilesUrl: `${this.tilesUrl}/${cityTilesKey(id, releaseId)}`,
      })),
      nextCursor: encodeCursor(page.nextAfterId),
    };
  }

  @Get(':cityId/districts')
  @AllowEveryone()
  async listDistricts(
    @Param('cityId') cityId: string,
    @Query() query: Record<string, unknown>,
  ): Promise<DistrictPage> {
    const page = await this.catalog.listDistricts(
      parseUuid('cityId', cityId),
      parsePageRequest(query),
    );
    if (!page) throw new ProblemError(404, 'NOT_FOUND', 'City not found');
    return {
      items: page.items.map(({ id, name, bbox, releaseId }) => ({
        id,
        cityId,
        name,
        bbox,
        tilesUrl: `${this.tilesUrl}/${districtTilesKey(cityId, releaseId, id)}`,
      })),
      nextCursor: encodeCursor(page.nextAfterId),
    };
  }
}
