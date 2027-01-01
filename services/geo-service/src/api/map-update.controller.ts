import type { CityMapUpdate } from '@msrp/contracts';
import { Controller, Get, Header, HttpCode, Inject, Param, Post } from '@nestjs/common';
import type { MapUpdates, MapUpdateView } from '../application/map-update.ts';
import { AllowStaff, StaffId } from './access.ts';
import { parseUuid } from './pagination.ts';

export const MAP_UPDATES = Symbol('MAP_UPDATES');

const id = (name: string, value: string) => parseUuid(name, value).toLowerCase();

/** Who started it is told only as "you or not": this service knows no names of staff. */
function toAnswer({ snapshot, ...view }: MapUpdateView, actorId: string): CityMapUpdate {
  const { city, update } = snapshot;
  const { state, failureCode, runningElsewhere } = view;
  return {
    ...{ cityId: city.id, cityName: city.name, enabled: city.enabled, hasSource: city.hasSource },
    ...(city.mapPublishedAt && { mapPublishedAt: city.mapPublishedAt.toISOString() }),
    processAnswers: view.processAnswers,
    ...(runningElsewhere && { runningElsewhere }),
    ...(update &&
      state && {
        update: {
          ...{ id: update.id, state, startedAt: update.startedAt.toISOString() },
          startedByMe: update.startedBy === actorId,
          waitingForImport: state === 'PREPARING' && update.waitingForImport,
          ...(failureCode && {
            failure: {
              code: failureCode,
              ...(update.failureDistricts && { districts: [...update.failureDistricts] }),
            },
          }),
          ...(state === 'READY' && update.report && { report: update.report }),
        },
      }),
  };
}

/** ADM-01. For platform admins only, in every city, disabled ones too. */
@Controller('api/v1/admin/cities/:cityId/map-update')
export class MapUpdateController {
  constructor(@Inject(MAP_UPDATES) private readonly updates: MapUpdates) {}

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
}
