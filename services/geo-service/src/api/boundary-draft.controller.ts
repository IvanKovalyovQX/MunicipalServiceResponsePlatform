import type { BoundaryChanges as ChangesAnswer, BoundaryDraft } from '@msrp/contracts';
import { Body, Controller, Get, Header, Inject, Param, Put, Query } from '@nestjs/common';
import type { BoundaryChanges, BoundaryChangesView } from '../application/boundary-changes.ts';
import type { BoundaryDrafts, BoundaryDraftView } from '../application/boundary-draft.ts';
import { badRequest, invalidFields } from '../application/problems.ts';
import { sizeOf, type ObjectNumbers } from '../domain/boundary-changes.ts';
import { readDraft, readWantedChanges } from '../domain/boundary-request.ts';
import { districtTilesKey } from '../domain/map.ts';
import { AllowStaff, StaffId } from './access.ts';
import { TILES_PUBLIC_URL } from './cities.controller.ts';
import { parseUuid } from './pagination.ts';

export const BOUNDARY_DRAFTS = Symbol('BOUNDARY_DRAFTS');
export const BOUNDARY_CHANGES = Symbol('BOUNDARY_CHANGES');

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
    ...(problems && { problems: { ...problems, items: [...problems.items] } }),
  };
}

const totalOf = (groups: readonly ObjectNumbers[]) =>
  groups.reduce((sum, it) => sum + sizeOf(it), 0);

/** Listed one by one: only numbers of complaints leave this service. */
function toChanges(view: BoundaryChangesView): ChangesAnswer {
  const { version, base, releaseId, groups, items, emptiedDistrictIds, openComplaints } = view;
  const moved = groups.flatMap(({ toDistrictId, ...it }) =>
    toDistrictId === null ? [] : [{ ...it, toDistrictId }],
  );
  const outside = groups.flatMap(({ toDistrictId, ...it }) => (toDistrictId === null ? [it] : []));
  const objects = items.map(({ toDistrictId, openComplaints: open, detail, ...it }) => ({
    ...{ toDistrictId, open, shown: { ...it, ...(detail && { detail }) } },
  }));
  return {
    ...{ version, base, releaseId, emptiedDistrictIds: [...emptiedDistrictIds] },
    moved: {
      ...{ total: totalOf(moved), groups: moved },
      items: objects.flatMap(({ toDistrictId, open, shown }) =>
        toDistrictId === null
          ? []
          : [{ ...shown, toDistrictId, ...(open !== null && { openComplaints: open }) }],
      ),
    },
    outside: {
      ...{ total: totalOf(outside), groups: outside },
      items: objects.flatMap(({ toDistrictId, shown }) => (toDistrictId === null ? [shown] : [])),
    },
    ...(openComplaints !== null && { openComplaints }),
  };
}

const idOf = (cityId: string) => parseUuid('cityId', cityId).toLowerCase();

/** ADM-03, ADM-11. For platform admins only, in every city with a map. */
@Controller('api/v1/admin/cities/:cityId/boundary-draft')
export class BoundaryDraftController {
  constructor(
    @Inject(BOUNDARY_DRAFTS) private readonly drafts: BoundaryDrafts,
    @Inject(BOUNDARY_CHANGES) private readonly changes: BoundaryChanges,
    @Inject(TILES_PUBLIC_URL) private readonly tilesUrl: string,
  ) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  @AllowStaff('PLATFORM_ADMIN')
  async read(@Param('cityId') cityId: string, @StaffId() staffId: string): Promise<BoundaryDraft> {
    return toAnswer(await this.drafts.read(idOf(cityId)), staffId, this.tilesUrl);
  }

  @Get('changes')
  @Header('Cache-Control', 'no-store')
  @AllowStaff('PLATFORM_ADMIN')
  async readChanges(
    @Param('cityId') cityId: string,
    @Query() query: Readonly<Record<string, unknown>>,
  ): Promise<ChangesAnswer> {
    const id = idOf(cityId);
    const read = readWantedChanges(query);
    if (read.kind === 'wrong-fields') throw invalidFields(read.errors);
    return toChanges(await this.changes.read(id, read.wanted));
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
