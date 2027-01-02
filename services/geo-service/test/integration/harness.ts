import 'reflect-metadata';
import { generateKeyPairSync, randomUUID } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { requireEnv, systemClock } from '@msrp/service-kit';
import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import { createGeoApp } from '../../src/app.ts';
import { BoundaryChanges } from '../../src/application/boundary-changes.ts';
import { BoundaryDrafts } from '../../src/application/boundary-draft.ts';
import { BoundaryPublications } from '../../src/application/boundary-publications.ts';
import { DistrictFollowing } from '../../src/application/district-following.ts';
import { PostgresDistrictFollowing } from '../../src/infrastructure/district-following.ts';
import { PostgresBoundaryPublications } from '../../src/infrastructure/boundary-publications.ts';
import { CityAdmin } from '../../src/application/city-admin.ts';
import { MapEffects } from '../../src/application/map-effects.ts';
import { MapUpdates } from '../../src/application/map-update.ts';
import { searchTerms, houseNumberKeys, nameKey, sortKey } from '../../src/domain/search-text.ts';
import { MAP_DATA_VERSION, type ObjectType } from '../../src/domain/map.ts';
import { migrateGeoDatabase } from '../../src/infrastructure/migrate.ts';
import { openAdminPool, openLimitedPool, openPool } from '../../src/infrastructure/pools.ts';
import { PostgresBoundaryChanges } from '../../src/infrastructure/boundary-changes.ts';
import { PostgresBoundaryStore } from '../../src/infrastructure/postgres-boundary-store.ts';
import { PostgresCityStore } from '../../src/infrastructure/postgres-city-store.ts';
import { PostgresMapCatalog } from '../../src/infrastructure/postgres-map-catalog.ts';
import { PostgresMapUpdateStore } from '../../src/infrastructure/postgres-map-update-store.ts';
import { PostgresObjectCatalog } from '../../src/infrastructure/postgres-object-catalog.ts';
import { readSettings } from '../../src/settings.ts';

/** Used by these suites only, and created again by each of them. */
const DATABASE = 'geo_objects_test';

export async function createDatabase(sql = ''): Promise<string> {
  const url = new URL(requireEnv('GEO_TEST_DATABASE_URL'));
  const admin = new pg.Client({ connectionString: url.href });
  await admin.connect();
  await admin.query(`DROP DATABASE IF EXISTS ${DATABASE} WITH (FORCE)`);
  await admin.query(`CREATE DATABASE ${DATABASE}`);
  await admin.end();
  url.pathname = `/${DATABASE}`;
  if (sql) {
    const db = new pg.Client({ connectionString: url.href });
    await db.connect();
    await db.query(sql);
    await db.end();
  }
  await migrateGeoDatabase(url.href);
  return url.href;
}

/** The service as `main.ts` builds it. `through` is the address it reaches the database at. */
export async function startGeo(databaseUrl: string, through = databaseUrl) {
  const settings = readSettings();
  const limited = () => openLimitedPool(through, settings.searchTimeoutMs);
  const [pool, objectPool, searchPool] = [openPool(through), limited(), limited()];
  const adminPool = openAdminPool(through);
  const mapUpdates = new PostgresMapUpdateStore(adminPool);
  const app = await createGeoApp({
    catalog: new PostgresMapCatalog(drizzle(pool)),
    objects: new PostgresObjectCatalog(objectPool, searchPool, settings),
    tilesPublicUrl: 'http://localhost/tiles',
    cities: new CityAdmin(new PostgresCityStore(adminPool), systemClock),
    mapUpdates: new MapUpdates(mapUpdates, systemClock),
    mapEffects: new MapEffects(
      mapUpdates,
      { count: () => Promise.reject(new Error('not here')) },
      systemClock,
    ),
    boundaryDrafts: new BoundaryDrafts(new PostgresBoundaryStore(adminPool), systemClock),
    boundaryChanges: new BoundaryChanges(new PostgresBoundaryChanges(adminPool), {
      count: () => Promise.reject(new Error('not here')),
    }),
    boundaryPublications: new BoundaryPublications(
      new PostgresBoundaryPublications(adminPool),
      systemClock,
    ),
    districtFollowing: new DistrictFollowing(new PostgresDistrictFollowing(adminPool), systemClock),
    access: {
      ...{ gatewayToken: 'test', clock: systemClock },
      callerTokens: {
        analytics: 'test-a',
        identity: 'test-i',
        complaint: 'test-c',
        catalog: 'test-k',
      },
      assertionKey: generateKeyPairSync('ed25519').publicKey,
    },
  });
  await app.listen(0, '127.0.0.1');
  const { port } = (app.getHttpServer() as { address(): AddressInfo }).address();
  const db = new pg.Client({ connectionString: databaseUrl });
  await db.connect();
  return {
    db,
    searchPool,
    async get(path: string) {
      const response = await fetch(`http://127.0.0.1:${port}/api/v1${path}`);
      return { status: response.status, body: (await response.json()) as Record<string, unknown> };
    },
    async stop() {
      await app.close();
      await Promise.all([
        pool.end(),
        objectPool.end(),
        searchPool.end(),
        adminPool.end(),
        db.end(),
      ]);
    },
  };
}
export type Geo = Awaited<ReturnType<typeof startGeo>>;

const SQUARE = (x: number, y: number, size: number) =>
  `ST_Multi(ST_MakeEnvelope(${31 + x / 73_000}, ${49 + y / 111_000}, ${31 + (x + size) / 73_000}, ${49 + (y + size) / 111_000}, 4326))`;

export async function addCity(db: pg.Client): Promise<{ cityId: string; districtId: string }> {
  const [cityId, districtId] = [randomUUID(), randomUUID()];
  await db.query(
    `INSERT INTO city VALUES ($1, '{"uk":"Місто","en":"City"}', 'Europe/Kyiv', ${SQUARE(0, 0, 5000)}, 'ACTIVE')`,
    [cityId],
  );
  await db.query(
    `INSERT INTO district (id, city_id, name, boundary, status)
     VALUES ($1, $2, '{"uk":"Район","en":"District"}', ${SQUARE(0, 0, 5000)}, 'ACTIVE')`,
    [districtId, cityId],
  );
  await db.query('INSERT INTO map_release VALUES ($1, $2, now(), $3)', [
    randomUUID(),
    cityId,
    MAP_DATA_VERSION,
  ]);
  return { cityId, districtId };
}

export interface NewObject {
  readonly type?: ObjectType;
  readonly title: string;
  readonly houseNumber?: string;
  /** Metres from the south-west corner of the city. */
  readonly x: number;
  readonly y: number;
}

export async function addObject(
  db: pg.Client,
  { cityId, districtId }: { cityId: string; districtId: string },
  { type = 'BUILDING', title, houseNumber, x, y }: NewObject,
): Promise<string> {
  const id = randomUUID();
  await db.query(
    `INSERT INTO geo_object (id, city_id, district_id, type, address, geometry, status, title,
       title_kind, street_key, search_vector, house_numbers, sort_key, repetition)
     VALUES ($1, $2, $3, $4, $5, ${SQUARE(x, y, 10)}, 'ACTIVE', $6, 'OWN', $7,
       array_to_tsvector($8), $9, $10, 0)`,
    [
      ...[id, cityId, districtId, type, title, JSON.stringify({ uk: title, en: title })],
      type === 'STREET_SEGMENT' ? nameKey(title) : null,
      searchTerms([title]),
      houseNumber ? houseNumberKeys(houseNumber) : [],
      sortKey(title),
    ],
  );
  return id;
}
