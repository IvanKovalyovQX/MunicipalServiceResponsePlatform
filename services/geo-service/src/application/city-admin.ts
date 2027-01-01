import { randomUUID } from 'node:crypto';
import type { Clock } from '@msrp/service-kit';
import {
  addCity,
  changeCity,
  isOtherSource,
  type CityAction,
  type CityContent,
  type ManagedCity,
  type NewCity,
  type OtherCity,
  type ReusedValues,
  type WantedCity,
} from '../domain/city-change.ts';
import type { MapSource } from '../domain/map-source.ts';
import { holdsSource, stateOf, type MapFacts, type UpdateTimes } from '../domain/map-update.ts';
import type { PageRequest } from '../domain/page.ts';
import { cityNotFound, conflict, invalidFields, versionConflict } from './problems.ts';

/** The source is there when the entry is about it. */
export type RecordedCity = CityContent & { readonly source?: MapSource };
/** ADM-10. */
export interface CityRecord {
  readonly actorId: string;
  readonly cityId: string;
  readonly action: CityAction;
  /** Null for a new city. */
  readonly before: RecordedCity | null;
  readonly after: RecordedCity;
  readonly at: Date;
}

/** One transaction. No city is added or changed at the same time. */
export interface CityAdding {
  /** All other cities, disabled ones too. */
  others(): Promise<OtherCity[]>;
  add(city: ManagedCity): Promise<void>;
  record(entry: CityRecord): Promise<void>;
}
export interface CityChange extends Omit<CityAdding, 'add'> {
  readonly known: ManagedCity;
  /** The last update of the map. From here on it stays as it is until the end. */
  mapUpdate(): Promise<{ readonly update: UpdateTimes | null; readonly facts: MapFacts }>;
  /** What was made from an older source must never be published. */
  dropMapUpdate(): Promise<void>;
  save(city: ManagedCity): Promise<void>;
}

export interface CityStore {
  /** Every city in the order of the IDs, one more than asked for when more follow. */
  list(page: PageRequest): Promise<ManagedCity[]>;
  /** All or nothing. */
  adding<T>(work: (adding: CityAdding) => Promise<T>): Promise<T>;
  /** All or nothing. Null for an unknown city. */
  inCity<T>(cityId: string, work: (change: CityChange) => Promise<T>): Promise<T | null>;
}

const contentOf = (
  { name, timezone, enabled, defaultLanguage, source }: ManagedCity,
  hasSource: boolean,
): RecordedCity => ({
  ...{ name, timezone, enabled, defaultLanguage },
  ...(hasSource && source && { source }),
});

const reused = ({ languages, isSourceReused }: ReusedValues) =>
  conflict([
    ...languages.map((language) => ({ field: `name.${language}`, reason: 'REUSED' as const })),
    ...(isSourceReused ? [{ field: 'source.boundary', reason: 'REUSED' as const }] : []),
  ]);
/** The field says what stands in the way. */
const REFUSED = { 'source-fixed': 'source', 'update-busy': 'mapUpdate', 'no-map': 'enabled' };

/** ADM-01: what a platform admin does with the cities. */
export class CityAdmin {
  constructor(
    private readonly store: CityStore,
    private readonly clock: Clock,
  ) {}

  list = (page: PageRequest) => this.store.list(page);

  add(wanted: NewCity, actorId: string): Promise<ManagedCity> {
    return this.store.adding(async (adding) => {
      const result = addCity(randomUUID(), wanted, await adding.others());
      if (result.kind === 'reused') throw reused(result);
      const { city } = result;
      await adding.add(city);
      await adding.record({
        ...{ actorId, cityId: city.id, action: 'created', before: null },
        ...{ after: contentOf(city, true), at: this.clock.now() },
      });
      return city;
    });
  }

  /** The city as it is afterwards. */
  async change(
    cityId: string,
    wanted: Omit<WantedCity, 'defaultLanguage'> & Partial<Pick<WantedCity, 'defaultLanguage'>>,
    actorId: string,
  ): Promise<ManagedCity> {
    const city = await this.store.inCity(cityId, async (change) => {
      const { known } = change;
      // An older panel does not know the language, and must not reset it.
      const defaultLanguage = wanted.defaultLanguage ?? known.defaultLanguage;
      const result = changeCity(
        known,
        { ...wanted, defaultLanguage },
        { others: await change.others(), isUpdateBusy: await this.isBusy(change, wanted) },
      );
      if (result.kind === 'stale') throw versionConflict();
      if (result.kind === 'wrong-zone') {
        throw invalidFields([{ field: 'timezone', reason: 'INVALID' }]);
      }
      if (result.kind === 'reused') throw reused(result);
      if (result.kind === 'same') return known;
      if (result.kind !== 'changed') {
        throw conflict([{ field: REFUSED[result.kind], reason: 'INVALID' }]);
      }
      const { city: next, action, isNewSource } = result;
      if (isNewSource) await change.dropMapUpdate();
      await change.save(next);
      const hasSource = isNewSource || action === 'opened';
      await change.record({
        ...{ actorId, cityId, action, at: this.clock.now() },
        ...{ before: contentOf(known, hasSource), after: contentOf(next, hasSource) },
      });
      return next;
    });
    if (!city) throw cityNotFound();
    return city;
  }

  /** Looked at only when it matters, because other admins wait meanwhile. */
  private async isBusy(
    change: CityChange,
    { source, version }: Pick<WantedCity, 'source' | 'version'>,
  ): Promise<boolean> {
    const { known } = change;
    if (version !== known.version || known.hasMap || !isOtherSource(known, source)) return false;
    const { update, facts } = await change.mapUpdate();
    return update !== null && holdsSource(stateOf(update, facts, this.clock.now()).state);
  }
}
