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

/** Every media route, listed explicitly: its internal routes are not reachable from outside. */
export const MEDIA_ROUTES: Readonly<Record<string, 'resident' | 'staff'>> = {
  'GET /media': 'resident',
  'POST /media/uploads': 'resident',
  'POST /media/:id/complete': 'resident',
  'GET /media/:id': 'resident',
  'DELETE /media/:id': 'resident',
  'GET /staff/media': 'staff',
  'POST /staff/media/uploads': 'staff',
  'POST /staff/media/:id/complete': 'staff',
  'GET /staff/media/:id': 'staff',
  'DELETE /staff/media/:id': 'staff',
};
const PATHS = [...new Set(Object.keys(MEDIA_ROUTES).map((route) => route.split(' ')[1] ?? ''))];
const PREFIX = '/api/v1';

export interface MediaOptions {
  readonly upstream: Upstream;
  readonly serviceToken: string;
}
export const MEDIA_OPTIONS = Symbol('MEDIA_OPTIONS');

/** Only descriptions of files pass here. The files go straight to storage. */
@Controller('api/v1')
export class MediaController {
  private readonly sessions: SessionGate;

  constructor(
    @Inject(MEDIA_OPTIONS) private readonly options: MediaOptions,
    @Inject(IDENTITY_OPTIONS) identity: IdentityOptions,
  ) {
    this.sessions = new SessionGate(identity.upstream, identity.serviceToken);
  }

  @All(PATHS)
  async forward(@Req() req: Request, @Res() res: Response): Promise<void> {
    const pattern = (req.route as { path: string }).path.slice(PREFIX.length);
    const access = MEDIA_ROUTES[`${req.method} ${pattern}`];
    if (!access) throw new ProblemError(404, 'NOT_FOUND', 'Not found');
    // An ID only, so nothing like `..%2f` ever becomes part of an upstream path.
    for (const id of Object.values(req.params)) parseUuid('id', String(id));
    const assertion = await this.sessions.assertionFor(
      access,
      req.header('cookie'),
      'media-service',
      req.header(CORRELATION_HEADER) ?? '',
    );
    await passOn(req, res, this.options.upstream, {
      [SERVICE_TOKEN_HEADER]: this.options.serviceToken,
      [ASSERTION_HEADER]: assertion,
    });
  }
}
