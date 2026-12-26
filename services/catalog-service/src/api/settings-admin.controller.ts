import type { CitySettings } from '@msrp/contracts';
import { CORRELATION_HEADER } from '@msrp/service-kit';
import { Body, Controller, Get, Header, Headers, Inject, Param, Put } from '@nestjs/common';
import type { SettingsAdmin } from '../application/settings-admin.ts';
import { AllowStaff, StaffId } from './access.ts';
import { idOf, readSettingsChange } from './admin-requests.ts';
import { answer } from './answer.ts';

export const SETTINGS_ADMIN = Symbol('SETTINGS_ADMIN');

/** ADM-08. For platform admins only, who work in every city. */
@Controller('api/v1/admin/cities/:cityId/settings')
export class SettingsAdminController {
  constructor(@Inject(SETTINGS_ADMIN) private readonly admin: SettingsAdmin) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  @AllowStaff('PLATFORM_ADMIN')
  read(@Param('cityId') cityId: string): Promise<CitySettings> {
    return answer(this.admin.read(idOf('cityId', cityId)));
  }

  @Put()
  @Header('Cache-Control', 'no-store')
  @AllowStaff('PLATFORM_ADMIN')
  change(
    @Param('cityId') cityId: string,
    @Body() body: unknown,
    @StaffId() staffId: string,
    @Headers(CORRELATION_HEADER) correlationId: string,
  ): Promise<CitySettings> {
    const id = idOf('cityId', cityId);
    return answer(this.admin.change(id, readSettingsChange(body), { staffId, correlationId }));
  }
}
