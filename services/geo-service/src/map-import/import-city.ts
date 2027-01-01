import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { MAP_DATA_VERSION } from '../domain/map.ts';
import pg from 'pg';
import { systemClock } from '@msrp/service-kit';
import type { CityConfig, CityIdentity } from './domain/city.ts';
import { extractFeatures } from './domain/features.ts';
import type { OsmElement } from './domain/osm.ts';
import { mergeCity } from './publish.ts';
import { buildReport, districtChanges } from './report.ts';
import { stageCity } from './stage.ts';
import { buildTiles, uploadTiles } from './tiles.ts';

export const cacheDir = (name: string) =>
  fileURLToPath(new URL(`../../../../.cache/osm/${name}`, import.meta.url));

export async function withDatabase<T>(
  connectionString: string,
  work: (db: pg.Client) => Promise<T>,
): Promise<T> {
  const db = new pg.Client({ connectionString });
  await db.connect();
  try {
    return await work(db);
  } finally {
    await db.end();
  }
}

export async function inTransaction<T>(db: pg.Client, work: () => Promise<T>): Promise<T> {
  await db.query('BEGIN');
  try {
    const result = await work();
    await db.query('COMMIT');
    return result;
  } catch (error) {
    await db.query('ROLLBACK');
    throw error;
  }
}

export type PublishedState = 'CURRENT' | 'OUTDATED' | 'MISSING';

/** Outdated means published by an importer that did not write everything the services now need. */
export async function publishedState(db: pg.Client, cityId: string): Promise<PublishedState> {
  const { rows } = await db.query<{ data_version: number }>(
    'SELECT data_version FROM map_release WHERE city_id = $1 ORDER BY published_at DESC LIMIT 1',
    [cityId],
  );
  if (!rows[0]) return 'MISSING';
  return rows[0].data_version >= MAP_DATA_VERSION ? 'CURRENT' : 'OUTDATED';
}

/**
 * Imports a city unless its published data is current. If an update fails, the old map stays in
 * use, so the failure is reported and does not stop the caller. A first import must succeed.
 */
export async function ensureImported(
  { name }: CityIdentity,
  state: PublishedState,
  { repeat, work }: { repeat: string; work: () => Promise<void> },
): Promise<void> {
  if (state === 'CURRENT') {
    console.log(`${name.en}: the published map is up to date`);
    return;
  }
  if (state === 'MISSING') {
    console.log(`${name.en}: importing the map for the first time`);
    return work();
  }
  console.log(
    `${name.en}: updating the published map, because this version needs new data (search and object names)`,
  );
  try {
    await work();
  } catch (error) {
    console.warn(
      `WARNING: ${name.en} was not updated (${error instanceof Error ? error.message : 'unknown error'}).\n` +
        `The previous map stays in use, but search in this city does not work. Repeat with: ${repeat}`,
    );
  }
}

/** A city without a source of its own is made by the seed. */
export type ImportedCity = CityIdentity &
  Partial<Pick<CityConfig, 'osmRelationId' | 'districtAdminLevel'>>;

/** So that the map can be updated from the panel. What is known already is never overwritten. */
export async function saveSource(db: pg.ClientBase, city: ImportedCity): Promise<void> {
  if (city.osmRelationId === undefined || city.districtAdminLevel === undefined) return;
  await db.query(
    `UPDATE city SET osm_relation_id = $2, osm_district_level = $3
     WHERE id = $1 AND osm_relation_id IS NULL`,
    [city.id, city.osmRelationId, city.districtAdminLevel],
  );
}

/**
 * Stages the data and prints the report. With `publish`, also merges it and releases new tiles.
 * If any publishing step fails, the live map stays as it was.
 */
export async function importCity(
  db: pg.Client,
  city: ImportedCity,
  elements: readonly OsmElement[],
  { publish }: { publish: boolean },
): Promise<void> {
  // One import at a time: the staging tables are shared.
  await db.query(`SELECT pg_advisory_lock(hashtext('osm-import'))`);
  const features = extractFeatures(elements);
  if (features.districts.length === 0) throw new Error('The data has no districts');
  await inTransaction(db, () => stageCity(db, city.id, features));
  console.table(await buildReport(db, city.id));
  const changes = await districtChanges(db, city.id);
  if (changes.length > 0) {
    console.log('Changes of districts. Units of staff belong to districts:');
    console.table(changes);
  }
  if (!publish) {
    console.log('Nothing is published yet. Check the report and run again with --publish.');
    return;
  }
  await inTransaction(db, async () => {
    const now = systemClock.now();
    console.table(await mergeCity(db, city, now));
    await saveSource(db, city);
    const releaseId = randomUUID();
    const files = await buildTiles(db, city.id, releaseId, cacheDir(`tiles-${city.id}`));
    await uploadTiles(files);
    await db.query(
      'INSERT INTO map_release (id, city_id, published_at, data_version) VALUES ($1, $2, $3, $4)',
      [releaseId, city.id, now, MAP_DATA_VERSION],
    );
    console.log(`Published ${city.name.en}: ${files.size} tile archives`);
  });
}
