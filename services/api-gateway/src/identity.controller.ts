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

    // An empty body with a JSON content type is parsed as `{}`, but a GET cannot carry one.
    const body = req.method === 'GET' ? undefined : (req.body as unknown);
    if (body !== undefined) headers['content-type'] = 'application/json';
    const queryStart = req.originalUrl.indexOf('?');
    const response = await this.options.upstream.send({
      method: req.method,
      path: req.path,
      query: queryStart === -1 ? '' : req.originalUrl.slice(queryStart),
      correlationId,
      headers,
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });

    res.status(response.status).setHeader('Cache-Control', 'no-store');
    for (const [name, value] of Object.entries(response.headers ?? {})) {
      if (name !== 'cache-control') res.setHeader(name, value);
    }
    if (response.setCookie) res.setHeader('Set-Cookie', [...response.setCookie]);
    if (response.body === '') res.end();
    else res.type(response.contentType).send(response.body);
  }
}
