import type { ChangeCity, LocalizedText } from '@msrp/contracts';
import type { Clock } from '@msrp/service-kit';
import {
  changeCity,
  type CityAction,
  type CityContent,
  type ManagedCity,
} from '../domain/city-change.ts';
import type { PageRequest } from '../domain/page.ts';
import { cityNotFound, conflict, invalidFields, versionConflict } from './problems.ts';

/** ADM-10. */
export interface CityRecord {
  readonly actorId: string;
  readonly cityId: string;
  readonly action: CityAction;
  readonly before: CityContent;
  readonly after: CityContent;
  readonly at: Date;
}

/** One transaction. No other change of a city happens at the same time. */
export interface CityChange {
  readonly known: ManagedCity;
  /** The names of all other cities, disabled ones too. */
  otherNames(): Promise<LocalizedText[]>;
  save(city: ManagedCity): Promise<void>;
  record(entry: CityRecord): Promise<void>;
}

export interface CityStore {
  /** Every city in the order of the IDs, one more than asked for when more follow. */
  list(page: PageRequest): Promise<ManagedCity[]>;
  /** All or nothing. Null for an unknown city. */
  inCity<T>(cityId: string, work: (change: CityChange) => Promise<T>): Promise<T | null>;
}

const contentOf = ({ name, timezone, enabled, defaultLanguage }: ManagedCity): CityContent => ({
  ...{ name, timezone, enabled, defaultLanguage },
});

/** ADM-01: what a platform admin does with the cities. */
export class CityAdmin {
  constructor(
    private readonly store: CityStore,
    private readonly clock: Clock,
  ) {}

  list = (page: PageRequest) => this.store.list(page);

  /** The city as it is afterwards. */
  async change(cityId: string, wanted: ChangeCity, actorId: string): Promise<ManagedCity> {
    const city = await this.store.inCity(cityId, async (change) => {
      const { known } = change;
      // An older panel does not know the language, and must not reset it.
      const defaultLanguage = wanted.defaultLanguage ?? known.defaultLanguage;
      const result = changeCity(known, { ...wanted, defaultLanguage }, await change.otherNames());
      if (result.kind === 'stale') throw versionConflict();
      if (result.kind === 'wrong-zone') {
        throw invalidFields([{ field: 'timezone', reason: 'INVALID' }]);
      }
      if (result.kind === 'reused') {
        throw conflict(
          result.languages.map((language) => ({ field: `name.${language}`, reason: 'REUSED' })),
        );
      }
      if (result.kind === 'same') return known;
      const { city: next, action } = result;
      await change.save(next);
      await change.record({
        ...{ actorId, cityId, action, before: contentOf(known), after: contentOf(next) },
        at: this.clock.now(),
      });
      return next;
    });
    if (!city) throw cityNotFound();
    return city;
  }
}
