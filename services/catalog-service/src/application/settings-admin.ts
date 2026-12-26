import type { ChangeCitySettings, CitySettings } from '@msrp/contracts';
import type { Clock } from '@msrp/service-kit';
import { differing, isAllowed } from '../domain/city-settings.ts';
import type { Refusal } from './catalog.ts';
import type { AdminCall } from './category-admin.ts';
import { cityNotFound, invalidFields, unavailable, versionConflict } from './problems.ts';

export interface SettingsRecord {
  readonly actorId: string;
  readonly cityId: string;
  /** The changed settings only. */
  readonly before: Partial<CitySettings>;
  readonly after: Partial<CitySettings>;
  readonly at: Date;
}

/** One transaction that has the city for itself. */
export interface SettingsChange {
  /** Null when one is missing: there is no built-in value. */
  current(): Promise<CitySettings | null>;
  save(change: SettingsRecord): Promise<void>;
}

export interface SettingsStore {
  read(cityId: string): Promise<CitySettings | Refusal>;
  /** All or nothing. Changes of one city happen one after another. */
  inCity<T>(cityId: string, work: (change: SettingsChange) => Promise<T>): Promise<T | Refusal>;
}

const only = (settings: CitySettings, fields: readonly (keyof CitySettings)[]) =>
  Object.fromEntries(fields.map((field) => [field, settings[field]])) as Partial<CitySettings>;

/** ADM-08: the deadline, the reopening window and the limits of a city. */
export class SettingsAdmin {
  constructor(
    private readonly store: SettingsStore,
    private readonly clock: Clock,
  ) {}

  read = (cityId: string) => this.store.read(cityId);

  /** Complaints that exist keep their deadlines (SLA-05). */
  async change(
    cityId: string,
    { seen, wanted }: ChangeCitySettings,
    { staffId }: AdminCall,
  ): Promise<CitySettings> {
    const saved = await this.store.inCity(cityId, async (change) => {
      const stored = await change.current();
      if (!stored) throw unavailable();
      if (differing(seen, stored).length > 0) throw versionConflict('settings');
      const changed = differing(stored, wanted);
      if (changed.length === 0) return stored;
      // A stored value outside the range stays until the admin changes that one (D-12).
      const wrong = changed.filter((field) => !isAllowed(field, wanted[field]));
      if (wrong.length > 0) {
        throw invalidFields(
          wrong.map((field) => ({ field: `wanted.${field}`, reason: 'INVALID' })),
        );
      }
      await change.save({
        ...{ actorId: staffId, cityId, at: this.clock.now() },
        ...{ before: only(stored, changed), after: only(wanted, changed) },
      });
      return wanted;
    });
    if (typeof saved !== 'string') return saved;
    throw saved === 'NOT_READY' ? unavailable() : cityNotFound();
  }
}
