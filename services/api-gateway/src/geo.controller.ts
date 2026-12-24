import { CORRELATION_HEADER } from '@msrp/service-kit';
import { Controller, Get, Inject, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import type { ReadUpstream } from './upstream.ts';

export const GEO_UPSTREAM = Symbol('GEO_UPSTREAM');

/** Lists every geo route explicitly, so a new internal endpoint is not exposed by accident. */
@Controller('api/v1')
export class GeoController {
  constructor(@Inject(GEO_UPSTREAM) private readonly geo: ReadUpstream) {}

  @Get([
    'cities',
    'cities/:cityId/districts',
    'objects/search',
    'objects/:id',
    'objects/:id/segments',
    'objects/:id/nearby',
  ])
  async forward(@Req() req: Request, @Res() res: Response): Promise<void> {
    const queryStart = req.originalUrl.indexOf('?');
    const { status, contentType, body } = await this.geo.get({
      path: req.path,
      query: queryStart === -1 ? '' : req.originalUrl.slice(queryStart),
      correlationId: req.header(CORRELATION_HEADER) ?? '',
    });
    res.status(status).type(contentType).send(body);
  }
}
