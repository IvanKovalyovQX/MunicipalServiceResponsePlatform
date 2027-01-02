import type { BoundaryDraft } from '@msrp/contracts';
import { Body, Controller, Get, Header, Inject, Param, Put } from '@nestjs/common';
import type { BoundaryDrafts, BoundaryDraftView } from '../application/boundary-draft.ts';
import { badRequest, invalidFields } from '../application/problems.ts';
import { readDraft } from '../domain/boundary-request.ts';
import { districtTilesKey } from '../domain/map.ts';
import { AllowStaff, StaffId } from './access.ts';
import { TILES_PUBLIC_URL } from './cities.controller.ts';
import { parseUuid } from './pagination.ts';

export const BOUNDARY_DRAFTS = Symbol('BOUNDARY_DRAFTS');

/** Who saved it is told only as "you or not": this service knows no names of staff. */
function toAnswer(
  { facts, base, state, problems }: BoundaryDraftView,
  actorId: string,
  tilesUrl: string,
): BoundaryDraft {
  const { cityId, releaseId, version, draft, savedAt, savedBy } = facts;
  const districts = facts.districts.map((it) => ({
    ...it,
    ...(releaseId !== null && {
      tilesUrl: `${tilesUrl}/${districtTilesKey(cityId, releaseId, it.districtId)}`,
    }),
  }));
  return {
    ...{ cityId, version, base, state, districts },
    ...(state !== 'NONE' &&
      savedAt && {
        draft: {
          ...{ savedAt: savedAt.toISOString(), savedByMe: savedBy === actorId },
          districts: [...draft],
        },
      }),
    ...(problems && { problems: { total: problems.total, items: [...problems.items] } }),
  };
}

const idOf = (cityId: string) => parseUuid('cityId', cityId).toLowerCase();

/** ADM-03, ADM-11. For platform admins only, in every city with a map. */
@Controller('api/v1/admin/cities/:cityId/boundary-draft')
export class BoundaryDraftController {
  constructor(
    @Inject(BOUNDARY_DRAFTS) private readonly drafts: BoundaryDrafts,
    @Inject(TILES_PUBLIC_URL) private readonly tilesUrl: string,
  ) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  @AllowStaff('PLATFORM_ADMIN')
  async read(@Param('cityId') cityId: string, @StaffId() staffId: string): Promise<BoundaryDraft> {
    return toAnswer(await this.drafts.read(idOf(cityId)), staffId, this.tilesUrl);
  }

  @Put()
  @Header('Cache-Control', 'no-store')
  @AllowStaff('PLATFORM_ADMIN')
  async save(
    @Param('cityId') cityId: string,
    @Body() body: unknown,
    @StaffId() staffId: string,
  ): Promise<BoundaryDraft> {
    const id = idOf(cityId);
    const read = readDraft(body);
    if (read.kind === 'wrong-body') throw badRequest(read.detail);
    if (read.kind === 'wrong-fields') throw invalidFields(read.errors);
    return toAnswer(await this.drafts.save(id, read.wanted, staffId), staffId, this.tilesUrl);
  }
}
