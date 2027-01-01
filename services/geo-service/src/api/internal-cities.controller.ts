import type { Cities, PreparedCities } from '@msrp/contracts/internal';
import { Controller, Get, Inject } from '@nestjs/common';
import { MAP_CATALOG, type MapCatalog } from '../application/map-catalog.ts';
import { isPublished } from '../domain/map.ts';
import { AllowCaller } from './access.ts';

@Controller('internal')
export class InternalCitiesController {
  constructor(@Inject(MAP_CATALOG) private readonly catalog: MapCatalog) {}

  @Get('cities')
  @AllowCaller('analytics', 'identity', 'complaint')
  async allCities(): Promise<Cities> {
    const cities = await this.catalog.allCities();
    return {
      items: cities.map((city) => {
        const { id, name, timezone, enabled } = city;
        return { id, name, timezone, enabled, published: isPublished(city) };
      }),
    };
  }

  @Get('prepared-cities')
  @AllowCaller('catalog', 'identity')
  async preparedCities(): Promise<PreparedCities> {
    const cities = await this.catalog.preparedCities();
    return {
      items: cities.map(({ id, districts }) => ({
        id,
        districts: districts.map(({ id: districtId, name }) => ({ id: districtId, name })),
      })),
    };
  }
}
