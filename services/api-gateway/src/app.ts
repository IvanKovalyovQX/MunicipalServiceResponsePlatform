import { correlationMiddleware, ProblemFilter } from '@msrp/service-kit';
import { Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { NextFunction, Request, Response } from 'express';
import { CATALOG_OPTIONS, CatalogController, type CatalogOptions } from './catalog.controller.ts';
import { CsrfGuard } from './csrf.guard.ts';
import { GEO_UPSTREAM, GeoController } from './geo.controller.ts';
import { HealthController } from './health.controller.ts';
import {
  IDENTITY_OPTIONS,
  IdentityController,
  type IdentityOptions,
} from './identity.controller.ts';
import type { ReadUpstream } from './upstream.ts';

@Module({})
class GatewayModule {}

/** Without `identity` and `catalog` the gateway serves public map data only. */
export async function createGatewayApp(
  geo: ReadUpstream,
  identity?: IdentityOptions,
  catalog?: CatalogOptions,
): Promise<NestExpressApplication> {
  const app = await NestFactory.create<NestExpressApplication>(
    {
      module: GatewayModule,
      controllers: [
        GeoController,
        HealthController,
        ...(identity ? [IdentityController] : []),
        ...(catalog ? [CatalogController] : []),
      ],
      providers: [
        { provide: GEO_UPSTREAM, useValue: geo },
        ...(identity ? [{ provide: IDENTITY_OPTIONS, useValue: identity }] : []),
        ...(catalog ? [{ provide: CATALOG_OPTIONS, useValue: catalog }] : []),
      ],
    },
    { logger: ['error', 'warn'], bodyParser: false },
  );
  app.disable('x-powered-by');
  app.set('trust proxy', identity?.trustedProxyHops ?? 0);
  app.use(correlationMiddleware('api-gateway'));
  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    next();
  });
  // Small on purpose: oversized input is refused before any password is hashed.
  app.useBodyParser('json', { limit: '16kb' });
  app.useGlobalGuards(new CsrfGuard(identity?.allowedOrigins ?? []));
  app.useGlobalFilters(new ProblemFilter());
  return app;
}
