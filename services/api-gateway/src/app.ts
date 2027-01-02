import { correlationMiddleware, ProblemFilter } from '@msrp/service-kit';
import { Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { NextFunction, Request, Response } from 'express';
import {
  ANALYTICS_OPTIONS,
  AnalyticsController,
  type AnalyticsOptions,
} from './analytics.controller.ts';
import { CatalogAdminController } from './catalog-admin.controller.ts';
import { CATALOG_OPTIONS, CatalogController, type CatalogOptions } from './catalog.controller.ts';
import {
  CITY_ADMIN_OPTIONS,
  CityAdminController,
  type CityAdminOptions,
} from './city-admin.controller.ts';
import {
  COMPLAINT_OPTIONS,
  ComplaintController,
  type ComplaintOptions,
} from './complaint.controller.ts';
import { CsrfGuard } from './csrf.guard.ts';
import { GEO_UPSTREAM, GeoController } from './geo.controller.ts';
import { HealthController } from './health.controller.ts';
import {
  IDENTITY_OPTIONS,
  IdentityController,
  type IdentityOptions,
} from './identity.controller.ts';
import { acceptDrafts } from './large-body.ts';
import { MEDIA_OPTIONS, MediaController, type MediaOptions } from './media.controller.ts';
import { SessionGate } from './session.ts';
import type { ReadUpstream } from './upstream.ts';

@Module({})
class GatewayModule {}

/** Without the other services the gateway serves public map data only. */
export async function createGatewayApp(
  geo: ReadUpstream,
  identity?: IdentityOptions,
  catalog?: CatalogOptions,
  media?: MediaOptions,
  complaints?: ComplaintOptions,
  analytics?: AnalyticsOptions,
  cityAdmin?: CityAdminOptions,
): Promise<NestExpressApplication> {
  const app = await NestFactory.create<NestExpressApplication>(
    {
      module: GatewayModule,
      controllers: [
        GeoController,
        HealthController,
        ...(identity ? [IdentityController] : []),
        ...(catalog ? [CatalogController] : []),
        ...(identity && catalog ? [CatalogAdminController] : []),
        ...(identity && media ? [MediaController] : []),
        ...(identity && complaints ? [ComplaintController] : []),
        ...(identity && analytics ? [AnalyticsController] : []),
        ...(identity && cityAdmin ? [CityAdminController] : []),
      ],
      providers: [
        { provide: GEO_UPSTREAM, useValue: geo },
        ...(identity ? [{ provide: IDENTITY_OPTIONS, useValue: identity }] : []),
        ...(catalog ? [{ provide: CATALOG_OPTIONS, useValue: catalog }] : []),
        ...(media ? [{ provide: MEDIA_OPTIONS, useValue: media }] : []),
        ...(complaints ? [{ provide: COMPLAINT_OPTIONS, useValue: complaints }] : []),
        ...(analytics ? [{ provide: ANALYTICS_OPTIONS, useValue: analytics }] : []),
        ...(cityAdmin ? [{ provide: CITY_ADMIN_OPTIONS, useValue: cityAdmin }] : []),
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
  if (identity && cityAdmin) {
    const sessions = new SessionGate(identity.upstream, identity.serviceToken);
    acceptDrafts(app, sessions, identity.allowedOrigins);
  }
  // Small on purpose: oversized input is refused before any password is hashed.
  app.useBodyParser('json', { limit: '16kb' });
  app.useGlobalGuards(new CsrfGuard(identity?.allowedOrigins ?? []));
  app.useGlobalFilters(new ProblemFilter());
  return app;
}
