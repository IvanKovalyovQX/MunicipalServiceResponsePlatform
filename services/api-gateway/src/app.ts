import { correlationMiddleware, ProblemFilter } from '@msrp/service-kit';
import { Module, type INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { GEO_UPSTREAM, GeoController } from './geo.controller.ts';
import { HealthController } from './health.controller.ts';
import type { Upstream } from './upstream.ts';

@Module({})
class GatewayModule {}

export async function createGatewayApp(geo: Upstream): Promise<INestApplication> {
  const app = await NestFactory.create(
    {
      module: GatewayModule,
      controllers: [GeoController, HealthController],
      providers: [{ provide: GEO_UPSTREAM, useValue: geo }],
    },
    { logger: ['error', 'warn'] },
  );
  app.use(correlationMiddleware('api-gateway'));
  app.useGlobalFilters(new ProblemFilter());
  return app;
}
