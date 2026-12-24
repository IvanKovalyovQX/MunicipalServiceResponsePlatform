import { Controller, Get, Inject, ServiceUnavailableException } from '@nestjs/common';
import type { DeliveryStore } from '../application/ports.ts';

export const DELIVERY_STORE = Symbol('DELIVERY_STORE');

@Controller('health')
export class HealthController {
  constructor(@Inject(DELIVERY_STORE) private readonly store: DeliveryStore) {}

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
