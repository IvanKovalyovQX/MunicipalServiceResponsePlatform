import { requireEnv } from '@msrp/service-kit';
import { migrateGeoDatabase } from 'geo-service/migrate';
import pg from 'pg';
import { extractFeatures } from '../src/domain/features.ts';
import type { OsmElement } from '../src/domain/osm.ts';
import { TEST_CITY } from '../src/domain/test-city.ts';
import { inTransaction } from '../src/import-city.ts';
import { mergeCity } from '../src/publish.ts';
import { stageCity } from '../src/stage.ts';

export const NOW = new Date('2026-12-24T12:00:00Z');
const TABLES =
  'city, district, geo_object, geo_object_source, map_release, osm_import.district, osm_import.object';

/** The suites empty the tables, so they must never run against another database. */
export const testDatabaseUrl = (): string => {
  const url = requireEnv('GEO_TEST_DATABASE_URL');
  if (new URL(url).pathname !== '/geo_test') throw new Error('Not a test database');
  return url;
};

export async function openTestDatabase(): Promise<pg.Client> {
  const connectionString = testDatabaseUrl();
  await migrateGeoDatabase(connectionString);
  const db = new pg.Client({ connectionString });
  await db.connect();
  return db;
}

export const emptyTables = (db: pg.Client) => db.query(`TRUNCATE ${TABLES}`);

export async function runImport(db: pg.Client, elements: OsmElement[], city = TEST_CITY) {
  await inTransaction(db, () => stageCity(db, city.id, extractFeatures(elements)));
  return inTransaction(db, () => mergeCity(db, city, NOW));
}

export const withTags = (
  elements: readonly OsmElement[],
  id: number,
  change: Readonly<Record<string, string>>,
): OsmElement[] =>
  elements.map((element) =>
    element.id === id ? { ...element, tags: { ...element.tags, ...change } } : element,
  );
