import type { CityStructure } from '@msrp/contracts/internal';
import type { Clock } from '@msrp/service-kit';
import { changedUnits, judgeUnits, type JudgedUnit, type UnitCounts } from '../domain/alerts.ts';
import { isLate } from '../domain/freshness.ts';
import type { CityStructures } from './city-structure.ts';
import type { Completeness } from './completeness.ts';
import { logError, logInfo } from './log.ts';
import { pause } from './pause.ts';

/** What one transaction sees. */
export interface ThresholdFacts {
  /** Null until a reading of the history has ended: the facts are not complete yet. */
  readonly lastReadAt: Date | null;
  readonly counts: readonly (UnitCounts & { readonly cityId: string })[];
  /** The units that are remembered as above their threshold. */
  readonly exceeded: ReadonlySet<string>;
}
export interface ThresholdChange extends JudgedUnit {
  readonly cityId: string;
}
export interface ThresholdStore {
  /** Cities with active complaints of a unit, or with a unit remembered as above. */
  cities(): Promise<string[]>;
  /**
   * In one transaction: reads the facts of these cities, saves what `decide` returns, and an event
   * for each unit that went above. Does nothing while another check runs. Returns what was saved.
   */
  update(
    cityIds: readonly string[],
    decide: (facts: ThresholdFacts) => ThresholdChange[],
    now: Date,
  ): Promise<ThresholdChange[]>;
}

/** Notices when a unit goes above its threshold or is no longer above it (ANL-05). */
export class ThresholdCheck {
  constructor(
    private readonly store: ThresholdStore,
    private readonly structures: Pick<CityStructures, 'newestOf'>,
    private readonly completeness: Pick<Completeness, 'upToDateAt'>,
    private readonly clock: Clock,
  ) {}

  /** What is not known changes nothing: neither a state nor an event is made of it (D-05). */
  async run(): Promise<void> {
    if (isLate(this.completeness.upToDateAt, this.clock.now())) return;
    const cityIds = await this.store.cities();
    const known = new Map<string, CityStructure>();
    await Promise.all(
      cityIds.map(async (cityId) => {
        const structure = await this.structures.newestOf(cityId);
        if (structure) known.set(cityId, structure);
      }),
    );
    if (known.size === 0) return;
    const decide = ({ lastReadAt, counts, exceeded }: ThresholdFacts): ThresholdChange[] => {
      if (lastReadAt === null) return [];
      const countsOf = Map.groupBy(counts, ({ cityId }) => cityId);
      return [...known].flatMap(([cityId, structure]) =>
        changedUnits(judgeUnits(countsOf.get(cityId) ?? [], structure), exceeded).map((unit) => ({
          ...{ ...unit, cityId },
        })),
      );
    };
    const saved = await this.store.update([...known.keys()], decide, this.clock.now());
    for (const { cityId, unitId, active, overdue, thresholdPercent, isExceeded } of saved) {
      logInfo(
        isExceeded
          ? 'a unit is above its overdue threshold'
          : 'a unit is no longer above its overdue threshold',
        { cityId, unitId, active, overdue, thresholdPercent },
      );
    }
  }
}

/** One check after another until `stopping`. A failed one stops nothing. */
export async function keepCheckingThresholds(
  check: Pick<ThresholdCheck, 'run'>,
  everyMs: number,
  stopping: AbortSignal,
): Promise<void> {
  while (!stopping.aborted) {
    try {
      await check.run();
    } catch (error) {
      logError('the overdue thresholds could not be checked', error);
    }
    await pause(everyMs, stopping);
  }
}
