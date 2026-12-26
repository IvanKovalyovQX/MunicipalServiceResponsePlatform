import type { CitySettings } from '@msrp/contracts';
import { SETTING_FIELDS } from '@msrp/contracts/city-settings';
import type pg from 'pg';
import type { Refusal } from '../application/catalog.ts';
import type {
  SettingsChange,
  SettingsRecord,
  SettingsStore,
} from '../application/settings-admin.ts';
import type { INITIAL_SETTINGS } from '../domain/initial-data.ts';
import { inCity, writeAudit } from './admin-database.ts';
import { cityRefusal } from './city-refusal.ts';
import { ADMIN_WRITE_MS } from './postgres-category-store.ts';

const KEYS = {
  resolutionHours: 'resolution_hours',
  reopenWindowHours: 'reopen_window_hours',
  complaintsPerDay: 'complaints_per_day',
  maxPhotos: 'max_photos',
  maxPhotoBytes: 'max_photo_bytes',
  maxVideos: 'max_videos',
  maxVideoBytes: 'max_video_bytes',
} as const satisfies Record<keyof CitySettings, keyof typeof INITIAL_SETTINGS>;

/** As stored, without the ceiling that readers apply. Null when one is missing. */
async function readSettings(
  client: pg.Pool | pg.PoolClient,
  cityId: string,
): Promise<CitySettings | null> {
  const { rows } = await client.query<{ key: string; value: number }>(
    'SELECT key, value FROM setting WHERE city_id = $1',
    [cityId],
  );
  const stored = new Map(rows.map(({ key, value }) => [key, value]));
  if (SETTING_FIELDS.some((field) => !stored.has(KEYS[field]))) return null;
  const found = SETTING_FIELDS.map((field) => [field, stored.get(KEYS[field])]);
  return Object.fromEntries(found) as CitySettings;
}

export class PostgresSettingsStore implements SettingsStore {
  constructor(private readonly pool: pg.Pool) {}

  async read(cityId: string): Promise<CitySettings | Refusal> {
    const refusal = await cityRefusal(this.pool, cityId, { mustBePublished: true });
    return refusal ?? (await readSettings(this.pool, cityId)) ?? 'NOT_READY';
  }

  inCity<T>(cityId: string, work: (change: SettingsChange) => Promise<T>) {
    return inCity({ pool: this.pool, limitMs: ADMIN_WRITE_MS }, cityId, (client) =>
      work({
        current: () => readSettings(client, cityId),
        save: (change) => save(client, change),
      }),
    );
  }
}

async function save(client: pg.PoolClient, change: SettingsRecord): Promise<void> {
  const { actorId, cityId, after, at } = change;
  const fields = SETTING_FIELDS.filter((field) => after[field] !== undefined);
  await client.query(
    `UPDATE setting s SET value = wanted.value, updated_by = $4, updated_at = $5
     FROM unnest($2::text[], $3::integer[]) AS wanted (key, value)
     WHERE s.city_id = $1 AND s.key = wanted.key`,
    [cityId, fields.map((field) => KEYS[field]), fields.map((field) => after[field]), actorId, at],
  );
  await writeAudit(client, {
    ...change,
    ...{ entityType: 'SETTINGS', entityId: cityId, action: 'changed' },
  });
}
