import type { AdminUnit, ChangeOverdueThreshold } from '@msrp/contracts';
import type { Clock } from '@msrp/service-kit';
import { thresholdChange } from '../domain/threshold.ts';
import type { Refusal } from './catalog.ts';
import type { AdminCall } from './category-admin.ts';
import { unavailable, unitNotFound, versionConflict } from './problems.ts';

interface ThresholdValue {
  readonly districtId: string;
  readonly unitId: string;
  readonly percent: number;
}
/** Recorded with the department: a unit has no entity type of its own. */
export interface ThresholdRecord {
  readonly entityType: 'DEPARTMENT';
  readonly entityId: string;
  readonly actorId: string;
  readonly cityId: string;
  readonly action: 'threshold_changed';
  readonly before: ThresholdValue;
  readonly after: ThresholdValue;
  readonly at: Date;
}

/** One transaction that has the city for itself. */
export interface ThresholdChange {
  /** Null for an unknown unit, and for one of a deleted department. */
  unit(id: string): Promise<AdminUnit | null>;
  set(id: string, percent: number): Promise<void>;
  record(entry: ThresholdRecord): Promise<void>;
}

export interface ThresholdStore {
  /** Null for an unknown unit, and in a city that is not published. */
  cityOf(unitId: string): Promise<string | null>;
  /** All or nothing. Changes of one city happen one after another. */
  inCity<T>(cityId: string, work: (change: ThresholdChange) => Promise<T>): Promise<T | Refusal>;
}

/** ANL-04: the share of overdue complaints that a platform admin accepts in a unit. */
export class ThresholdAdmin {
  constructor(
    private readonly store: ThresholdStore,
    private readonly clock: Clock,
  ) {}

  async change(
    unitId: string,
    wanted: ChangeOverdueThreshold,
    { staffId }: AdminCall,
  ): Promise<AdminUnit> {
    const cityId = await this.store.cityOf(unitId);
    if (cityId === null) throw unitNotFound();
    const saved = await this.store.inCity(cityId, async (change) => {
      // Read here: it can have changed while this change waited for the city.
      const known = await change.unit(unitId);
      if (!known) throw unitNotFound();
      const { districtId, departmentId, overdueThresholdPercent: current } = known;
      const step = thresholdChange(current, wanted);
      if (step === 'STALE') throw versionConflict('overdue threshold');
      if (step === 'SAME') return known;
      const { percent } = wanted;
      await change.set(unitId, percent);
      await change.record({
        ...{ entityType: 'DEPARTMENT', entityId: departmentId, action: 'threshold_changed' },
        ...{ actorId: staffId, cityId, at: this.clock.now() },
        before: { districtId, unitId, percent: current },
        after: { districtId, unitId, percent },
      });
      return (await change.unit(unitId)) ?? known;
    });
    if (typeof saved !== 'string') return saved;
    throw saved === 'NOT_READY' ? unavailable() : unitNotFound();
  }
}
