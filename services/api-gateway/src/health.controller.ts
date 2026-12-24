import { Controller, Get } from '@nestjs/common';

/** Readiness ignores upstreams: one failed service must not take the whole gateway down. */
@Controller('health')
export class HealthController {
  @Get(['live', 'ready'])
  health() {
    return { status: 'ok' };
  }
}
