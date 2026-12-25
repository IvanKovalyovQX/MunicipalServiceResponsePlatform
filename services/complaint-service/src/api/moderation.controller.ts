import type { ModerationPage, ModerationResult } from '@msrp/contracts';
import { parseUuid } from '@msrp/service-kit';
import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Inject,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import type { Moderation } from '../application/moderation.ts';
import type { StaffMember } from '../domain/staff-access.ts';
import { Access, Staff } from './access.ts';
import { answer } from './answer.ts';
import { readList, type RawQuery } from './requests.ts';
import { readDecision } from './staff-requests.ts';

export const MODERATION = Symbol('MODERATION');

/** Only for portal admins (D-06). Any other role is refused before a complaint is looked up. */
@Controller('api/v1/staff')
export class ModerationController {
  constructor(@Inject(MODERATION) private readonly moderation: Moderation) {}

  @Get('moderation')
  @Header('Cache-Control', 'no-store')
  @Access('staff', 'PORTAL_ADMIN')
  waiting(@Staff() staff: StaffMember, @Query() query: RawQuery): Promise<ModerationPage> {
    return answer(this.moderation.waiting(staff, readList(query).page));
  }

  @Post('complaints/:id/moderation')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @Access('staff', 'PORTAL_ADMIN')
  decide(
    @Staff() staff: StaffMember,
    @Param('id') id: string,
    @Body() body: unknown,
  ): Promise<ModerationResult> {
    const complaintId = parseUuid('id', id).toLowerCase();
    return answer(this.moderation.decide({ staff, complaintId, request: readDecision(body) }));
  }
}
