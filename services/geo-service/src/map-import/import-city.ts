import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { MAP_DATA_VERSION } from '../domain/map.ts';
import pg from 'pg';
import { systemClock } from '@msrp/service-kit';
import type { CityConfig, CityIdentity } from './domain/city.ts';
import { holdBoundary } from './boundary.ts';
import { countChanges } from './count.ts';
import { extractFeatures } from './domain/features.ts';
import type { OsmElement } from './domain/osm.ts';
import type { KeptDistricts } from './kept-districts.ts';
import { matchObjects, mergeCity } from './publish.ts';
import { stateOfRelease, type KnownRelease, type PublishedState } from './import-state.ts';
import { buildReport, districtChanges } from './report.ts';
import { UpdateFailure } from './source-check.ts';
import { stageCity } from './stage.ts';
import { buildTiles, uploadTiles } from './tiles.ts';

export { ensureImported, type PublishedState } from './import-state.ts';

export const cacheDir = (name: string) =>
  fileURLToPath(new URL(`../../../../.cache/osm/${name}`, import.meta.url));

export async function withDatabase<T>(
  connectionString: string,
  work: (db: pg.Client) => Promise<T>,
): Promise<T> {
  const db = new pg.Client({ connectionString });
  // A connection lost between two queries would end the process. The next query fails instead.
  db.on('error', () => undefined);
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

/** The newest one of a city. */
export async function newestRelease(db: pg.Client, cityId: string): Promise<KnownRelease | null> {
  const { rows } = await db.query<KnownRelease>(
    `SELECT id, data_version AS "dataVersion", update_id AS "updateId", data_date AS "dataDate",
       data_release_id AS "dataReleaseId"
     FROM map_release WHERE city_id = $1 ORDER BY published_at DESC LIMIT 1`,
    [cityId],
  );
  return rows[0] ?? null;
}

export const publishedState = async (db: pg.Client, cityId: string): Promise<PublishedState> =>
  stateOfRelease(await newestRelease(db, cityId));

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

/** The update from the panel that the data came from. A new version publishes that data again. */
export interface MapOrigin {
  readonly updateId: string;
  readonly dataDate: Date | null;
}
export interface ImportOptions {
  readonly publish: boolean;
  /** The name of the city in the command, for the saved download. */
  readonly downloadName?: string;
  readonly origin?: MapOrigin | null;
  /** The newest release that the caller knew when it chose the data. Undefined: it knew nothing. */
  readonly decidedOn: string | null | undefined;
  /** Refuses what the panel refuses, and a district that would go: nobody looks at the report. */
  readonly isUnattended?: boolean;
}

/** Units of staff belong to districts, so a new reading of old data must not empty one unseen. */
async function checkDistricts(db: pg.ClientBase, cityId: string): Promise<void> {
  await matchObjects(db, cityId);
  // As before a publication: without it the planner compares every pair of rows.
  await db.query('ANALYZE osm_import.object');
  const { hasDistricts, hasObjects, emptied, effects } = await countChanges(db, cityId, {
    ...{ dataDate: null, mapPublishedAt: null, sourceName: null, isMapOutdated: true },
  });
  if (!hasDistricts) throw new Error('The data has no districts');
  const lost = [...emptied, ...effects.goneDistricts.map(({ name }) => name)];
  if (lost.length > 0) {
    throw new Error(
      `These districts would be gone or empty: ${lost.map(({ en }) => en).join(', ')}`,
    );
  }
  if (!hasObjects) throw new Error('The data has no objects');
}

/** What a job says by a code, a person reads here. */
async function stage(
  db: pg.Client,
  cityId: string,
  features: ReturnType<typeof extractFeatures>,
): Promise<KeptDistricts> {
  try {
    return await inTransaction(db, async () => {
      const kept = await stageCity(db, cityId, features);
      const { rows } = await db.query<{ isEmpty: boolean }>(
        `SELECT NOT EXISTS (SELECT 1 FROM osm_import.district WHERE city_id = $1) AS "isEmpty"`,
        [cityId],
      );
      if (rows[0]?.isEmpty) throw new Error('The data has no districts');
      return kept;
    });
  } catch (error) {
    if (!(error instanceof UpdateFailure) || error.code !== 'DISTRICT_NAME_TAKEN') throw error;
    throw new Error(
      'OpenStreetMap gives the name of a district with edited borders to another district: ' +
        error.districts.map(({ en }) => en).join(', '),
      { cause: error },
    );
  }
}

/** Districts with edited borders stay, so a person should know where OSM differs. */
async function printKept(db: pg.Client, kept: KeptDistricts): Promise<void> {
  if (kept.size === 0) return;
  const { rows } = await db.query<{ id: string; name: string }>(
    `SELECT id, name ->> 'uk' AS name FROM district WHERE id = ANY($1) ORDER BY 2`,
    [[...kept.keys()]],
  );
  console.log('Districts with edited borders are kept:');
  console.table(
    rows.map(({ id, name }) => {
      const { isGone, otherName, otherBoundary } = kept.get(id)!;
      const isSame = !otherName && !otherBoundary;
      return {
        district: name,
        osm: isGone ? 'not in OpenStreetMap' : isSame ? 'same' : 'different',
      };
    }),
  );
}

/**
 * Stages the data and prints the report. With `publish`, also merges it and releases new tiles.
 * If any publishing step fails, the live map stays as it was. Returns the new release, if any.
 */
export async function importCity(
  db: pg.Client,
  city: ImportedCity,
  elements: readonly OsmElement[],
  { publish, downloadName, origin = null, decidedOn, isUnattended = false }: ImportOptions,
): Promise<string | null> {
  // One import at a time: the staging tables are shared.
  await db.query(`SELECT pg_advisory_lock(hashtext('osm-import'))`);
  // The wait can be as long as a publication from the panel, whose map must not be replaced unseen.
  if (publish && decidedOn !== undefined) {
    const newest = await newestRelease(db, city.id);
    if ((newest?.id ?? null) !== decidedOn) {
      throw new Error('The map was published while this command waited. Check it and run again.');
    }
  }
  const features = extractFeatures(elements);
  if (features.districts.length === 0) throw new Error('The data has no districts');
  const kept = await stage(db, city.id, features);
  console.table(await buildReport(db, city.id));
  const changes = await districtChanges(db, city.id);
  if (changes.length > 0) {
    console.log('Changes of districts. Units of staff belong to districts:');
    console.table(changes);
  }
  await printKept(db, kept);
  if (!publish) {
    console.log('Nothing is published yet. Check the report and run again with --publish.');
    return null;
  }
  return inTransaction(db, async () => {
    await holdBoundary(db, city);
    if (isUnattended) await checkDistricts(db, city.id);
    const now = systemClock.now();
    console.table(await mergeCity(db, city, now));
    await saveSource(db, city);
    if (downloadName) {
      await db.query('UPDATE city SET osm_download_name = $2 WHERE id = $1', [
        ...[city.id, downloadName],
      ]);
    }
    const releaseId = randomUUID();
    const { files } = await buildTiles(db, city.id, releaseId, cacheDir(`tiles-${city.id}`));
    await uploadTiles(files);
    await db.query(
      `INSERT INTO map_release (id, city_id, published_at, data_version, update_id, data_date)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [
        ...[releaseId, city.id, now, MAP_DATA_VERSION],
        ...[origin?.updateId ?? null, origin?.dataDate ?? null],
      ],
    );
    console.log(`Published ${city.name.en}: ${files.size} tile archives`);
    return releaseId;
  });
}
