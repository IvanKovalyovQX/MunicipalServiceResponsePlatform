import type { CityMapUpdate, MapEffects as EffectsAnswer } from '@msrp/contracts';
import { Body, Controller, Get, Header, HttpCode, Inject, Param, Post } from '@nestjs/common';
import type { MapEffects } from '../application/map-effects.ts';
import type { MapUpdates, MapUpdateView } from '../application/map-update.ts';
import { badRequest } from '../application/problems.ts';
import { warningsOf } from '../domain/map-report.ts';
import type { UpdateState } from '../domain/map-update.ts';
import { AllowStaff, StaffId } from './access.ts';
import { parseUuid } from './pagination.ts';

export const MAP_UPDATES = Symbol('MAP_UPDATES');
export const MAP_EFFECTS = Symbol('MAP_EFFECTS');

/** While the report is true, and after it was confirmed. */
const WITH_REPORT: readonly UpdateState[] = ['READY', 'CONFIRMED', 'PUBLISHING', 'PUBLISHED'];

const id = (name: string, value: string) => parseUuid(name, value).toLowerCase();

/** Absent means that the admin was not asked. Nothing else is accepted. */
function readReviewed(body: unknown): boolean {
  if (body === undefined || body === null) return false;
  if (typeof body !== 'object' || Array.isArray(body)) throw badRequest('A JSON object is needed');
  if (Object.keys(body).some((name) => name !== 'reviewed')) {
    throw badRequest('Only reviewed is accepted');
  }
  const { reviewed = false } = body as { reviewed?: unknown };
  if (typeof reviewed !== 'boolean') throw badRequest('reviewed must be true or false');
  return reviewed;
}

/** Who started and who confirmed it is told only as "you or not": this service knows no names of staff. */
function toAnswer({ snapshot, ...view }: MapUpdateView, actorId: string): CityMapUpdate {
  const { city, update } = snapshot;
  const { state, failureCode, runningElsewhere, bordersPublishing } = view;
  return {
    ...{ cityId: city.id, cityName: city.name, enabled: city.enabled, hasSource: city.hasSource },
    ...(city.mapPublishedAt && { mapPublishedAt: city.mapPublishedAt.toISOString() }),
    ...(city.isMapOutdated && { mapOutdated: true }),
    processAnswers: view.processAnswers,
    ...(runningElsewhere && { runningElsewhere }),
    ...(bordersPublishing && { bordersPublishing }),
    ...(update &&
      state && {
        update: {
          ...{ id: update.id, state, startedAt: update.startedAt.toISOString() },
          startedByMe: update.startedBy === actorId,
          ...(update.confirmedBy && { confirmedByMe: update.confirmedBy === actorId }),
          waitingForImport:
            (state === 'PREPARING' || state === 'PUBLISHING') && update.waitingForImport,
          ...(failureCode && {
            failure: {
              code: failureCode,
              ...(update.failureDistricts && { districts: [...update.failureDistricts] }),
            },
          }),
          ...(WITH_REPORT.includes(state) && update.report && { report: update.report }),
          ...(state === 'READY' && update.report && { warnings: warningsOf(update.report) }),
          ...(state === 'PUBLISHED' && {
            ...(update.finishedAt && { publishedAt: update.finishedAt.toISOString() }),
            notDrawn: update.notDrawn ?? 0,
          }),
        },
      }),
  };
}

/** ADM-01. For platform admins only, in every city, disabled ones too. */
@Controller('api/v1/admin/cities/:cityId/map-update')
export class MapUpdateController {
  constructor(
    @Inject(MAP_UPDATES) private readonly updates: MapUpdates,
    @Inject(MAP_EFFECTS) private readonly effects: MapEffects,
  ) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  @AllowStaff('PLATFORM_ADMIN')
  async read(@Param('cityId') cityId: string, @StaffId() staffId: string): Promise<CityMapUpdate> {
    return toAnswer(await this.updates.read(id('cityId', cityId)), staffId);
  }

  /** A body is not read: nothing that an admin sends reaches the download. */
  @Post()
  @HttpCode(202)
  @Header('Cache-Control', 'no-store')
  @AllowStaff('PLATFORM_ADMIN')
  async start(@Param('cityId') cityId: string, @StaffId() staffId: string): Promise<CityMapUpdate> {
    return toAnswer(await this.updates.start(id('cityId', cityId), staffId), staffId);
  }

  @Post(':updateId/cancel')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @AllowStaff('PLATFORM_ADMIN')
  async cancel(
    @Param('cityId') cityId: string,
    @Param('updateId') updateId: string,
    @StaffId() staffId: string,
  ): Promise<CityMapUpdate> {
    const [city, update] = [id('cityId', cityId), id('updateId', updateId)];
    return toAnswer(await this.updates.cancel(city, update), staffId);
  }

  @Post(':updateId/publish')
  @HttpCode(202)
  @Header('Cache-Control', 'no-store')
  @AllowStaff('PLATFORM_ADMIN')
  async publish(
    @Param('cityId') cityId: string,
    @Param('updateId') updateId: string,
    @Body() body: unknown,
    @StaffId() staffId: string,
  ): Promise<CityMapUpdate> {
    const [city, update] = [id('cityId', cityId), id('updateId', updateId)];
    const by = { actorId: staffId, isReviewed: readReviewed(body) };
    return toAnswer(await this.updates.confirm(city, update, by), staffId);
  }

  @Get(':updateId/effects')
  @Header('Cache-Control', 'no-store')
  @AllowStaff('PLATFORM_ADMIN')
  async readEffects(
    @Param('cityId') cityId: string,
    @Param('updateId') updateId: string,
  ): Promise<EffectsAnswer> {
    const [city, update] = [id('cityId', cityId), id('updateId', updateId)];
    const { openOnHidden, districts } = await this.effects.read(city, update);
    return { openOnHidden, districts: [...districts] };
  }
}
