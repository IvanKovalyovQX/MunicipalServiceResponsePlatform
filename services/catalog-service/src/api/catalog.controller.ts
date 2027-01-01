import type { CategoryPage, CityLimits, RejectionReasons, UnitPage } from '@msrp/contracts';
import type {
  CityFilters,
  CityStructure,
  CityUnits,
  FileLimits,
  SubmissionRules,
} from '@msrp/contracts/internal';
import { isUuid, parsePageRequest, parseUuid, toApiPage } from '@msrp/service-kit';
import { Controller, Get, Inject, Param, Query } from '@nestjs/common';
import type { CatalogReader } from '../application/catalog.ts';
import { badRequest } from '../application/problems.ts';
import { AllowCaller, CallerName, type Caller } from './access.ts';
import { answer } from './answer.ts';

export const CATALOG_READER = Symbol('CATALOG_READER');

@Controller()
export class CatalogController {
  constructor(@Inject(CATALOG_READER) private readonly catalog: CatalogReader) {}

  @Get('api/v1/cities/:cityId/units')
  @AllowCaller('gateway')
  async units(
    @Param('cityId') cityId: string,
    @Query() query: Record<string, unknown>,
  ): Promise<UnitPage> {
    const page = parsePageRequest(query);
    const units = await answer(this.catalog.activeUnits(parseUuid('cityId', cityId), page));
    return toApiPage(units, page.limit);
  }

  @Get('api/v1/cities/:cityId/categories')
  @AllowCaller('gateway')
  async categories(
    @Param('cityId') cityId: string,
    @Query() query: Record<string, unknown>,
  ): Promise<CategoryPage> {
    const page = parsePageRequest(query);
    const categories = await answer(this.catalog.categories(parseUuid('cityId', cityId), page));
    return toApiPage(categories, page.limit);
  }

  @Get('api/v1/cities/:cityId/limits')
  @AllowCaller('gateway')
  limits(@Param('cityId') cityId: string): Promise<CityLimits> {
    return answer(this.catalog.cityLimits(parseUuid('cityId', cityId)));
  }

  @Get('api/v1/cities/:cityId/rejection-reasons')
  @AllowCaller('gateway')
  async rejectionReasons(@Param('cityId') cityId: string): Promise<RejectionReasons> {
    return { items: await answer(this.catalog.rejectionReasons(parseUuid('cityId', cityId))) };
  }

  @Get('internal/cities/:cityId/units')
  @AllowCaller('identity', 'complaint', 'notification')
  async allUnits(
    @Param('cityId') cityId: string,
    @CallerName() caller: Caller,
  ): Promise<CityUnits> {
    const audience = caller === 'identity' ? 'ROLES' : 'SERVICES';
    return { items: await answer(this.catalog.allUnits(parseUuid('cityId', cityId), audience)) };
  }

  @Get('internal/cities/:cityId/structure')
  @AllowCaller('analytics')
  structure(@Param('cityId') cityId: string): Promise<CityStructure> {
    return answer(this.catalog.structure(parseUuid('cityId', cityId)));
  }

  @Get('internal/cities/:cityId/filters')
  @AllowCaller('complaint')
  filters(@Param('cityId') cityId: string): Promise<CityFilters> {
    return answer(this.catalog.filters(parseUuid('cityId', cityId)));
  }

  @Get('internal/cities/:cityId/file-limits')
  @AllowCaller('media')
  fileLimits(@Param('cityId') cityId: string): Promise<FileLimits> {
    return answer(this.catalog.fileLimits(parseUuid('cityId', cityId)));
  }

  @Get('internal/cities/:cityId/submission-rules')
  @AllowCaller('complaint')
  submissionRules(
    @Param('cityId') cityId: string,
    @Query() query: Record<string, unknown>,
  ): Promise<SubmissionRules> {
    const city = parseUuid('cityId', cityId);
    const { categoryId, districtId } = query;
    if (!isUuid(categoryId) || !isUuid(districtId)) {
      throw badRequest('categoryId and districtId must be UUIDs');
    }
    return answer(this.catalog.submissionRules(city, categoryId, districtId));
  }
}
