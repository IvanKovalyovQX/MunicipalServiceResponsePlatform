import { correlationMiddleware, ProblemFilter } from '@msrp/service-kit';
import { Module, type INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { CallerGuard, type AccessOptions } from './api/access.ts';
import { AdminController, CATEGORY_ADMIN } from './api/admin.controller.ts';
import { CATALOG_READER, CatalogController } from './api/catalog.controller.ts';
import { HealthController } from './api/health.controller.ts';
import type { CatalogReader } from './application/catalog.ts';
import type { CategoryAdmin } from './application/category-admin.ts';

@Module({})
class CatalogModule {}

export interface CatalogAppOptions {
  readonly reader: CatalogReader;
  readonly admin: CategoryAdmin;
  readonly access: AccessOptions;
}

export async function createCatalogApp(options: CatalogAppOptions): Promise<INestApplication> {
  const app = await NestFactory.create(
    {
      module: CatalogModule,
      controllers: [CatalogController, AdminController, HealthController],
      providers: [
        { provide: CATALOG_READER, useValue: options.reader },
        { provide: CATEGORY_ADMIN, useValue: options.admin },
      ],
    },
    { logger: ['error', 'warn'] },
  );
  app.use(correlationMiddleware('catalog-service'));
  app.useGlobalGuards(new CallerGuard(options.access));
  app.useGlobalFilters(new ProblemFilter());
  return app;
}
