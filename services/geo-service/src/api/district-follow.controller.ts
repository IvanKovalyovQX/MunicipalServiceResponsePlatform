import { Body, Controller, HttpCode, Inject, Param, Put } from '@nestjs/common';
import type { DistrictFollowing } from '../application/district-following.ts';
import { badRequest, invalidFields } from '../application/problems.ts';
import { readFollow } from '../domain/district-follow.ts';
import { AllowStaff, StaffId } from './access.ts';
import { parseUuid } from './pagination.ts';

export const DISTRICT_FOLLOWING = Symbol('DISTRICT_FOLLOWING');

/** ADM-04. For platform admins only, in every city, disabled ones too. */
@Controller('api/v1/admin/cities/:cityId/districts/:districtId/follow-osm')
export class DistrictFollowController {
  constructor(@Inject(DISTRICT_FOLLOWING) private readonly following: DistrictFollowing) {}

  @Put()
  @HttpCode(204)
  @AllowStaff('PLATFORM_ADMIN')
  async change(
    @Param('cityId') city: string,
    @Param('districtId') district: string,
    @Body() body: unknown,
    @StaffId() staffId: string,
  ): Promise<void> {
    const cityId = parseUuid('cityId', city).toLowerCase();
    const districtId = parseUuid('districtId', district).toLowerCase();
    const read = readFollow(body);
    if (read.kind === 'wrong-body') throw badRequest(read.detail);
    if (read.kind === 'wrong-fields') throw invalidFields(read.errors);
    await this.following.change(cityId, districtId, read.wanted, staffId);
  }
}
