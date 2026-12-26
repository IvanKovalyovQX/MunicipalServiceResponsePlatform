import type { AdminCategory, AdminCategoryPage, AdminDepartmentPage } from '@msrp/contracts';
import { CORRELATION_HEADER, parsePageRequest, parseUuid, toApiPage } from '@msrp/service-kit';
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
import type { CategoryAdmin } from '../application/category-admin.ts';
import { AllowStaff, StaffId } from './access.ts';
import { readChange, readNewCategory, readSeenVersion } from './admin-requests.ts';
import { answer } from './answer.ts';

export const CATEGORY_ADMIN = Symbol('CATEGORY_ADMIN');
const idOf = (name: string, value: string) => parseUuid(name, value).toLowerCase();

/** ADM-06, ADM-07. For platform admins only, who work in every city. */
@Controller('api/v1/admin')
export class AdminController {
  constructor(@Inject(CATEGORY_ADMIN) private readonly admin: CategoryAdmin) {}

  @Get('cities/:cityId/categories')
  @Header('Cache-Control', 'no-store')
  @AllowStaff('PLATFORM_ADMIN')
  async categories(
    @Param('cityId') cityId: string,
    @Query() query: Record<string, unknown>,
  ): Promise<AdminCategoryPage> {
    const page = parsePageRequest(query);
    const categories = await answer(this.admin.categories(idOf('cityId', cityId), page));
    return toApiPage(categories, page.limit);
  }

  @Get('cities/:cityId/departments')
  @Header('Cache-Control', 'no-store')
  @AllowStaff('PLATFORM_ADMIN')
  async departments(
    @Param('cityId') cityId: string,
    @Query() query: Record<string, unknown>,
  ): Promise<AdminDepartmentPage> {
    const page = parsePageRequest(query);
    const departments = await answer(this.admin.departments(idOf('cityId', cityId), page));
    return toApiPage(departments, page.limit);
  }

  @Post('cities/:cityId/categories')
  @Header('Cache-Control', 'no-store')
  @AllowStaff('PLATFORM_ADMIN')
  add(
    @Param('cityId') cityId: string,
    @Body() body: unknown,
    @StaffId() staffId: string,
    @Headers(CORRELATION_HEADER) correlationId: string,
  ): Promise<AdminCategory> {
    const city = idOf('cityId', cityId);
    return answer(this.admin.add(city, readNewCategory(body), { staffId, correlationId }));
  }

  @Put('categories/:id')
  @Header('Cache-Control', 'no-store')
  @AllowStaff('PLATFORM_ADMIN')
  change(
    @Param('id') id: string,
    @Body() body: unknown,
    @StaffId() staffId: string,
    @Headers(CORRELATION_HEADER) correlationId: string,
  ): Promise<AdminCategory> {
    const category = idOf('id', id);
    return answer(this.admin.change(category, readChange(body), { staffId, correlationId }));
  }

  @Delete('categories/:id')
  @HttpCode(204)
  @Header('Cache-Control', 'no-store')
  @AllowStaff('PLATFORM_ADMIN')
  async remove(
    @Param('id') id: string,
    @Query() query: Record<string, unknown>,
    @StaffId() staffId: string,
    @Headers(CORRELATION_HEADER) correlationId: string,
  ): Promise<void> {
    const category = idOf('id', id);
    const call = { staffId, correlationId };
    await answer(this.admin.delete(category, readSeenVersion(query), call));
  }
}
