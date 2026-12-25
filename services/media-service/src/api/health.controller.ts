import { Controller, Get, Inject, ServiceUnavailableException } from '@nestjs/common';
import type { MediaStore } from '../application/ports.ts';
import { Access } from './access.ts';

export const MEDIA_STORE = Symbol('MEDIA_STORE');

@Controller('health')
export class HealthController {
  constructor(@Inject(MEDIA_STORE) private readonly store: MediaStore) {}

  @Get('live')
  @Access('open')
  live() {
    return { status: 'ok' };
  }

  /** The database only: without storage or the scanner files wait, and everything else works. */
  @Get('ready')
  @Access('open')
  async ready() {
    if (!(await this.store.isReachable().catch(() => false))) {
      throw new ServiceUnavailableException();
    }
    return { status: 'ok' };
  }
}
