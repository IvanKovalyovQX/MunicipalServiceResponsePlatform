import type { KeyObject } from 'node:crypto';
import { correlationMiddleware, ProblemFilter } from '@msrp/service-kit';
import { Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AccessGuard } from './api/access.ts';
import { GoogleController } from './api/google.controller.ts';
import { HealthController } from './api/health.controller.ts';
import { InternalController } from './api/internal.controller.ts';
import { ResidentController } from './api/resident.controller.ts';
import { StaffAdminController } from './api/staff-admin.controller.ts';
import { StaffAuthController } from './api/staff-auth.controller.ts';
import { ASSERTION_PRIVATE_KEY, CONTEXT } from './api/tokens.ts';
import type { Context } from './application/context.ts';

@Module({})
class IdentityModule {}

export interface IdentityAppOptions {
  readonly context: Context;
  readonly gatewayToken: string;
  readonly notificationToken: string;
  readonly complaintToken: string;
  readonly assertionPrivateKey: KeyObject;
  readonly assertionPublicKey: KeyObject;
}

export async function createIdentityApp(
  options: IdentityAppOptions,
): Promise<NestExpressApplication> {
  const { context, gatewayToken, notificationToken, complaintToken } = options;
  const app = await NestFactory.create<NestExpressApplication>(
    {
      module: IdentityModule,
      controllers: [
        ResidentController,
        GoogleController,
        StaffAuthController,
        StaffAdminController,
        InternalController,
        HealthController,
      ],
      providers: [
        { provide: CONTEXT, useValue: context },
        { provide: ASSERTION_PRIVATE_KEY, useValue: options.assertionPrivateKey },
      ],
    },
    { logger: ['error', 'warn'], bodyParser: false },
  );
  app.disable('x-powered-by');
  app.use(correlationMiddleware('identity-service'));
  app.useBodyParser('json', { limit: '16kb' });
  const assertionKey = options.assertionPublicKey;
  const { clock } = context;
  const tokens = { gatewayToken, notificationToken, complaintToken };
  app.useGlobalGuards(new AccessGuard({ ...tokens, assertionKey, clock }));
  app.useGlobalFilters(new ProblemFilter());
  return app;
}
