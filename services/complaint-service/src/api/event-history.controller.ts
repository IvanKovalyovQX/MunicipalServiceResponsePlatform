import type { ComplaintEventPage } from '@msrp/contracts/internal';
import { isUuid } from '@msrp/service-kit';
import { Controller, Get, Header, Inject, Query } from '@nestjs/common';
import type { EventHistory } from '../application/event-history.ts';
import { badRequest } from '../application/problems.ts';
import { Access } from './access.ts';
import { answer } from './answer.ts';
import type { RawQuery } from './requests.ts';

export const EVENT_HISTORY = Symbol('EVENT_HISTORY');
const MOST = 500;

/** The call of analytics-service. api-gateway never routes `/internal`. */
@Controller('internal/events')
export class EventHistoryController {
  constructor(@Inject(EVENT_HISTORY) private readonly history: EventHistory) {}

  @Get('complaints')
  @Header('Cache-Control', 'no-store')
  @Access('analytics')
  complaints(@Query() query: RawQuery): Promise<ComplaintEventPage> {
    const { after = null, limit = String(MOST), ...rest } = query;
    if (Object.keys(rest).length > 0) throw badRequest('Unknown query parameter');
    if (after !== null && !isUuid(after)) throw badRequest('after must be a UUID');
    const count = typeof limit === 'string' && /^\d{1,3}$/.test(limit) ? Number(limit) : 0;
    if (count < 1 || count > MOST) throw badRequest(`limit must be from 1 to ${MOST}`);
    return answer(this.history.read(after, count));
  }
}
