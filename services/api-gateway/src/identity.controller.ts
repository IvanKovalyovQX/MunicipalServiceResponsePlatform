import {
  ASSERTION_HEADER,
  CLIENT_IP_HEADER,
  COOKIES,
  CORRELATION_HEADER,
  isUuid,
  ProblemError,
  readCookie,
  SERVICE_TOKEN_HEADER,
} from '@msrp/service-kit';
import { All, Controller, Inject, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { IDENTITY_PATHS, IDENTITY_ROUTES } from './identity-routes.ts';
import { passOn } from './pass-on.ts';
import { SessionGate } from './session.ts';
import type { Upstream } from './upstream.ts';

const PREFIX = '/api/v1';

export interface IdentityOptions {
  readonly upstream: Upstream;
  readonly serviceToken: string;
  readonly allowedOrigins: readonly string[];
  readonly trustedProxyHops: number;
}
export const IDENTITY_OPTIONS = Symbol('IDENTITY_OPTIONS');

@Controller('api/v1')
export class IdentityController {
  private readonly sessions: SessionGate;

  constructor(@Inject(IDENTITY_OPTIONS) private readonly options: IdentityOptions) {
    this.sessions = new SessionGate(options.upstream, options.serviceToken);
  }

  @All(IDENTITY_PATHS)
  async forward(@Req() req: Request, @Res() res: Response): Promise<void> {
    const pattern = (req.route as { path: string }).path.slice(PREFIX.length);
    const access = IDENTITY_ROUTES[`${req.method} ${pattern}`];
    if (!access) throw new ProblemError(404, 'NOT_FOUND', 'Not found');
    // Every parameter is an ID, so nothing like `..%2f` ever becomes part of an upstream path.
    if (!Object.values(req.params).every(isUuid)) {
      throw new ProblemError(400, 'VALIDATION_FAILED', 'Invalid request');
    }

    const correlationId = req.header(CORRELATION_HEADER) ?? '';
    const headers: Record<string, string> = {
      [SERVICE_TOKEN_HEADER]: this.options.serviceToken,
      [CLIENT_IP_HEADER]: req.ip ?? '',
    };
    if (access === 'resident' || access === 'staff') {
      headers[ASSERTION_HEADER] = await this.sessions.assertionFor(
        access,
        req.header('cookie'),
        'identity-service',
        correlationId,
      );
    } else if (access !== 'public') {
      const value = readCookie(req.header('cookie'), COOKIES[access]);
      if (value) headers.cookie = `${COOKIES[access]}=${value}`;
    }

    await passOn(req, res, this.options.upstream, headers);
  }
}
