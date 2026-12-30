import { correlationMiddleware, ProblemFilter } from '@msrp/service-kit';
import { Module, type INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AccessGuard, type AccessOptions } from './api/access.ts';
import { FACT_STORE, HealthController } from './api/health.controller.ts';
import { SUMMARIES, SummaryController } from './api/summary.controller.ts';
import type { FactStore } from './application/ports.ts';
import type { Summaries } from './application/summary.ts';

@Module({})
class AnalyticsModule {}

export interface AnalyticsAppOptions {
  readonly store: Pick<FactStore, 'ping'>;
  readonly summaries: Pick<Summaries, 'read'>;
  readonly access: AccessOptions;
}

export async function createAnalyticsApp(options: AnalyticsAppOptions): Promise<INestApplication> {
  const app = await NestFactory.create(
    {
      module: AnalyticsModule,
      controllers: [HealthController, SummaryController],
      providers: [
        { provide: FACT_STORE, useValue: options.store },
        { provide: SUMMARIES, useValue: options.summaries },
      ],
    },
    { logger: ['error', 'warn'] },
  );
  app.use(correlationMiddleware('analytics-service'));
  app.useGlobalGuards(new AccessGuard(options.access));
  app.useGlobalFilters(new ProblemFilter());
  return app;
}
