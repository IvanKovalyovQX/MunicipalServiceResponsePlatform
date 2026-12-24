import { Controller, Get, Inject, ServiceUnavailableException } from '@nestjs/common';
import { MAP_CATALOG, type MapCatalog } from '../application/map-catalog.ts';

@Controller('health')
export class HealthController {
  constructor(@Inject(MAP_CATALOG) private readonly catalog: MapCatalog) {}

  @Get('live')
  live() {
    return { status: 'ok' };
  }

  @Get('ready')
  async ready() {
    try {
      await this.catalog.ping();
    } catch {
      throw new ServiceUnavailableException();
    }
    return { status: 'ok' };
  }
}
