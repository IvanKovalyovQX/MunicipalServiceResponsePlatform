import { correlationMiddleware, ProblemFilter } from '@msrp/service-kit';
import { Module, type INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { CitiesController, TILES_PUBLIC_URL } from './api/cities.controller.ts';
import { HealthController } from './api/health.controller.ts';
import { MAP_CATALOG, type MapCatalog } from './application/map-catalog.ts';

@Module({})
class GeoModule {}

export interface GeoAppOptions {
  readonly catalog: MapCatalog;
  readonly tilesPublicUrl: string;
}

export async function createGeoApp(options: GeoAppOptions): Promise<INestApplication> {
  const app = await NestFactory.create(
    {
      module: GeoModule,
      controllers: [CitiesController, HealthController],
      providers: [
        { provide: MAP_CATALOG, useValue: options.catalog },
        { provide: TILES_PUBLIC_URL, useValue: options.tilesPublicUrl },
      ],
    },
    { logger: ['error', 'warn'] },
  );
  app.use(correlationMiddleware('geo-service'));
  app.useGlobalFilters(new ProblemFilter());
  return app;
}
