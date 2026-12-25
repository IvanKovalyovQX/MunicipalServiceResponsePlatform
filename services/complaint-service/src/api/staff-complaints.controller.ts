import type {
  StaffActionResult,
  StaffComplaint,
  StaffComplaintPage,
  StaffComplaintUnits,
} from '@msrp/contracts';
import { CORRELATION_HEADER, parseUuid } from '@msrp/service-kit';
import {
  Body,
  Controller,
  Get,
  Header,
  Headers,
  HttpCode,
  Inject,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import type { StaffActions } from '../application/staff-actions.ts';
import type { StaffReads } from '../application/staff-reads.ts';
import type { StaffRole } from '../domain/complaint.ts';
import { ROLE_ACTIONS, type StaffAction, type StaffMember } from '../domain/staff-access.ts';
import { Access, Staff } from './access.ts';
import { answer } from './answer.ts';
import type { RawQuery } from './requests.ts';
import { readStaffAction, readStaffList, readUnitsCity } from './staff-requests.ts';

export const STAFF_READS = Symbol('STAFF_READS');
export const STAFF_ACTIONS = Symbol('STAFF_ACTIONS');

const idOf = (value: string) => parseUuid('id', value).toLowerCase();
const NoStore = () => Header('Cache-Control', 'no-store');
/** Only for the roles that may ever do it (spec 4.1). */
const AccessTo = (action: StaffAction) =>
  Access(
    'staff',
    ...(Object.keys(ROLE_ACTIONS) as StaffRole[]).filter((role) =>
      ROLE_ACTIONS[role].includes(action),
    ),
  );

@Controller('api/v1/staff/complaints')
export class StaffComplaintsController {
  constructor(
    @Inject(STAFF_READS) private readonly reads: StaffReads,
    @Inject(STAFF_ACTIONS) private readonly actions: StaffActions,
  ) {}

  @Get()
  @NoStore()
  @Access('staff')
  list(@Staff() staff: StaffMember, @Query() query: RawQuery): Promise<StaffComplaintPage> {
    const { page, filters } = readStaffList(query, staff);
    return answer(this.reads.list(staff, filters, page));
  }

  /** Before the route with an ID, which would take the word for one. */
  @Get('units')
  @NoStore()
  @Access('staff')
  units(@Staff() staff: StaffMember, @Query() query: RawQuery): Promise<StaffComplaintUnits> {
    return answer(this.reads.units(staff, readUnitsCity(query, staff)));
  }

  @Get(':id')
  @NoStore()
  @Access('staff')
  card(@Staff() staff: StaffMember, @Param('id') id: string): Promise<StaffComplaint> {
    return answer(this.reads.card(staff, idOf(id)));
  }

  @Post(':id/take')
  @HttpCode(200)
  @AccessTo('take')
  take(
    @Staff() staff: StaffMember,
    @Param('id') id: string,
    @Headers(CORRELATION_HEADER) correlationId: string,
    @Body() body: unknown,
  ): Promise<StaffActionResult> {
    return this.act('take', staff, id, correlationId, body);
  }

  /** By a portal admin this is a return, which needs a comment. */
  @Post(':id/release')
  @HttpCode(200)
  @AccessTo('release')
  release(
    @Staff() staff: StaffMember,
    @Param('id') id: string,
    @Headers(CORRELATION_HEADER) correlationId: string,
    @Body() body: unknown,
  ): Promise<StaffActionResult> {
    return this.act('release', staff, id, correlationId, body);
  }

  @Post(':id/transfer')
  @HttpCode(200)
  @AccessTo('transfer')
  transfer(
    @Staff() staff: StaffMember,
    @Param('id') id: string,
    @Headers(CORRELATION_HEADER) correlationId: string,
    @Body() body: unknown,
  ): Promise<StaffActionResult> {
    return this.act('transfer', staff, id, correlationId, body);
  }

  @Post(':id/reject')
  @HttpCode(200)
  @AccessTo('reject')
  reject(
    @Staff() staff: StaffMember,
    @Param('id') id: string,
    @Headers(CORRELATION_HEADER) correlationId: string,
    @Body() body: unknown,
  ): Promise<StaffActionResult> {
    return this.act('reject', staff, id, correlationId, body);
  }

  @Post(':id/close')
  @HttpCode(200)
  @AccessTo('close')
  close(
    @Staff() staff: StaffMember,
    @Param('id') id: string,
    @Headers(CORRELATION_HEADER) correlationId: string,
    @Body() body: unknown,
  ): Promise<StaffActionResult> {
    return this.act('close', staff, id, correlationId, body);
  }

  private act(
    action: StaffAction,
    staff: StaffMember,
    id: string,
    correlationId: string,
    body: unknown,
  ): Promise<StaffActionResult> {
    const complaintId = idOf(id);
    const { version, wish } = readStaffAction(action, body, staff);
    return answer(this.actions.act({ staff, complaintId, version, correlationId, wish }));
  }
}
