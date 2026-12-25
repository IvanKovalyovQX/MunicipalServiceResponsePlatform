import { correlationMiddleware, ProblemFilter } from '@msrp/service-kit';
import { Module, type INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AccessGuard, type AccessOptions } from './api/access.ts';
import { HealthController, MEDIA_STORE } from './api/health.controller.ts';
import { COMPLAINT_FILES, InternalMediaController } from './api/internal.controller.ts';
import { MediaController, StaffMediaController, UPLOADS } from './api/media.controller.ts';
import type { ComplaintFiles } from './application/complaint-files.ts';
import type { MediaStore } from './application/ports.ts';
import type { Uploads } from './application/uploads.ts';

@Module({})
class MediaModule {}

export interface MediaAppOptions {
  readonly uploads: Uploads;
  readonly files: ComplaintFiles;
  readonly store: MediaStore;
  readonly access: AccessOptions;
}

export async function createMediaApp(options: MediaAppOptions): Promise<INestApplication> {
  const app = await NestFactory.create(
    {
      module: MediaModule,
      controllers: [
        MediaController,
        StaffMediaController,
        InternalMediaController,
        HealthController,
      ],
      providers: [
        { provide: UPLOADS, useValue: options.uploads },
        { provide: COMPLAINT_FILES, useValue: options.files },
        { provide: MEDIA_STORE, useValue: options.store },
      ],
    },
    { logger: ['error', 'warn'] },
  );
  app.use(correlationMiddleware('media-service'));
  app.useGlobalGuards(new AccessGuard(options.access));
  app.useGlobalFilters(new ProblemFilter());
  return app;
}
