import type { AdminUnit } from '@msrp/contracts';
import { CORRELATION_HEADER } from '@msrp/service-kit';
import { Body, Controller, Header, Headers, Inject, Param, Put } from '@nestjs/common';
import type { ThresholdAdmin } from '../application/threshold-admin.ts';
import { AllowStaff, StaffId } from './access.ts';
import { idOf, readThresholdChange } from './admin-requests.ts';
import { answer } from './answer.ts';

export const THRESHOLD_ADMIN = Symbol('THRESHOLD_ADMIN');

/** ANL-04. For platform admins only, who work in every city. */
@Controller('api/v1/admin')
export class ThresholdAdminController {
  constructor(@Inject(THRESHOLD_ADMIN) private readonly admin: ThresholdAdmin) {}

  @Put('units/:id/overdue-threshold')
  @Header('Cache-Control', 'no-store')
  @AllowStaff('PLATFORM_ADMIN')
  change(
    @Param('id') id: string,
    @Body() body: unknown,
    @StaffId() staffId: string,
    @Headers(CORRELATION_HEADER) correlationId: string,
  ): Promise<AdminUnit> {
    const change = readThresholdChange(body);
    return answer(this.admin.change(idOf('id', id), change, { staffId, correlationId }));
  }
}
