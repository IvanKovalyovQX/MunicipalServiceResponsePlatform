import type { CategoryPage, CityLimits, RejectionReasons, UnitPage } from '@msrp/contracts';
import type { CityUnits, FileLimits, SubmissionRules } from '@msrp/contracts/internal';
import {
  describeError,
  isUuid,
  parsePageRequest,
  parseUuid,
  ProblemError,
  toApiPage,
} from '@msrp/service-kit';
import { Controller, Get, Inject, Param, Query } from '@nestjs/common';
import type { CatalogReader, Refusal } from '../application/catalog.ts';
import { AllowCaller } from './access.ts';

export const CATALOG_READER = Symbol('CATALOG_READER');

const unavailable = () =>
  new ProblemError(503, 'SERVICE_UNAVAILABLE', 'The catalog is temporarily unavailable');
const REFUSALS: Record<Refusal, () => ProblemError> = {
  UNKNOWN_CITY: () => new ProblemError(404, 'NOT_FOUND', 'City not found'),
  UNKNOWN_CURSOR: () =>
    new ProblemError(400, 'VALIDATION_FAILED', 'Invalid request', 'cursor is not valid'),
  NOT_READY: unavailable,
};

/** A failed read is a 503, which callers may repeat. */
async function answer<T extends object>(reading: Promise<T | Refusal>): Promise<T> {
  const found = await reading.catch((error: unknown) => {
    const service = 'catalog-service';
    console.error(JSON.stringify({ service, level: 'error', error: describeError(error) }));
    throw unavailable();
  });
  if (typeof found === 'string') throw REFUSALS[found]();
  return found;
}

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
  @AllowCaller('identity', 'complaint')
  async allUnits(@Param('cityId') cityId: string): Promise<CityUnits> {
    return { items: await answer(this.catalog.allUnits(parseUuid('cityId', cityId))) };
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
      const detail = 'categoryId and districtId must be UUIDs';
      throw new ProblemError(400, 'VALIDATION_FAILED', 'Invalid request', detail);
    }
    return answer(this.catalog.submissionRules(city, categoryId, districtId));
  }
}
