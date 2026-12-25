import type { ComplaintEmail, ComplaintRecipients } from '@msrp/contracts/internal';
import { parseUuid } from '@msrp/service-kit';
import { Controller, Get, Header, Inject, Param, Query } from '@nestjs/common';
import type { EmailReads } from '../application/email-reads.ts';
import { Access } from './access.ts';
import { answer } from './answer.ts';
import { readResult, type RawQuery } from './requests.ts';

export const EMAIL_READS = Symbol('EMAIL_READS');

const idOf = (name: string, value: string) => parseUuid(name, value).toLowerCase();

/** Calls of notification-service. api-gateway never routes `/internal`. */
@Controller('internal/complaints')
export class InternalController {
  constructor(@Inject(EMAIL_READS) private readonly reads: EmailReads) {}

  @Get(':id/recipients')
  @Header('Cache-Control', 'no-store')
  @Access('notification')
  recipients(@Param('id') id: string, @Query() query: RawQuery): Promise<ComplaintRecipients> {
    return answer(this.reads.recipients(idOf('id', id), readResult(query)));
  }

  @Get(':id/recipients/:residentId')
  @Header('Cache-Control', 'no-store')
  @Access('notification')
  email(
    @Param('id') id: string,
    @Param('residentId') residentId: string,
    @Query() query: RawQuery,
  ): Promise<ComplaintEmail> {
    const resident = idOf('residentId', residentId);
    return answer(this.reads.email(idOf('id', id), resident, readResult(query)));
  }
}
