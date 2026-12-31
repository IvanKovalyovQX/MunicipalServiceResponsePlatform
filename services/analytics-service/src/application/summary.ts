import type { AnalyticsSummary } from '@msrp/contracts';
import type { CityStructure } from '@msrp/contracts/internal';
import type { Clock } from '@msrp/service-kit';
import {
  isFiltered,
  partsOf,
  strangersIn,
  wholeCity,
  type Choice,
  type Pair,
} from '../domain/breakdown.ts';
import { isLate } from '../domain/freshness.ts';
import { historyState, type HistoryReading } from '../domain/history-state.ts';
import { dayAt, periodsAt, type Period } from '../domain/periods.ts';
import type { CityStructures } from './city-structure.ts';
import type { CityZones } from './city-zones.ts';
import type { Completeness } from './completeness.ts';
import { logError } from './log.ts';
import { allInvalid, invalid, notFound, unavailable } from './problems.ts';

type Range = Pick<Period, 'start' | 'end'>;

export interface CityFacts extends HistoryReading {
  readonly firstSubmittedAt: Date | null;
  readonly pairs: readonly Pair[];
}
const NO_FIGURES = {
  ...{ firstDay: null, current: null, previous: null, overdueNow: null, breakdown: null },
};
export interface SummaryStore {
  /** Everything from one moment. */
  read(cityId: string, current: Range, previous: Range): Promise<CityFacts>;
}

export interface SummaryRequest extends Choice {
  readonly cityId: string;
  /** Chosen by the caller, so it may not exist. The own city of staff does. */
  readonly isChosen: boolean;
  /** Has the format of a period. The present month when absent. */
  readonly period?: string | undefined;
}

/** The statistics of one city, its districts and its departments (ANL-01, ANL-02). */
export class Summaries {
  constructor(
    private readonly store: SummaryStore,
    private readonly zones: Pick<CityZones, 'zoneOf'>,
    private readonly structures: Pick<CityStructures, 'structureOf' | 'readAgain'>,
    private readonly completeness: Pick<Completeness, 'upToDateAt' | 'wasRefused'>,
    private readonly clock: Clock,
  ) {}

  async read(request: SummaryRequest): Promise<AnalyticsSummary> {
    const { cityId, isChosen, period } = request;
    // At the same time: two services that hang must not cost twice the wait.
    const [zone, remembered] = await Promise.all([
      this.zones.zoneOf(cityId),
      this.structures.structureOf(cityId),
    ]);
    if (zone.timeZone === null) {
      throw isChosen && zone.reason === 'NOT_LISTED' ? notFound() : unavailable();
    }
    const { timeZone } = zone;
    const now = this.clock.now();
    const periods = periodsAt(period, now, timeZone);
    if (!periods) throw invalid('period');
    const structure = await this.structureWith(request, remembered);
    const { today, current, previous } = periods;
    // Before the facts are read: they may be newer than this, never older.
    const { upToDateAt, wasRefused } = this.completeness;
    const facts = await this.store.read(cityId, current, previous).catch((error: unknown) => {
      logError('the facts of a city could not be read', error);
      throw unavailable();
    });
    const history = historyState(facts, wasRefused);
    const { id, from, to, isUnfinished } = current;
    return {
      ...{ cityId, timezone: timeZone, today, period: { id, from, to, isUnfinished } },
      previousPeriod: { id: previous.id, from: previous.from, to: previous.to },
      ...(history === 'PREPARING' ? NO_FIGURES : this.figures(request, facts, structure, timeZone)),
      upToDateAt: upToDateAt?.toISOString() ?? null,
      isLate: isLate(upToDateAt, now),
      history,
    };
  }

  /** The chosen parts are of this city. Null while nothing is known, which only the city allows. */
  private async structureWith(
    request: SummaryRequest,
    remembered: CityStructure | null,
  ): Promise<CityStructure | null> {
    if (!isFiltered(request)) return remembered;
    if (!remembered) throw unavailable();
    if (strangersIn(request, remembered).length === 0) return remembered;
    const structure = (await this.structures.readAgain(request.cityId)) ?? remembered;
    const strangers = strangersIn(request, structure);
    if (strangers.length > 0) throw allInvalid(strangers);
    return structure;
  }

  private figures(
    request: SummaryRequest,
    { firstSubmittedAt, pairs }: CityFacts,
    structure: CityStructure | null,
    timeZone: string,
  ) {
    const parts = structure ? partsOf(pairs, structure, request) : wholeCity(pairs);
    const { hasUnknown, ...figures } = parts;
    // For the next answer. This one does not wait.
    if (hasUnknown) void this.structures.readAgain(request.cityId);
    return { firstDay: firstSubmittedAt && dayAt(firstSubmittedAt, timeZone), ...figures };
  }
}
