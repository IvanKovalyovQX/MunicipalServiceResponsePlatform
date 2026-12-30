import { ASSERTION_HEADER, CORRELATION_HEADER, SERVICE_TOKEN_HEADER } from '@msrp/service-kit';
import { Controller, Get, Inject, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { IDENTITY_OPTIONS, type IdentityOptions } from './identity.controller.ts';
import { passOn } from './pass-on.ts';
import { SessionGate } from './session.ts';
import type { Upstream } from './upstream.ts';

const SUMMARY = '/staff/analytics/summary';
/** Every route of analytics-service, all for staff. */
export const ANALYTICS_ROUTES: readonly string[] = [`GET ${SUMMARY}`];

export interface AnalyticsOptions {
  readonly upstream: Upstream;
  readonly serviceToken: string;
}
export const ANALYTICS_OPTIONS = Symbol('ANALYTICS_OPTIONS');

@Controller('api/v1')
export class AnalyticsController {
  private readonly sessions: SessionGate;

  constructor(
    @Inject(ANALYTICS_OPTIONS) private readonly options: AnalyticsOptions,
    @Inject(IDENTITY_OPTIONS) identity: IdentityOptions,
  ) {
    this.sessions = new SessionGate(identity.upstream, identity.serviceToken);
  }

  @Get(SUMMARY)
  async summary(@Req() req: Request, @Res() res: Response): Promise<void> {
    const assertion = await this.sessions.assertionFor(
      'staff',
      req.header('cookie'),
      'analytics-service',
      req.header(CORRELATION_HEADER) ?? '',
    );
    await passOn(req, res, this.options.upstream, {
      [SERVICE_TOKEN_HEADER]: this.options.serviceToken,
      [ASSERTION_HEADER]: assertion,
    });
  }
}
