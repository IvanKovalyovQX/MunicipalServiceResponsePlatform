import { correlationMiddleware, ProblemFilter } from '@msrp/service-kit';
import { Module, type INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { CallerGuard, type AccessOptions } from './api/access.ts';
import { AdminController, CATEGORY_ADMIN } from './api/admin.controller.ts';
import { CATALOG_READER, CatalogController } from './api/catalog.controller.ts';
import { DEPARTMENT_ADMIN, DepartmentAdminController } from './api/department-admin.controller.ts';
import { HealthController } from './api/health.controller.ts';
import { REASON_ADMIN, ReasonAdminController } from './api/reason-admin.controller.ts';
import { ROUTE_ADMIN, RouteAdminController } from './api/route-admin.controller.ts';
import { SETTINGS_ADMIN, SettingsAdminController } from './api/settings-admin.controller.ts';
import { THRESHOLD_ADMIN, ThresholdAdminController } from './api/threshold-admin.controller.ts';
import type { CatalogReader } from './application/catalog.ts';
import type { CategoryAdmin } from './application/category-admin.ts';
import type { DepartmentAdmin } from './application/department-admin.ts';
import type { ReasonAdmin } from './application/reason-admin.ts';
import type { RouteAdmin } from './application/route-admin.ts';
import type { SettingsAdmin } from './application/settings-admin.ts';
import type { ThresholdAdmin } from './application/threshold-admin.ts';

@Module({})
class CatalogModule {}

export interface CatalogAppOptions {
  readonly reader: CatalogReader;
  readonly admin: CategoryAdmin;
  readonly departments: DepartmentAdmin;
  readonly routes: RouteAdmin;
  readonly settings: SettingsAdmin;
  readonly reasons: ReasonAdmin;
  readonly thresholds: ThresholdAdmin;
  readonly access: AccessOptions;
}

export async function createCatalogApp(options: CatalogAppOptions): Promise<INestApplication> {
  const app = await NestFactory.create(
    {
      module: CatalogModule,
      controllers: [
        CatalogController,
        AdminController,
        DepartmentAdminController,
        RouteAdminController,
        SettingsAdminController,
        ReasonAdminController,
        ThresholdAdminController,
        HealthController,
      ],
      providers: [
        { provide: CATALOG_READER, useValue: options.reader },
        { provide: CATEGORY_ADMIN, useValue: options.admin },
        { provide: DEPARTMENT_ADMIN, useValue: options.departments },
        { provide: ROUTE_ADMIN, useValue: options.routes },
        { provide: SETTINGS_ADMIN, useValue: options.settings },
        { provide: REASON_ADMIN, useValue: options.reasons },
        { provide: THRESHOLD_ADMIN, useValue: options.thresholds },
      ],
    },
    { logger: ['error', 'warn'] },
  );
  app.use(correlationMiddleware('catalog-service'));
  app.useGlobalGuards(new CallerGuard(options.access));
  app.useGlobalFilters(new ProblemFilter());
  return app;
}
