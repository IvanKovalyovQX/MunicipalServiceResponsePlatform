import {
  ASSERTION_HEADER,
  CORRELATION_HEADER,
  parseUuid,
  ProblemError,
  SERVICE_TOKEN_HEADER,
} from '@msrp/service-kit';
import { All, Controller, Inject, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { CATALOG_OPTIONS, type CatalogOptions } from './catalog.controller.ts';
import { IDENTITY_OPTIONS, type IdentityOptions } from './identity.controller.ts';
import { passOn } from './pass-on.ts';
import { SessionGate } from './session.ts';

/** Every admin route of the catalog, listed explicitly. The catalog itself checks the role. */
export const CATALOG_ADMIN_ROUTES: readonly string[] = [
  'GET /admin/cities/:cityId/categories',
  'POST /admin/cities/:cityId/categories',
  'GET /admin/cities/:cityId/departments',
  'POST /admin/cities/:cityId/departments',
  'GET /admin/cities/:cityId/routing-rules',
  'GET /admin/cities/:cityId/units',
  'PUT /admin/categories/:id/routing-rules/:districtId',
  'GET /admin/cities/:cityId/settings',
  'PUT /admin/cities/:cityId/settings',
  'GET /admin/cities/:cityId/rejection-reasons',
  'POST /admin/cities/:cityId/rejection-reasons',
  'PUT /admin/rejection-reasons/:id',
  'PUT /admin/categories/:id',
  'DELETE /admin/categories/:id',
  'PUT /admin/units/:id/overdue-threshold',
  'PUT /admin/departments/:id',
  'DELETE /admin/departments/:id',
];
const PATHS = [...new Set(CATALOG_ADMIN_ROUTES.map((route) => route.split(' ')[1] ?? ''))];
const PREFIX = '/api/v1';

/** ADM-06, ADM-07, ADM-08. */
@Controller('api/v1')
export class CatalogAdminController {
  private readonly sessions: SessionGate;

  constructor(
    @Inject(CATALOG_OPTIONS) private readonly options: CatalogOptions,
    @Inject(IDENTITY_OPTIONS) identity: IdentityOptions,
  ) {
    this.sessions = new SessionGate(identity.upstream, identity.serviceToken);
  }

  @All(PATHS)
  async forward(@Req() req: Request, @Res() res: Response): Promise<void> {
    const pattern = (req.route as { path: string }).path.slice(PREFIX.length);
    if (!CATALOG_ADMIN_ROUTES.includes(`${req.method} ${pattern}`)) {
      throw new ProblemError(404, 'NOT_FOUND', 'Not found');
    }
    // An ID only, so nothing like `..%2f` ever becomes part of an upstream path.
    for (const id of Object.values(req.params)) parseUuid('id', String(id));
    const assertion = await this.sessions.assertionFor(
      'staff',
      req.header('cookie'),
      'catalog-service',
      req.header(CORRELATION_HEADER) ?? '',
    );
    await passOn(req, res, this.options.upstream, {
      [SERVICE_TOKEN_HEADER]: this.options.serviceToken,
      [ASSERTION_HEADER]: assertion,
    });
  }
}
