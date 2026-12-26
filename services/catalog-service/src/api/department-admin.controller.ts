import type { AdminDepartment, AdminDepartmentPage } from '@msrp/contracts';
import { CORRELATION_HEADER, parsePageRequest, toApiPage } from '@msrp/service-kit';
import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Headers,
  HttpCode,
  Inject,
  Param,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import type { DepartmentAdmin } from '../application/department-admin.ts';
import { AllowStaff, StaffId } from './access.ts';
import {
  idOf,
  readDepartmentChange,
  readNewDepartment,
  readSeenVersion,
} from './admin-requests.ts';
import { answer } from './answer.ts';

export const DEPARTMENT_ADMIN = Symbol('DEPARTMENT_ADMIN');

/** ADM-06. For platform admins only, who work in every city. */
@Controller('api/v1/admin')
export class DepartmentAdminController {
  constructor(@Inject(DEPARTMENT_ADMIN) private readonly admin: DepartmentAdmin) {}

  @Get('cities/:cityId/departments')
  @Header('Cache-Control', 'no-store')
  @AllowStaff('PLATFORM_ADMIN')
  async departments(
    @Param('cityId') cityId: string,
    @Query() query: Record<string, unknown>,
  ): Promise<AdminDepartmentPage> {
    const page = parsePageRequest(query);
    const departments = await answer(this.admin.list(idOf('cityId', cityId), page));
    return toApiPage(departments, page.limit);
  }

  @Post('cities/:cityId/departments')
  @Header('Cache-Control', 'no-store')
  @AllowStaff('PLATFORM_ADMIN')
  add(
    @Param('cityId') cityId: string,
    @Body() body: unknown,
    @StaffId() staffId: string,
    @Headers(CORRELATION_HEADER) correlationId: string,
  ): Promise<AdminDepartment> {
    const city = idOf('cityId', cityId);
    return answer(this.admin.add(city, readNewDepartment(body), { staffId, correlationId }));
  }

  @Put('departments/:id')
  @Header('Cache-Control', 'no-store')
  @AllowStaff('PLATFORM_ADMIN')
  rename(
    @Param('id') id: string,
    @Body() body: unknown,
    @StaffId() staffId: string,
    @Headers(CORRELATION_HEADER) correlationId: string,
  ): Promise<AdminDepartment> {
    const department = idOf('id', id);
    const call = { staffId, correlationId };
    return answer(this.admin.rename(department, readDepartmentChange(body), call));
  }

  @Delete('departments/:id')
  @HttpCode(204)
  @Header('Cache-Control', 'no-store')
  @AllowStaff('PLATFORM_ADMIN')
  async remove(
    @Param('id') id: string,
    @Query() query: Record<string, unknown>,
    @StaffId() staffId: string,
    @Headers(CORRELATION_HEADER) correlationId: string,
  ): Promise<void> {
    const department = idOf('id', id);
    const call = { staffId, correlationId };
    await answer(this.admin.delete(department, readSeenVersion(query), call));
  }
}
