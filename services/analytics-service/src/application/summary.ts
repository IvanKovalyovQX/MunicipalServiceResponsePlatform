import type { AnalyticsFigures, AnalyticsOverdue, AnalyticsSummary } from '@msrp/contracts';
import type { Clock } from '@msrp/service-kit';
import { isLate } from '../domain/freshness.ts';
import { historyState, type HistoryReading } from '../domain/history-state.ts';
import { dayAt, periodsAt, type Period } from '../domain/periods.ts';
import type { CityZones } from './city-zones.ts';
import type { Completeness } from './completeness.ts';
import { logError } from './log.ts';
import { invalid, notFound, unavailable } from './problems.ts';

type Range = Pick<Period, 'start' | 'end'>;

export interface CityFacts extends HistoryReading {
  readonly firstSubmittedAt: Date | null;
  readonly current: AnalyticsFigures;
  readonly previous: AnalyticsFigures;
  readonly overdueNow: AnalyticsOverdue;
}
export interface SummaryStore {
  /** Everything from one moment. */
  read(cityId: string, current: Range, previous: Range): Promise<CityFacts>;
}

export interface SummaryRequest {
  readonly cityId: string;
  /** Chosen by the caller, so it may not exist. The own city of staff does. */
  readonly isChosen: boolean;
  /** Has the format of a period. The present month when absent. */
  readonly period?: string | undefined;
}

/** The statistics of one city (ANL-01, ANL-02). */
export class Summaries {
  constructor(
    private readonly store: SummaryStore,
    private readonly zones: Pick<CityZones, 'zoneOf'>,
    private readonly completeness: Pick<Completeness, 'upToDateAt' | 'wasRefused'>,
    private readonly clock: Clock,
  ) {}

  async read({ cityId, isChosen, period }: SummaryRequest): Promise<AnalyticsSummary> {
    const zone = await this.zones.zoneOf(cityId);
    if (zone.timeZone === null) {
      throw isChosen && zone.reason === 'NOT_LISTED' ? notFound() : unavailable();
    }
    const { timeZone } = zone;
    const now = this.clock.now();
    const periods = periodsAt(period, now, timeZone);
    if (!periods) throw invalid('period');
    const { today, current, previous } = periods;
    // Before the facts are read: they may be newer than this, never older.
    const { upToDateAt, wasRefused } = this.completeness;
    const facts = await this.store.read(cityId, current, previous).catch((error: unknown) => {
      logError('the facts of a city could not be read', error);
      throw unavailable();
    });
    const history = historyState(facts, wasRefused);
    const { firstSubmittedAt } = facts;
    const figures =
      history === 'PREPARING'
        ? { firstDay: null, current: null, previous: null, overdueNow: null }
        : {
            firstDay: firstSubmittedAt && dayAt(firstSubmittedAt, timeZone),
            ...{ current: facts.current, previous: facts.previous, overdueNow: facts.overdueNow },
          };
    const { id, from, to, isUnfinished } = current;
    return {
      ...{ cityId, timezone: timeZone, today, period: { id, from, to, isUnfinished } },
      previousPeriod: { id: previous.id, from: previous.from, to: previous.to },
      ...figures,
      upToDateAt: upToDateAt?.toISOString() ?? null,
      isLate: isLate(upToDateAt, now),
      history,
    };
  }
}
