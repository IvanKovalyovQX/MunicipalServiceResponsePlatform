import type {
  AccessRequest,
  AccessRequestPage,
  AccessRequestStatus,
  StaffAccount,
  StaffAccountPage,
  UnitPage,
} from '@msrp/contracts';
import { parsePageRequest, parseUuid, toApiPage } from '@msrp/service-kit';
import { Body, Controller, Get, HttpCode, Inject, Param, Post, Put, Query } from '@nestjs/common';
import { AccessRequests } from '../application/access-requests.ts';
import type { Context, RequestInfo } from '../application/context.ts';
import { invalidFields, notFound } from '../application/problems.ts';
import { StaffAdministration } from '../application/staff-administration.ts';
import { MAX_REASON_LENGTH } from '../domain/access-request.ts';
import { STAFF_ROLES } from '../domain/roles.ts';
import { Access, CurrentStaff, Info, type StaffActor } from './access.ts';
import { BodyReader, LOCALES } from './input.ts';
import { CONTEXT } from './tokens.ts';

const STATUSES: readonly AccessRequestStatus[] = ['PENDING', 'APPROVED', 'REJECTED'];

const readOptionalScope = (reader: BodyReader) => ({
  cityId: reader.has('cityId') ? reader.uuid('cityId') : undefined,
  unitIds: reader.has('unitIds') ? reader.uuids('unitIds') : undefined,
});

@Controller('api/v1')
export class StaffAdminController {
  private readonly requests: AccessRequests;
  private readonly administration: StaffAdministration;

  constructor(@Inject(CONTEXT) private readonly context: Context) {
    this.requests = new AccessRequests(context);
    this.administration = new StaffAdministration(context);
  }

  @Get('cities/:cityId/units')
  @Access('gateway')
  async units(
    @Param('cityId') cityId: string,
    @Query() query: Record<string, unknown>,
  ): Promise<UnitPage> {
    const { afterId, limit } = parsePageRequest(query);
    const found = await this.context.geo.cityUnits(parseUuid('cityId', cityId));
    if (!found) throw notFound();
    const start = afterId ? found.units.findIndex(({ id }) => id === afterId) + 1 : 0;
    return toApiPage(found.units.slice(start, start + limit + 1), limit);
  }

  @Post('staff/access-requests')
  @HttpCode(202)
  @Access('gateway')
  create(@Body() body: unknown, @Info() info: RequestInfo): Promise<void> {
    const reader = new BodyReader(body);
    const request = {
      name: reader.string('name'),
      email: reader.string('email'),
      cityId: reader.uuid('cityId'),
      role: reader.oneOf('role', STAFF_ROLES),
      unitIds: reader.has('unitIds') ? reader.uuids('unitIds') : undefined,
      locale: reader.oneOf('locale', LOCALES),
    };
    return this.requests.create(reader.done(request), info);
  }

  @Get('staff/access-requests')
  @Access('staff')
  list(
    @CurrentStaff() actor: StaffActor,
    @Query() query: Record<string, unknown>,
  ): Promise<AccessRequestPage> {
    const wanted = query.status ?? 'PENDING';
    const status = STATUSES.find((value) => value === wanted);
    if (!status) throw invalidFields([{ field: 'status', reason: 'INVALID' }]);
    return this.requests.list(actor, status, parsePageRequest(query));
  }

  @Post('staff/access-requests/:id/decision')
  @HttpCode(200)
  @Access('staff')
  decide(
    @CurrentStaff() actor: StaffActor,
    @Param('id') id: string,
    @Body() body: unknown,
    @Info() info: RequestInfo,
  ): Promise<AccessRequest> {
    const reader = new BodyReader(body);
    const decision = {
      decision: reader.oneOf('decision', ['APPROVE', 'REJECT']),
      role: reader.has('role') ? reader.oneOf('role', STAFF_ROLES) : undefined,
      ...readOptionalScope(reader),
      reason: reader.has('reason') ? reader.optionalString('reason', MAX_REASON_LENGTH) : undefined,
    };
    return this.requests.decide(actor, parseUuid('id', id), reader.done(decision), info);
  }

  @Get('staff/accounts')
  @Access('staff')
  accounts(
    @CurrentStaff() actor: StaffActor,
    @Query() query: Record<string, unknown>,
  ): Promise<StaffAccountPage> {
    return this.administration.list(actor, parsePageRequest(query));
  }

  @Post('staff/accounts/:id/block')
  @HttpCode(200)
  @Access('staff')
  block(
    @CurrentStaff() actor: StaffActor,
    @Param('id') id: string,
    @Info() info: RequestInfo,
  ): Promise<StaffAccount> {
    return this.administration.block(actor, parseUuid('id', id), info);
  }

  @Post('staff/accounts/:id/unblock')
  @HttpCode(200)
  @Access('staff')
  unblock(@CurrentStaff() actor: StaffActor, @Param('id') id: string): Promise<StaffAccount> {
    return this.administration.unblock(actor, parseUuid('id', id));
  }

  @Put('staff/accounts/:id/role')
  @Access('staff')
  changeRole(
    @CurrentStaff() actor: StaffActor,
    @Param('id') id: string,
    @Body() body: unknown,
  ): Promise<StaffAccount> {
    const reader = new BodyReader(body);
    const role = { role: reader.oneOf('role', STAFF_ROLES), ...readOptionalScope(reader) };
    return this.administration.changeRole(actor, parseUuid('id', id), reader.done(role));
  }

  @Post('staff/accounts/:id/2fa-reset')
  @HttpCode(200)
  @Access('staff')
  resetTwoFactor(
    @CurrentStaff() actor: StaffActor,
    @Param('id') id: string,
  ): Promise<StaffAccount> {
    return this.administration.resetTwoFactor(actor, parseUuid('id', id));
  }
}
