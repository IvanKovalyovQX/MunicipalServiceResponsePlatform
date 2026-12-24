import { Controller, Get, Inject, ServiceUnavailableException } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import type { Context } from '../application/context.ts';
import { Access } from './access.ts';
import { CONTEXT } from './tokens.ts';

/** Readiness ignores Redis and RabbitMQ: sessions work without them. */
@Controller('health')
export class HealthController {
  constructor(@Inject(CONTEXT) private readonly context: Context) {}

  @Get('live')
  @Access('open')
  live() {
    return { status: 'ok' };
  }

  @Get('ready')
  @Access('open')
  async ready() {
    try {
      await this.context.db.execute(sql`SELECT 1`);
    } catch {
      throw new ServiceUnavailableException();
    }
    return { status: 'ok' };
  }
}
