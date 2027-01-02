import { randomUUID } from 'node:crypto';
import type { Clock } from '@msrp/service-kit';
import type { BoundaryFacts } from '../domain/boundary-draft.ts';
import {
  publicationRefusalOf,
  publicationStateOf,
  type PublicationFailure,
  type PublicationState,
  type WantedPublication,
} from '../domain/boundary-publication.ts';
import type { LocalizedText } from '../domain/map.ts';
import { isAnswering, stateOf } from '../domain/map-update.ts';
import { refused } from './boundary-draft.ts';
import {
  findRunningJob,
  livingBorders,
  livingUpdate,
  type DeadJobs,
  type MapUpdateSnapshot,
  type StoredPublication,
} from './map-update.ts';
import { cityNotFound, conflict } from './problems.ts';

export interface NewPublication {
  readonly id: string;
  readonly confirmedBy: string;
  readonly at: Date;
  readonly wanted: WantedPublication;
}
/** One transaction. The city, its draft and all map jobs stay as they are until its end. */
export interface Confirming extends DeadJobs {
  readonly facts: BoundaryFacts;
  readonly found: MapUpdateSnapshot;
  /** Takes the place of the last one of the city. */
  confirm(publication: NewPublication): Promise<void>;
}

export interface BoundaryPublicationStore {
  /** Null for an unknown city. */
  read(cityId: string): Promise<MapUpdateSnapshot | null>;
  /** All or nothing. Null for an unknown city. */
  confirming<T>(cityId: string, work: (confirming: Confirming) => Promise<T>): Promise<T | null>;
}

export interface BoundaryPublicationView {
  readonly cityId: string;
  readonly processAnswers: boolean;
  /** An update of a map in any city, or a publication of borders in another one. */
  readonly otherJob: { readonly cityId: string; readonly name: LocalizedText } | null;
  /** The report of an update of this city, which a publication would put out of date. */
  readonly reportWaits: boolean;
  readonly publication:
    | (StoredPublication & {
        readonly state: PublicationState;
        readonly failureCode: PublicationFailure | null;
      })
    | null;
}

const jobRuns = () => conflict([{ field: 'mapJob', reason: 'INVALID' }]);

/**
 * ADM-11: what a platform admin does to put a saved draft on the map of residents. Nothing is
 * counted or drawn here: the import process publishes what was confirmed, or nothing.
 */
export class BoundaryPublications {
  constructor(
    private readonly store: BoundaryPublicationStore,
    private readonly clock: Clock,
  ) {}

  async read(cityId: string): Promise<BoundaryPublicationView> {
    const found = await this.store.read(cityId);
    if (!found) throw cityNotFound();
    const now = this.clock.now();
    const { city, facts, update, seenAt } = found;
    const { last } = found.borders;
    const borders = livingBorders(found, now);
    const other = livingUpdate(found, now) ?? (borders?.cityId === city.id ? null : borders);
    return {
      ...{ cityId: city.id, processAnswers: isAnswering(seenAt, now) },
      otherJob: other && { cityId: other.cityId, name: other.cityName },
      reportWaits:
        update !== null &&
        stateOf(update, facts, now).state === 'READY' &&
        update.report?.upToDate === false,
      publication: last && { ...last, ...publicationStateOf(last, now) },
    };
  }

  async confirm(
    cityId: string,
    wanted: WantedPublication,
    actorId: string,
  ): Promise<BoundaryPublicationView> {
    // Without waiting for the city, which a running publication holds: that would be a 503.
    const before = await this.store.read(cityId);
    if (!before) throw cityNotFound();
    if (livingBorders(before, this.clock.now())?.cityId === cityId) throw jobRuns();

    const isKnown = await this.store.confirming(cityId, async ({ facts, found, ...change }) => {
      const now = this.clock.now();
      const refusal = publicationRefusalOf(facts, wanted);
      if (refusal?.kind === 'other-release') {
        throw conflict([{ field: 'releaseId', reason: 'INVALID' }]);
      }
      if (refusal) throw refused(refusal);
      if (await findRunningJob(found, change, now)) throw jobRuns();
      // It could not be cancelled, and nobody would publish it.
      if (!isAnswering(found.seenAt, now)) {
        throw conflict([{ field: 'importProcess', reason: 'INVALID' }]);
      }
      await change.confirm({ id: randomUUID(), confirmedBy: actorId, at: now, wanted });
      return true;
    });
    if (!isKnown) throw cityNotFound();
    return this.read(cityId);
  }
}
