import type { AdminCity, AdminCityPage } from '@msrp/contracts';
import { toApiPage } from '@msrp/service-kit';
import { Body, Controller, Get, Header, Inject, Param, Post, Put, Query } from '@nestjs/common';
import type { CityAdmin } from '../application/city-admin.ts';
import { AllowStaff, StaffId } from './access.ts';
import { readCityChange, readNewCity } from './city-requests.ts';
import { parsePageRequest, parseUuid } from './pagination.ts';

export const CITY_ADMIN = Symbol('CITY_ADMIN');

/** ADM-01. For platform admins only, who work in every city. */
@Controller('api/v1/admin/cities')
export class CityAdminController {
  constructor(@Inject(CITY_ADMIN) private readonly admin: CityAdmin) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  @AllowStaff('PLATFORM_ADMIN')
  async cities(@Query() query: Record<string, unknown>): Promise<AdminCityPage> {
    const page = parsePageRequest(query);
    return toApiPage(await this.admin.list(page), page.limit);
  }

  @Post()
  @Header('Cache-Control', 'no-store')
  @AllowStaff('PLATFORM_ADMIN')
  add(@Body() body: unknown, @StaffId() staffId: string): Promise<AdminCity> {
    return this.admin.add(readNewCity(body), staffId);
  }

  @Put(':cityId')
  @Header('Cache-Control', 'no-store')
  @AllowStaff('PLATFORM_ADMIN')
  change(
    @Param('cityId') cityId: string,
    @Body() body: unknown,
    @StaffId() staffId: string,
  ): Promise<AdminCity> {
    const city = parseUuid('cityId', cityId).toLowerCase();
    return this.admin.change(city, readCityChange(body), staffId);
  }
}
