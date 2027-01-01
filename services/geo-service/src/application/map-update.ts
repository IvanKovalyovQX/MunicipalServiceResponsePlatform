import { randomUUID } from 'node:crypto';
import type { Clock } from '@msrp/service-kit';
import { warningsOf, type MapReport } from '../domain/map-report.ts';
import type { LocalizedText } from '../domain/map.ts';
import {
  canCancel,
  isAnswering,
  isRunning,
  stateOf,
  type FailureCode,
  type MapFacts,
  type UpdateState,
  type UpdateTimes,
} from '../domain/map-update.ts';
import type { EffectBasis } from './map-effects.ts';
import { cityNotFound, notPossible, updateNotFound } from './problems.ts';

export interface StoredMapUpdate extends UpdateTimes {
  readonly id: string;
  readonly startedBy: string;
  readonly confirmedBy: string | null;
  readonly waitingForImport: boolean;
  readonly failureDistricts: readonly LocalizedText[] | null;
  readonly report: MapReport | null;
  /** Objects that are too small to be drawn. Known after the publication. */
  readonly notDrawn: number | null;
}

export interface MapUpdateSnapshot {
  readonly city: {
    readonly id: string;
    readonly name: LocalizedText;
    readonly enabled: boolean;
    readonly hasSource: boolean;
    readonly mapPublishedAt: Date | null;
    /** Made for an older version. The search of the city does not work then. */
    readonly isMapOutdated: boolean;
  };
  readonly facts: MapFacts;
  readonly update: StoredMapUpdate | null;
  /** The one stored as running on the whole platform, in this city or another. */
  readonly running: (UpdateTimes & { id: string; cityId: string; cityName: LocalizedText }) | null;
  /** The last sign of life of the import process. */
  readonly seenAt: Date | null;
}

export interface MapUpdateChange {
  readonly found: MapUpdateSnapshot;
  fail(updateId: string, code: FailureCode, at: Date): Promise<void>;
  /** Takes the place of the last update of the city. */
  start(update: { id: string; startedBy: string; at: Date }): Promise<void>;
  cancel(updateId: string, at: Date): Promise<void>;
  confirm(updateId: string, by: { actorId: string; at: Date }): Promise<void>;
}

export interface MapUpdateStore {
  /** Null for an unknown city. */
  read(cityId: string): Promise<MapUpdateSnapshot | null>;
  /** Null for an unknown update, or one without a report. */
  effects(updateId: string): Promise<EffectBasis | null>;
  /** All or nothing, one after another on the whole platform. Null for an unknown city. */
  inCity<T>(cityId: string, work: (change: MapUpdateChange) => Promise<T>): Promise<T | null>;
}

export interface MapUpdateView {
  readonly snapshot: MapUpdateSnapshot;
  readonly processAnswers: boolean;
  readonly runningElsewhere: { readonly cityId: string; readonly name: LocalizedText } | null;
  readonly state: UpdateState | null;
  readonly failureCode: FailureCode | null;
}

/** One at a time. What already counts as failed is saved so, or it would hold the only place. */
async function refuseRunning(
  { running, facts }: MapUpdateSnapshot,
  change: Pick<MapUpdateChange, 'fail'>,
  now: Date,
): Promise<void> {
  if (!running) return;
  const { state, failureCode } = stateOf(running, facts, now);
  if (isRunning(state)) throw notPossible('Another update of a map is running');
  await change.fail(running.id, failureCode ?? 'INTERNAL', now);
}

/**
 * ADM-01: what a platform admin does with the map of a city. Nothing live is changed here: a
 * confirmed update is published by the import process.
 */
export class MapUpdates {
  constructor(
    private readonly store: MapUpdateStore,
    private readonly clock: Clock,
  ) {}

  async read(cityId: string): Promise<MapUpdateView> {
    const snapshot = await this.store.read(cityId);
    if (!snapshot) throw cityNotFound();
    return this.view(snapshot);
  }

  async start(cityId: string, actorId: string): Promise<MapUpdateView> {
    const isKnown = await this.store.inCity(cityId, async ({ found, ...change }) => {
      const now = this.clock.now();
      if (!found.city.hasSource) throw notPossible('The city has no source of map data');
      const { update } = found;
      await refuseRunning(found, change, now);
      const isWaiting =
        update !== null &&
        stateOf(update, found.facts, now).state === 'READY' &&
        !update.report?.upToDate;
      if (isWaiting) throw notPossible('The city has a report that waits');
      await change.start({ id: randomUUID(), startedBy: actorId, at: now });
      return true;
    });
    if (!isKnown) throw cityNotFound();
    return this.read(cityId);
  }

  async cancel(cityId: string, updateId: string): Promise<MapUpdateView> {
    const isKnown = await this.store.inCity(cityId, async ({ found, ...change }) => {
      const now = this.clock.now();
      const { update } = found;
      if (update?.id !== updateId) throw updateNotFound();
      const { state } = stateOf(update, found.facts, now);
      if (!canCancel(state)) throw notPossible('The update can no longer be cancelled');
      await change.cancel(updateId, now);
      return true;
    });
    if (!isKnown) throw cityNotFound();
    return this.read(cityId);
  }

  /** From here on nobody can stop it: the import process publishes exactly what was reported. */
  async confirm(
    cityId: string,
    updateId: string,
    { actorId, isReviewed }: { actorId: string; isReviewed: boolean },
  ): Promise<MapUpdateView> {
    const isKnown = await this.store.inCity(cityId, async ({ found, ...change }) => {
      const now = this.clock.now();
      const { update, facts, seenAt } = found;
      if (update?.id !== updateId) throw updateNotFound();
      if (stateOf(update, facts, now).state !== 'READY' || !update.report) {
        throw notPossible('The update has no report that waits');
      }
      if (update.report.upToDate) throw notPossible('The report has no changes');
      await refuseRunning(found, change, now);
      // It could not be cancelled, and nobody would publish it.
      if (!isAnswering(seenAt, now)) throw notPossible('The import process does not answer');
      if (!isReviewed && warningsOf(update.report).length > 0) {
        throw notPossible('The warnings of the report were not reviewed');
      }
      await change.confirm(updateId, { actorId, at: now });
      return true;
    });
    if (!isKnown) throw cityNotFound();
    return this.read(cityId);
  }

  private view(snapshot: MapUpdateSnapshot): MapUpdateView {
    const now = this.clock.now();
    const { city, facts, running, seenAt, update } = snapshot;
    const isElsewhere =
      running !== null &&
      running.cityId !== city.id &&
      isRunning(stateOf(running, facts, now).state);
    const found = update && stateOf(update, facts, now);
    return {
      snapshot,
      processAnswers: isAnswering(seenAt, now),
      runningElsewhere: isElsewhere ? { cityId: running.cityId, name: running.cityName } : null,
      state: found?.state ?? null,
      failureCode: found?.failureCode ?? null,
    };
  }
}
