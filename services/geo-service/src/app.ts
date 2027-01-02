import { correlationMiddleware, ProblemFilter } from '@msrp/service-kit';
import { Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { CallerGuard, type AccessOptions } from './api/access.ts';
import {
  BOUNDARY_CHANGES,
  BOUNDARY_DRAFTS,
  BOUNDARY_PUBLICATIONS,
  BoundaryDraftController,
} from './api/boundary-draft.controller.ts';
import { CitiesController, TILES_PUBLIC_URL } from './api/cities.controller.ts';
import { CITY_ADMIN, CityAdminController } from './api/city-admin.controller.ts';
import { HealthController } from './api/health.controller.ts';
import { InternalCitiesController } from './api/internal-cities.controller.ts';
import { acceptBodies } from './api/large-body.ts';
import { MAP_EFFECTS, MAP_UPDATES, MapUpdateController } from './api/map-update.controller.ts';
import { ObjectsController, SEARCH_LIMITS_OPTION } from './api/objects.controller.ts';
import type { BoundaryChanges } from './application/boundary-changes.ts';
import type { BoundaryDrafts } from './application/boundary-draft.ts';
import type { BoundaryPublications } from './application/boundary-publications.ts';
import type { DistrictFollowing } from './application/district-following.ts';
import { DISTRICT_FOLLOWING, DistrictFollowController } from './api/district-follow.controller.ts';
import type { CityAdmin } from './application/city-admin.ts';
import { MAP_CATALOG, type MapCatalog } from './application/map-catalog.ts';
import type { MapEffects } from './application/map-effects.ts';
import type { MapUpdates } from './application/map-update.ts';
import { OBJECT_CATALOG, type ObjectCatalog } from './application/object-catalog.ts';
import { SEARCH_LIMITS, type SearchLimits } from './domain/search-text.ts';

@Module({})
class GeoModule {}

export interface GeoAppOptions {
  readonly catalog: MapCatalog;
  readonly objects: ObjectCatalog;
  readonly searchLimits?: SearchLimits;
  readonly tilesPublicUrl: string;
  readonly cities: CityAdmin;
  readonly mapUpdates: MapUpdates;
  readonly mapEffects: MapEffects;
  readonly boundaryDrafts: BoundaryDrafts;
  readonly boundaryChanges: BoundaryChanges;
  readonly boundaryPublications: BoundaryPublications;
  readonly districtFollowing: DistrictFollowing;
  readonly access: AccessOptions;
}

export async function createGeoApp(options: GeoAppOptions): Promise<NestExpressApplication> {
  const app = await NestFactory.create<NestExpressApplication>(
    {
      module: GeoModule,
      controllers: [
        ...[CitiesController, ObjectsController, CityAdminController, InternalCitiesController],
        ...[
          MapUpdateController,
          BoundaryDraftController,
          DistrictFollowController,
          HealthController,
        ],
      ],
      providers: [
        { provide: MAP_CATALOG, useValue: options.catalog },
        { provide: OBJECT_CATALOG, useValue: options.objects },
        { provide: SEARCH_LIMITS_OPTION, useValue: options.searchLimits ?? SEARCH_LIMITS },
        { provide: TILES_PUBLIC_URL, useValue: options.tilesPublicUrl },
        { provide: CITY_ADMIN, useValue: options.cities },
        { provide: MAP_UPDATES, useValue: options.mapUpdates },
        { provide: MAP_EFFECTS, useValue: options.mapEffects },
        { provide: BOUNDARY_DRAFTS, useValue: options.boundaryDrafts },
        { provide: BOUNDARY_CHANGES, useValue: options.boundaryChanges },
        { provide: BOUNDARY_PUBLICATIONS, useValue: options.boundaryPublications },
        { provide: DISTRICT_FOLLOWING, useValue: options.districtFollowing },
      ],
    },
    { logger: ['error', 'warn'] },
  );
  app.use(correlationMiddleware('geo-service'));
  acceptBodies(app, options.access);
  app.useGlobalGuards(new CallerGuard(options.access));
  app.useGlobalFilters(new ProblemFilter());
  return app;
}
