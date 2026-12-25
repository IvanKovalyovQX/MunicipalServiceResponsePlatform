import type {
  ComplaintHistoryPage,
  ComplaintSubscription,
  OwnComplaint,
  OwnComplaintPage,
  PublicComplaint,
  SimilarComplaintPage,
  SubmittedComplaint,
} from '@msrp/contracts';
import { CORRELATION_HEADER, parseUuid } from '@msrp/service-kit';
import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  Inject,
  Param,
  Post,
  Put,
  Query,
  Res,
} from '@nestjs/common';
import type { ComplaintReads } from '../application/complaint-reads.ts';
import { badRequest } from '../application/problems.ts';
import type { Submissions } from '../application/submissions.ts';
import { Access, CitizenId } from './access.ts';
import { answer } from './answer.ts';
import { readKey, readList, readSubmission } from './requests.ts';

export const SUBMISSIONS = Symbol('SUBMISSIONS');
export const READS = Symbol('READS');

type RawQuery = Record<string, unknown>;
const idOf = (value: string) => parseUuid('id', value).toLowerCase();

@Controller('api/v1')
export class ComplaintsController {
  constructor(
    @Inject(SUBMISSIONS) private readonly submissions: Submissions,
    @Inject(READS) private readonly reads: ComplaintReads,
  ) {}

  @Get('objects/:id/complaints')
  @Access('public')
  history(@Param('id') id: string, @Query() query: RawQuery): Promise<ComplaintHistoryPage> {
    return answer(this.reads.history(idOf(id), readList(query).page));
  }

  @Get('complaints/:id')
  @Access('public')
  publicPage(@Param('id') id: string): Promise<PublicComplaint> {
    return answer(this.reads.publicPage(idOf(id)));
  }

  @Post('complaints')
  @Access('resident')
  async submit(
    @CitizenId() citizenId: string,
    @Headers('idempotency-key') key: string | undefined,
    @Headers(CORRELATION_HEADER) correlationId: string,
    @Body() body: unknown,
    @Res({ passthrough: true }) res: { status(code: number): unknown },
  ): Promise<SubmittedComplaint> {
    const request = { citizenId, key: readKey(key), correlationId, content: readSubmission(body) };
    const { isNew, id, number } = await answer(this.submissions.submit(request));
    res.status(isNew ? 201 : 200);
    return { id, number };
  }

  @Get('complaints/:id/subscription')
  @Access('resident')
  subscription(
    @CitizenId() citizenId: string,
    @Param('id') id: string,
  ): Promise<ComplaintSubscription> {
    return answer(this.reads.subscription(citizenId, idOf(id)));
  }

  @Put('complaints/:id/subscription')
  @HttpCode(204)
  @Access('resident')
  subscribe(@CitizenId() citizenId: string, @Param('id') id: string): Promise<void> {
    return answer(this.reads.subscribe(citizenId, idOf(id)));
  }

  @Delete('complaints/:id/subscription')
  @HttpCode(204)
  @Access('resident')
  unsubscribe(@CitizenId() citizenId: string, @Param('id') id: string): Promise<void> {
    return answer(this.reads.unsubscribe(citizenId, idOf(id)));
  }

  @Get('me/complaints')
  @Access('resident')
  own(@CitizenId() citizenId: string, @Query() query: RawQuery): Promise<OwnComplaintPage> {
    const { page, ids } = readList(query, 'objectId');
    return answer(this.reads.own(citizenId, ids.objectId ?? null, page));
  }

  @Get('me/complaints/:id')
  @Access('resident')
  ownPage(@CitizenId() citizenId: string, @Param('id') id: string): Promise<OwnComplaint> {
    return answer(this.reads.ownPage(citizenId, idOf(id)));
  }

  @Get('me/similar-complaints')
  @Access('resident')
  similar(@CitizenId() citizenId: string, @Query() query: RawQuery): Promise<SimilarComplaintPage> {
    const { page, ids } = readList(query, 'objectId', 'categoryId');
    const { objectId, categoryId } = ids;
    if (!objectId || !categoryId) throw badRequest('objectId and categoryId are required');
    return answer(this.reads.similar(citizenId, objectId, categoryId, page));
  }
}
