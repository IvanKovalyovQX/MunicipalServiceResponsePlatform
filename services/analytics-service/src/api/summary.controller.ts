import type { AnalyticsSummary } from '@msrp/contracts';
import { Controller, Get, Header, Inject, Query } from '@nestjs/common';
import type { Summaries } from '../application/summary.ts';
import { Access, StatisticsReader, type Reader } from './access.ts';
import { readSummaryRequest } from './requests.ts';

export const SUMMARIES = Symbol('SUMMARIES');

@Controller('api/v1/staff/analytics')
export class SummaryController {
  constructor(@Inject(SUMMARIES) private readonly summaries: Pick<Summaries, 'read'>) {}

  @Get('summary')
  @Access('statistics')
  @Header('Cache-Control', 'no-store')
  summary(
    @Query() query: Record<string, unknown>,
    @StatisticsReader() reader: Reader,
  ): Promise<AnalyticsSummary> {
    return this.summaries.read(readSummaryRequest(query, reader));
  }
}
