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
import {
  isPublishing,
  publicationStateOf,
  type PublicationFailure,
  type PublicationTimes,
} from '../domain/boundary-publication.ts';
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

/** A publication of district borders. */
export interface StoredPublication extends PublicationTimes {
  readonly id: string;
  readonly confirmedBy: string;
  readonly waitingForImport: boolean;
  /** Set when it ended. */
  readonly finishedAt: Date | null;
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
  readonly borders: {
    /** The last one of the city. */
    readonly last: StoredPublication | null;
    /** The one stored as running on the whole platform, in this city or another. */
    readonly running:
      (StoredPublication & { readonly cityId: string; readonly cityName: LocalizedText }) | null;
  };
  /** The last sign of life of the import process. */
  readonly seenAt: Date | null;
}

/** Saves what already counts as failed. */
export interface DeadJobs {
  fail(updateId: string, code: FailureCode, at: Date): Promise<void>;
  failBorders(publicationId: string, code: PublicationFailure, at: Date): Promise<void>;
}

export interface MapUpdateChange extends DeadJobs {
  readonly found: MapUpdateSnapshot;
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
  /** District borders of this city are being published. */
  readonly bordersPublishing: boolean;
  readonly state: UpdateState | null;
  readonly failureCode: FailureCode | null;
}

/** The publication of borders that runs now, in any city. */
export function livingBorders({ borders: { running } }: MapUpdateSnapshot, now: Date) {
  return running && isPublishing(publicationStateOf(running, now).state) ? running : null;
}
/** The update of a map that runs now, in any city. */
export function livingUpdate({ running, facts }: MapUpdateSnapshot, now: Date) {
  return running && isRunning(stateOf(running, facts, now).state) ? running : null;
}

/**
 * One map job at a time, an update or a publication of borders. What already counts as failed is
 * saved so, or it would hold the only place.
 */
export async function findRunningJob(
  found: MapUpdateSnapshot,
  dead: DeadJobs,
  now: Date,
): Promise<'update' | 'borders' | null> {
  if (livingUpdate(found, now)) return 'update';
  if (livingBorders(found, now)) return 'borders';
  const { running, facts, borders } = found;
  if (running) {
    await dead.fail(running.id, stateOf(running, facts, now).failureCode ?? 'INTERNAL', now);
  }
  if (borders.running) {
    const { failureCode } = publicationStateOf(borders.running, now);
    await dead.failBorders(borders.running.id, failureCode ?? 'INTERNAL', now);
  }
  return null;
}
async function refuseRunning(found: MapUpdateSnapshot, dead: DeadJobs, now: Date): Promise<void> {
  const job = await findRunningJob(found, dead, now);
  if (job === 'update') throw notPossible('Another update of a map is running');
  if (job === 'borders') throw notPossible('District borders are being published');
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
    const { city, facts, seenAt, update } = snapshot;
    const borders = livingBorders(snapshot, now);
    const elsewhere = [livingUpdate(snapshot, now), borders].find(
      (job) => job && job.cityId !== city.id,
    );
    const found = update && stateOf(update, facts, now);
    return {
      snapshot,
      processAnswers: isAnswering(seenAt, now),
      runningElsewhere: elsewhere ? { cityId: elsewhere.cityId, name: elsewhere.cityName } : null,
      bordersPublishing: borders?.cityId === city.id,
      state: found?.state ?? null,
      failureCode: found?.failureCode ?? null,
    };
  }
}
