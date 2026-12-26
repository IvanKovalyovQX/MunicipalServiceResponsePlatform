import type { AdminRejectionReason, AdminRejectionReasonPage } from '@msrp/contracts';
import { CORRELATION_HEADER, parsePageRequest, toApiPage } from '@msrp/service-kit';
import {
  Body,
  Controller,
  Get,
  Header,
  Headers,
  Inject,
  Param,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import type { ReasonAdmin } from '../application/reason-admin.ts';
import { AllowStaff, StaffId } from './access.ts';
import { idOf, readNewReason, readReasonChange } from './admin-requests.ts';
import { answer } from './answer.ts';

export const REASON_ADMIN = Symbol('REASON_ADMIN');

/** ADM-08. For platform admins only, who work in every city. */
@Controller('api/v1/admin')
export class ReasonAdminController {
  constructor(@Inject(REASON_ADMIN) private readonly admin: ReasonAdmin) {}

  @Get('cities/:cityId/rejection-reasons')
  @Header('Cache-Control', 'no-store')
  @AllowStaff('PLATFORM_ADMIN')
  async reasons(
    @Param('cityId') cityId: string,
    @Query() query: Record<string, unknown>,
  ): Promise<AdminRejectionReasonPage> {
    const page = parsePageRequest(query);
    const reasons = await answer(this.admin.list(idOf('cityId', cityId), page));
    return toApiPage(reasons, page.limit);
  }

  @Post('cities/:cityId/rejection-reasons')
  @Header('Cache-Control', 'no-store')
  @AllowStaff('PLATFORM_ADMIN')
  add(
    @Param('cityId') cityId: string,
    @Body() body: unknown,
    @StaffId() staffId: string,
    @Headers(CORRELATION_HEADER) correlationId: string,
  ): Promise<AdminRejectionReason> {
    const city = idOf('cityId', cityId);
    return answer(this.admin.add(city, readNewReason(body), { staffId, correlationId }));
  }

  @Put('rejection-reasons/:id')
  @Header('Cache-Control', 'no-store')
  @AllowStaff('PLATFORM_ADMIN')
  change(
    @Param('id') id: string,
    @Body() body: unknown,
    @StaffId() staffId: string,
    @Headers(CORRELATION_HEADER) correlationId: string,
  ): Promise<AdminRejectionReason> {
    const reason = idOf('id', id);
    const call = { staffId, correlationId };
    return answer(this.admin.change(reason, readReasonChange(body), call));
  }
}
