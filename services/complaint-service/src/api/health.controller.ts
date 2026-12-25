import { Controller, Get, Inject, ServiceUnavailableException } from '@nestjs/common';
import type { ComplaintStore } from '../application/complaint-store.ts';
import { Access } from './access.ts';

export const COMPLAINT_STORE = Symbol('COMPLAINT_STORE');

@Controller('health')
export class HealthController {
  constructor(@Inject(COMPLAINT_STORE) private readonly store: ComplaintStore) {}

  @Get('live')
  @Access('open')
  live() {
    return { status: 'ok' };
  }

  /** The database only: without the other services complaints can still be read. */
  @Get('ready')
  @Access('open')
  async ready() {
    if (!(await this.store.isReachable().catch(() => false))) {
      throw new ServiceUnavailableException();
    }
    return { status: 'ok' };
  }
}
