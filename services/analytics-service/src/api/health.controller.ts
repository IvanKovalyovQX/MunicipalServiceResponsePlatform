import { Controller, Get, Inject, ServiceUnavailableException } from '@nestjs/common';
import type { FactStore } from '../application/ports.ts';

export const FACT_STORE = Symbol('FACT_STORE');

@Controller('health')
export class HealthController {
  constructor(@Inject(FACT_STORE) private readonly store: FactStore) {}

  @Get('live')
  live() {
    return { status: 'ok' };
  }

  @Get('ready')
  async ready() {
    try {
      await this.store.ping();
    } catch {
      throw new ServiceUnavailableException();
    }
    return { status: 'ok' };
  }
}
