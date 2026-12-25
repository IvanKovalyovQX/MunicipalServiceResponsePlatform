import { CORRELATION_HEADER, parseUuid, SERVICE_TOKEN_HEADER } from '@msrp/service-kit';
import { Controller, Get, Inject, Param, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import type { ReadUpstream } from './upstream.ts';

/** Every catalog route, listed explicitly: its internal routes are not reachable from outside. */
export const CATALOG_ROUTES = [
  'cities/:cityId/categories',
  'cities/:cityId/units',
  'cities/:cityId/limits',
  'cities/:cityId/rejection-reasons',
] as const;

export interface CatalogOptions {
  readonly upstream: ReadUpstream;
  readonly serviceToken: string;
}
export const CATALOG_OPTIONS = Symbol('CATALOG_OPTIONS');

@Controller('api/v1')
export class CatalogController {
  constructor(@Inject(CATALOG_OPTIONS) private readonly options: CatalogOptions) {}

  /** Public reads. Nothing that the client says about itself is passed on. */
  @Get([...CATALOG_ROUTES])
  async forward(
    @Param('cityId') cityId: string,
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    // An ID only, so nothing like `..%2f` ever becomes part of an upstream path.
    parseUuid('cityId', cityId);
    const queryStart = req.originalUrl.indexOf('?');
    const { status, contentType, body } = await this.options.upstream.get({
      path: req.path,
      query: queryStart === -1 ? '' : req.originalUrl.slice(queryStart),
      correlationId: req.header(CORRELATION_HEADER) ?? '',
      headers: { [SERVICE_TOKEN_HEADER]: this.options.serviceToken },
    });
    res.status(status).setHeader('Cache-Control', 'no-store').type(contentType).send(body);
  }
}
