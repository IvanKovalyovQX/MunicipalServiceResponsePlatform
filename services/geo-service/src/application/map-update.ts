import { randomUUID } from 'node:crypto';
import type { Clock } from '@msrp/service-kit';
import type { MapReport } from '../domain/map-report.ts';
import type { LocalizedText } from '../domain/map.ts';
import {
  isAnswering,
  isRunning,
  stateOf,
  type FailureCode,
  type MapFacts,
  type UpdateState,
  type UpdateTimes,
} from '../domain/map-update.ts';
import { cityNotFound, notPossible, updateNotFound } from './problems.ts';

export interface StoredMapUpdate extends UpdateTimes {
  readonly id: string;
  readonly startedBy: string;
  readonly waitingForImport: boolean;
  readonly failureDistricts: readonly LocalizedText[] | null;
  readonly report: MapReport | null;
}

export interface MapUpdateSnapshot {
  readonly city: {
    readonly id: string;
    readonly name: LocalizedText;
    readonly enabled: boolean;
    readonly hasSource: boolean;
    readonly mapPublishedAt: Date | null;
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
}

export interface MapUpdateStore {
  /** Null for an unknown city. */
  read(cityId: string): Promise<MapUpdateSnapshot | null>;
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

/** ADM-01: what a platform admin does with the map of a city. Nothing live is changed here. */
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
      const { running, update } = found;
      if (running) {
        const { state, failureCode } = stateOf(running, found.facts, now);
        if (isRunning(state)) throw notPossible('Another update of a map is running');
        await change.fail(running.id, failureCode ?? 'INTERNAL', now);
      }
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
      if (!isRunning(state) && state !== 'READY') throw notPossible('The update has ended');
      await change.cancel(updateId, now);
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
