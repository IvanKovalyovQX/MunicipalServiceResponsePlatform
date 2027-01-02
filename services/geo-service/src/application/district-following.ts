import type { Clock } from '@msrp/service-kit';
import {
  followRefusalOf,
  requestTime,
  waitsSince,
  type FollowFacts,
  type FollowRefusal,
  type WantedFollow,
} from '../domain/district-follow.ts';
import type { LocalizedText } from '../domain/map.ts';
import {
  findRunningJob,
  livingBorders,
  livingUpdate,
  type DeadJobs,
  type MapUpdateSnapshot,
} from './map-update.ts';
import { cityNotFound, conflict, districtConflict, districtNotFound } from './problems.ts';

/** As an entry of the log keeps it. */
export interface FollowState {
  readonly districtId: string;
  readonly name: LocalizedText;
  readonly manuallyEditedAt: Date | null;
  readonly followRequestedAt: Date | null;
}
export interface FollowChange {
  readonly action: 'DISTRICT_FOLLOW_REQUESTED' | 'DISTRICT_FOLLOW_WITHDRAWN';
  readonly before: FollowState;
  readonly after: FollowState;
  readonly actorId: string;
  readonly at: Date;
}
/** One transaction. The city, its districts, its draft and all map jobs stay as they are. */
export interface Following extends DeadJobs {
  /** Null for an unknown district, a hidden one or one of another city. */
  readonly facts: FollowFacts | null;
  readonly found: MapUpdateSnapshot;
  /** With its entry in the log. A report of the city that waits goes out of date. */
  save(change: FollowChange): Promise<void>;
}
export interface DistrictFollowStore {
  /** Null for an unknown city. */
  read(cityId: string): Promise<MapUpdateSnapshot | null>;
  /** All or nothing. Null for an unknown city. */
  following<T>(
    cityId: string,
    districtId: string,
    work: (following: Following) => Promise<T>,
  ): Promise<T | null>;
}

const jobRuns = () => conflict([{ field: 'mapJob', reason: 'INVALID' }]);

function refused(refusal: FollowRefusal) {
  switch (refusal) {
    case 'unknown-district':
      return districtNotFound();
    case 'stale':
      return districtConflict();
    case 'other-state':
      return conflict([{ field: 'district', reason: 'INVALID' }]);
    case 'no-osm-id':
      return conflict([{ field: 'osmId', reason: 'REQUIRED' }]);
    case 'no-source':
      return conflict([{ field: 'source', reason: 'REQUIRED' }]);
    case 'in-draft':
      return conflict([{ field: 'draft', reason: 'INVALID' }]);
  }
}

/**
 * ADM-04: the way back of an edited district to OpenStreetMap. Nothing that residents see changes
 * here: the next update of the map from the panel applies it.
 */
export class DistrictFollowing {
  constructor(
    private readonly store: DistrictFollowStore,
    private readonly clock: Clock,
  ) {}

  async change(
    cityId: string,
    districtId: string,
    wanted: WantedFollow,
    actorId: string,
  ): Promise<void> {
    // Without waiting for the city, which a job that publishes holds: that would be a 503.
    const before = await this.store.read(cityId);
    if (!before) throw cityNotFound();
    const now = this.clock.now();
    if (livingUpdate(before, now) || livingBorders(before, now)) throw jobRuns();

    const isKnown = await this.store.following(cityId, districtId, async (following) => {
      const { facts, found } = following;
      const at = this.clock.now();
      if (await findRunningJob(found, following, at)) throw jobRuns();
      const refusal = followRefusalOf(facts, wanted, found.city.hasSource);
      if (refusal) throw refused(refusal);
      const { editedAt, name } = facts!;
      const state = (followRequestedAt: Date | null): FollowState => ({
        ...{ districtId, name, manuallyEditedAt: editedAt, followRequestedAt },
      });
      await following.save({
        action: wanted.follow ? 'DISTRICT_FOLLOW_REQUESTED' : 'DISTRICT_FOLLOW_WITHDRAWN',
        before: state(waitsSince(facts!)),
        after: state(wanted.follow ? requestTime(editedAt!, at) : null),
        ...{ actorId, at },
      });
      return true;
    });
    if (!isKnown) throw cityNotFound();
  }
}
