import { Controller, Get, Inject, ServiceUnavailableException } from '@nestjs/common';
import type { CatalogReader } from '../application/catalog.ts';
import { AllowCaller } from './access.ts';
import { CATALOG_READER } from './catalog.controller.ts';

@Controller('health')
export class HealthController {
  constructor(@Inject(CATALOG_READER) private readonly catalog: CatalogReader) {}

  @Get('live')
  @AllowCaller('open')
  live() {
    return { status: 'ok' };
  }

  /** DF-03: needs its database and one successful synchronisation, but not geo-service. */
  @Get('ready')
  @AllowCaller('open')
  async ready() {
    if (!(await this.catalog.isReady().catch(() => false))) throw new ServiceUnavailableException();
    return { status: 'ok' };
  }
}
