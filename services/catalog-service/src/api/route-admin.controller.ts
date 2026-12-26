import type { AdminCategoryRoutingPage, AdminRoutingRule, AdminUnitPage } from '@msrp/contracts';
import { CORRELATION_HEADER, parsePageRequest, toApiPage } from '@msrp/service-kit';
import { Body, Controller, Get, Header, Headers, Inject, Param, Put, Query } from '@nestjs/common';
import type { RouteAdmin } from '../application/route-admin.ts';
import { AllowStaff, StaffId } from './access.ts';
import { idOf, readRouteChange } from './admin-requests.ts';
import { answer } from './answer.ts';

export const ROUTE_ADMIN = Symbol('ROUTE_ADMIN');

/** ADM-06. For platform admins only, who work in every city. */
@Controller('api/v1/admin')
export class RouteAdminController {
  constructor(@Inject(ROUTE_ADMIN) private readonly admin: RouteAdmin) {}

  @Get('cities/:cityId/routing-rules')
  @Header('Cache-Control', 'no-store')
  @AllowStaff('PLATFORM_ADMIN')
  async routing(
    @Param('cityId') cityId: string,
    @Query() query: Record<string, unknown>,
  ): Promise<AdminCategoryRoutingPage> {
    const page = parsePageRequest(query);
    return toApiPage(await answer(this.admin.routing(idOf('cityId', cityId), page)), page.limit);
  }

  @Get('cities/:cityId/units')
  @Header('Cache-Control', 'no-store')
  @AllowStaff('PLATFORM_ADMIN')
  async units(
    @Param('cityId') cityId: string,
    @Query() query: Record<string, unknown>,
  ): Promise<AdminUnitPage> {
    const page = parsePageRequest(query);
    return toApiPage(await answer(this.admin.units(idOf('cityId', cityId), page)), page.limit);
  }

  @Put('categories/:id/routing-rules/:districtId')
  @Header('Cache-Control', 'no-store')
  @AllowStaff('PLATFORM_ADMIN')
  change(
    @Param('id') id: string,
    @Param('districtId') districtId: string,
    @Body() body: unknown,
    @StaffId() staffId: string,
    @Headers(CORRELATION_HEADER) correlationId: string,
  ): Promise<AdminRoutingRule> {
    const place = { categoryId: idOf('id', id), districtId: idOf('districtId', districtId) };
    return answer(this.admin.change(place, readRouteChange(body), { staffId, correlationId }));
  }
}
