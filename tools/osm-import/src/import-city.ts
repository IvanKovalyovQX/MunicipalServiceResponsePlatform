import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import type { CityIdentity } from './domain/city.ts';
import { extractFeatures } from './domain/features.ts';
import type { OsmElement } from './domain/osm.ts';
import { mergeCity } from './publish.ts';
import { buildReport } from './report.ts';
import { stageCity } from './stage.ts';
import { buildTiles, uploadTiles } from './tiles.ts';

export const cacheDir = (name: string) =>
  fileURLToPath(new URL(`../../../.cache/osm/${name}`, import.meta.url));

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

export async function isPublished(db: pg.Client, cityId: string): Promise<boolean> {
  const { rowCount } = await db.query('SELECT 1 FROM map_release WHERE city_id = $1 LIMIT 1', [
    cityId,
  ]);
  return rowCount === 1;
}

/**
 * Stages the data and prints the report. With `publish`, also merges it and releases new tiles.
 * If any publishing step fails, the live map stays as it was.
 */
export async function importCity(
  db: pg.Client,
  city: CityIdentity,
  elements: readonly OsmElement[],
  { publish }: { publish: boolean },
): Promise<void> {
  // One import at a time: the staging tables are shared.
  await db.query(`SELECT pg_advisory_lock(hashtext('osm-import'))`);
  const features = extractFeatures(elements);
  if (features.districts.length === 0) throw new Error('The data has no districts');
  await inTransaction(db, () => stageCity(db, city.id, features));
  console.table(await buildReport(db, city.id));
  if (!publish) {
    console.log('Nothing is published yet. Check the report and run again with --publish.');
    return;
  }
  await inTransaction(db, async () => {
    const now = new Date();
    console.table(await mergeCity(db, city, now));
    const releaseId = randomUUID();
    const files = await buildTiles(db, city.id, releaseId, cacheDir(`tiles-${city.id}`));
    await uploadTiles(files);
    await db.query('INSERT INTO map_release (id, city_id, published_at) VALUES ($1, $2, $3)', [
      releaseId,
      city.id,
      now,
    ]);
    console.log(`Published ${city.name.en}: ${files.size} tile archives`);
  });
}
