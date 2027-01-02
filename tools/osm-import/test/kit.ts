import { requireEnv } from '@msrp/service-kit';
import { migrateGeoDatabase } from 'geo-service/migrate';
import pg from 'pg';
import { extractFeatures } from 'geo-service/map-import/domain/features';
import type { OsmElement } from 'geo-service/map-import/domain/osm';
import { TEST_CITY } from 'geo-service/map-import/domain/test-city';
import { inTransaction } from 'geo-service/map-import/import-city';
import { mergeCity } from 'geo-service/map-import/publish';
import { stageCity } from 'geo-service/map-import/stage';

export const NOW = new Date('2026-12-24T12:00:00Z');
const TABLES =
  'city, district, geo_object, geo_object_source, map_release, boundary_draft, boundary_draft_district, osm_import.district, osm_import.object';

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
