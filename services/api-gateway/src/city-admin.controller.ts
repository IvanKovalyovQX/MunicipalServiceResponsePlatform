import {
  ASSERTION_HEADER,
  CORRELATION_HEADER,
  parseUuid,
  SERVICE_TOKEN_HEADER,
} from '@msrp/service-kit';
import { Controller, Get, Inject, Post, Put, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { IDENTITY_OPTIONS, type IdentityOptions } from './identity.controller.ts';
import { knownAssertion } from './large-body.ts';
import { passOn } from './pass-on.ts';
import { SessionGate } from './session.ts';
import type { Upstream } from './upstream.ts';

/** The admin routes of geo-service. The service itself checks the role. */
export const CITY_ADMIN_ROUTES: readonly string[] = [
  'GET /admin/cities',
  'POST /admin/cities',
  'PUT /admin/cities/:cityId',
  'GET /admin/cities/:cityId/map-update',
  'POST /admin/cities/:cityId/map-update',
  'POST /admin/cities/:cityId/map-update/:updateId/cancel',
  'POST /admin/cities/:cityId/map-update/:updateId/publish',
  'GET /admin/cities/:cityId/map-update/:updateId/effects',
  'GET /admin/cities/:cityId/boundary-draft',
  'PUT /admin/cities/:cityId/boundary-draft',
  'GET /admin/cities/:cityId/boundary-draft/changes',
  'GET /admin/cities/:cityId/boundary-draft/publication',
  'POST /admin/cities/:cityId/boundary-draft/publication',
  'PUT /admin/cities/:cityId/districts/:districtId/follow-osm',
];

export interface CityAdminOptions {
  readonly upstream: Upstream;
  readonly serviceToken: string;
}
export const CITY_ADMIN_OPTIONS = Symbol('CITY_ADMIN_OPTIONS');

/** ADM-01. */
@Controller('api/v1/admin/cities')
export class CityAdminController {
  private readonly sessions: SessionGate;

  constructor(
    @Inject(CITY_ADMIN_OPTIONS) private readonly options: CityAdminOptions,
    @Inject(IDENTITY_OPTIONS) identity: IdentityOptions,
  ) {
    this.sessions = new SessionGate(identity.upstream, identity.serviceToken);
  }

  @Get()
  list(@Req() req: Request, @Res() res: Response): Promise<void> {
    return this.forward(req, res);
  }

  @Post()
  add(@Req() req: Request, @Res() res: Response): Promise<void> {
    return this.forward(req, res);
  }

  @Put(':cityId')
  change(@Req() req: Request, @Res() res: Response): Promise<void> {
    // An ID only, so nothing like `..%2f` ever becomes part of an upstream path.
    parseUuid('cityId', String(req.params.cityId));
    return this.forward(req, res);
  }

  @Get(':cityId/map-update')
  mapUpdate(@Req() req: Request, @Res() res: Response): Promise<void> {
    parseUuid('cityId', String(req.params.cityId));
    return this.forward(req, res);
  }

  @Post(':cityId/map-update')
  startMapUpdate(@Req() req: Request, @Res() res: Response): Promise<void> {
    parseUuid('cityId', String(req.params.cityId));
    return this.forward(req, res);
  }

  @Post(':cityId/map-update/:updateId/cancel')
  cancelMapUpdate(@Req() req: Request, @Res() res: Response): Promise<void> {
    return this.forwardUpdate(req, res);
  }

  @Post(':cityId/map-update/:updateId/publish')
  publishMapUpdate(@Req() req: Request, @Res() res: Response): Promise<void> {
    return this.forwardUpdate(req, res);
  }

  @Get(':cityId/map-update/:updateId/effects')
  mapEffects(@Req() req: Request, @Res() res: Response): Promise<void> {
    return this.forwardUpdate(req, res);
  }

  @Get(':cityId/boundary-draft')
  boundaryDraft(@Req() req: Request, @Res() res: Response): Promise<void> {
    parseUuid('cityId', String(req.params.cityId));
    return this.forward(req, res);
  }

  @Put(':cityId/boundary-draft')
  saveBoundaryDraft(@Req() req: Request, @Res() res: Response): Promise<void> {
    parseUuid('cityId', String(req.params.cityId));
    return this.forward(req, res);
  }

  @Get(':cityId/boundary-draft/changes')
  boundaryChanges(@Req() req: Request, @Res() res: Response): Promise<void> {
    parseUuid('cityId', String(req.params.cityId));
    return this.forward(req, res);
  }

  @Get(':cityId/boundary-draft/publication')
  boundaryPublication(@Req() req: Request, @Res() res: Response): Promise<void> {
    parseUuid('cityId', String(req.params.cityId));
    return this.forward(req, res);
  }

  @Post(':cityId/boundary-draft/publication')
  publishBoundaryDraft(@Req() req: Request, @Res() res: Response): Promise<void> {
    parseUuid('cityId', String(req.params.cityId));
    return this.forward(req, res);
  }

  @Put(':cityId/districts/:districtId/follow-osm')
  followOpenStreetMap(@Req() req: Request, @Res() res: Response): Promise<void> {
    parseUuid('cityId', String(req.params.cityId));
    parseUuid('districtId', String(req.params.districtId));
    return this.forward(req, res);
  }

  private forwardUpdate(req: Request, res: Response): Promise<void> {
    parseUuid('cityId', String(req.params.cityId));
    parseUuid('updateId', String(req.params.updateId));
    return this.forward(req, res);
  }

  private async forward(req: Request, res: Response): Promise<void> {
    const assertion =
      knownAssertion(req) ??
      (await this.sessions.assertionFor(
        'staff',
        req.header('cookie'),
        'geo-service',
        req.header(CORRELATION_HEADER) ?? '',
      ));
    await passOn(req, res, this.options.upstream, {
      [SERVICE_TOKEN_HEADER]: this.options.serviceToken,
      [ASSERTION_HEADER]: assertion,
    });
  }
}
