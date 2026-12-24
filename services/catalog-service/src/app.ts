import { correlationMiddleware, ProblemFilter } from '@msrp/service-kit';
import { Module, type INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { CallerGuard, type CallerTokens } from './api/access.ts';
import { CATALOG_READER, CatalogController } from './api/catalog.controller.ts';
import { HealthController } from './api/health.controller.ts';
import type { CatalogReader } from './application/catalog.ts';

@Module({})
class CatalogModule {}

export interface CatalogAppOptions {
  readonly reader: CatalogReader;
  readonly tokens: CallerTokens;
}

export async function createCatalogApp(options: CatalogAppOptions): Promise<INestApplication> {
  const app = await NestFactory.create(
    {
      module: CatalogModule,
      controllers: [CatalogController, HealthController],
      providers: [{ provide: CATALOG_READER, useValue: options.reader }],
    },
    { logger: ['error', 'warn'] },
  );
  app.use(correlationMiddleware('catalog-service'));
  app.useGlobalGuards(new CallerGuard(options.tokens));
  app.useGlobalFilters(new ProblemFilter());
  return app;
}
