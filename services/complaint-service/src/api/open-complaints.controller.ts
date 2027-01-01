import type { OpenComplaints } from '@msrp/contracts/internal';
import { parseUuid } from '@msrp/service-kit';
import { Controller, Get, Header, Inject, Param } from '@nestjs/common';
import type { OpenComplaintStore } from '../application/open-complaints.ts';
import { Access } from './access.ts';
import { answer } from './answer.ts';

export const OPEN_COMPLAINTS = Symbol('OPEN_COMPLAINTS');

/** The call of geo-service. api-gateway never routes `/internal`. */
@Controller('internal/cities')
export class OpenComplaintsController {
  constructor(@Inject(OPEN_COMPLAINTS) private readonly store: OpenComplaintStore) {}

  @Get(':id/open-complaints')
  @Header('Cache-Control', 'no-store')
  @Access('geo')
  async count(@Param('id') id: string): Promise<OpenComplaints> {
    const { objects, districts } = await answer(this.store.count(parseUuid('id', id)));
    return { objects: [...objects], districts: [...districts] };
  }
}
