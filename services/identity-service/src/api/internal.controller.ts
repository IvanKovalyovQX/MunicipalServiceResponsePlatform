import type { KeyObject } from 'node:crypto';
import type {
  IntrospectResult,
  Notice,
  ResidentContact,
  StaffNames,
} from '@msrp/contracts/internal';
import { parseUuid, signAssertion } from '@msrp/service-kit';
import { Body, Controller, Get, Header, HttpCode, Inject, Param, Post } from '@nestjs/common';
import type { Context } from '../application/context.ts';
import {
  accessRequestNotice,
  emailRequestNotice,
  residentContact,
} from '../application/notices.ts';
import { invalidFields, unauthenticated } from '../application/problems.ts';
import { introspect } from '../application/sessions.ts';
import { staffNames } from '../application/staff-records.ts';
import { Access } from './access.ts';
import { BodyReader } from './input.ts';
import { ASSERTION_PRIVATE_KEY, CONTEXT } from './tokens.ts';

const MAX_NAMES = 100;

/** Calls of other services. api-gateway never routes `/internal`. */
@Controller('internal')
export class InternalController {
  constructor(
    @Inject(CONTEXT) private readonly context: Context,
    @Inject(ASSERTION_PRIVATE_KEY) private readonly key: KeyObject,
  ) {}

  @Post('sessions/introspect')
  @HttpCode(200)
  @Access('gateway')
  async introspect(@Body() body: unknown): Promise<IntrospectResult> {
    const reader = new BodyReader(body);
    const { token, accountType, audience } = reader.done({
      token: reader.string('token'),
      accountType: reader.oneOf('accountType', ['RESIDENT', 'STAFF']),
      audience: reader.string('audience'),
    });
    const actor = await introspect(this.context, token, accountType);
    if (!actor) throw unauthenticated();
    return { assertion: signAssertion(actor, audience, this.key, this.context.clock) };
  }

  @Post('staff/names')
  @HttpCode(200)
  @Access('complaint')
  async names(@Body() body: unknown): Promise<StaffNames> {
    const reader = new BodyReader(body);
    const ids = reader.done(reader.uuids('ids'));
    if (ids.length === 0 || ids.length > MAX_NAMES || new Set(ids).size < ids.length) {
      throw invalidFields([{ field: 'ids', reason: 'INVALID' }]);
    }
    return { items: await staffNames(this.context.db, ids) };
  }

  @Get('email-requests/:id')
  @Access('notification')
  emailRequest(@Param('id') id: string): Promise<Notice> {
    return emailRequestNotice(this.context, parseUuid('id', id));
  }

  @Get('residents/:id/contact')
  @Header('Cache-Control', 'no-store')
  @Access('notification')
  contact(@Param('id') id: string): Promise<ResidentContact> {
    return residentContact(this.context, parseUuid('id', id));
  }

  @Get('access-requests/:id/notice')
  @Access('notification')
  accessRequest(@Param('id') id: string): Promise<Notice> {
    return accessRequestNotice(this.context, parseUuid('id', id));
  }
}
