import {
  ASSERTION_HEADER,
  CORRELATION_HEADER,
  parseUuid,
  ProblemError,
  SERVICE_TOKEN_HEADER,
} from '@msrp/service-kit';
import { All, Controller, Inject, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { IDENTITY_OPTIONS, type IdentityOptions } from './identity.controller.ts';
import { passOn } from './pass-on.ts';
import { SessionGate } from './session.ts';
import type { Upstream } from './upstream.ts';

/** Every complaint route, listed explicitly. The public ones get nothing about the visitor. */
export const COMPLAINT_ROUTES: Readonly<Record<string, 'resident' | 'staff' | 'public'>> = {
  'GET /objects/:id/complaints': 'public',
  'GET /complaints/:id': 'public',
  'POST /complaints': 'resident',
  'POST /complaints/:id/reopen': 'resident',
  'GET /complaints/:id/subscription': 'resident',
  'PUT /complaints/:id/subscription': 'resident',
  'DELETE /complaints/:id/subscription': 'resident',
  'GET /me/complaints': 'resident',
  'GET /me/complaints/:id': 'resident',
  'GET /me/followed-complaints/:id': 'resident',
  'GET /me/similar-complaints': 'resident',
  'GET /staff/complaints': 'staff',
  // Before the route with an ID, which would take the word for one.
  'GET /staff/complaints/units': 'staff',
  'GET /staff/complaints/:id': 'staff',
  'POST /staff/complaints/:id/take': 'staff',
  'POST /staff/complaints/:id/release': 'staff',
  'POST /staff/complaints/:id/transfer': 'staff',
  'POST /staff/complaints/:id/reject': 'staff',
  'POST /staff/complaints/:id/close': 'staff',
  'POST /staff/complaints/:id/moderation': 'staff',
  'GET /staff/moderation': 'staff',
};
const PATHS = [...new Set(Object.keys(COMPLAINT_ROUTES).map((route) => route.split(' ')[1] ?? ''))];
const PREFIX = '/api/v1';
const KEY = 'idempotency-key';

export interface ComplaintOptions {
  readonly upstream: Upstream;
  readonly serviceToken: string;
}
export const COMPLAINT_OPTIONS = Symbol('COMPLAINT_OPTIONS');

@Controller('api/v1')
export class ComplaintController {
  private readonly sessions: SessionGate;

  constructor(
    @Inject(COMPLAINT_OPTIONS) private readonly options: ComplaintOptions,
    @Inject(IDENTITY_OPTIONS) identity: IdentityOptions,
  ) {
    this.sessions = new SessionGate(identity.upstream, identity.serviceToken);
  }

  @All(PATHS)
  async forward(@Req() req: Request, @Res() res: Response): Promise<void> {
    const pattern = (req.route as { path: string }).path.slice(PREFIX.length);
    const route = `${req.method} ${pattern}`;
    const access = COMPLAINT_ROUTES[route];
    if (!access) throw new ProblemError(404, 'NOT_FOUND', 'Not found');
    // An ID only, so nothing like `..%2f` ever becomes part of an upstream path.
    for (const id of Object.values(req.params)) parseUuid('id', String(id));
    const headers: Record<string, string> = { [SERVICE_TOKEN_HEADER]: this.options.serviceToken };
    if (access !== 'public') {
      headers[ASSERTION_HEADER] = await this.sessions.assertionFor(
        access,
        req.header('cookie'),
        'complaint-service',
        req.header(CORRELATION_HEADER) ?? '',
      );
    }
    // The service checks it, and says what is wrong with a missing one.
    const key = route === 'POST /complaints' ? req.header(KEY) : undefined;
    if (key !== undefined) headers[KEY] = key;
    await passOn(req, res, this.options.upstream, headers);
  }
}
