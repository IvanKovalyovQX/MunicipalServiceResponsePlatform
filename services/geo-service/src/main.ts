import 'reflect-metadata';
import { readPublicKey, requireEnv, requirePort, systemClock } from '@msrp/service-kit';
import { drizzle } from 'drizzle-orm/node-postgres';
import { createGeoApp } from './app.ts';
import { BoundaryChanges } from './application/boundary-changes.ts';
import { BoundaryDrafts } from './application/boundary-draft.ts';
import { BoundaryPublications } from './application/boundary-publications.ts';
import { CityAdmin } from './application/city-admin.ts';
import { MapEffects } from './application/map-effects.ts';
import { MapUpdates } from './application/map-update.ts';
import { PostgresBoundaryChanges } from './infrastructure/boundary-changes.ts';
import { DistrictFollowing } from './application/district-following.ts';
import { PostgresDistrictFollowing } from './infrastructure/district-following.ts';
import { PostgresBoundaryPublications } from './infrastructure/boundary-publications.ts';
import { HttpComplaints } from './infrastructure/http-complaints.ts';
import {
  openAdminPool,
  openChangesPool,
  openLimitedPool,
  openPool,
} from './infrastructure/pools.ts';
import { PostgresBoundaryStore } from './infrastructure/postgres-boundary-store.ts';
import { PostgresCityStore } from './infrastructure/postgres-city-store.ts';
import { PostgresMapCatalog } from './infrastructure/postgres-map-catalog.ts';
import { PostgresMapUpdateStore } from './infrastructure/postgres-map-update-store.ts';
import { PostgresObjectCatalog } from './infrastructure/postgres-object-catalog.ts';
import { readSettings, readTokens } from './settings.ts';

const settings = readSettings();
const database = requireEnv('GEO_DATABASE_URL');
const limited = () => openLimitedPool(database, settings.searchTimeoutMs);

const adminPool = openAdminPool(database);
const mapUpdates = new PostgresMapUpdateStore(adminPool);
const complaints = new HttpComplaints(
  requireEnv('COMPLAINT_SERVICE_URL'),
  requireEnv('COMPLAINT_GEO_TOKEN'),
);

const app = await createGeoApp({
  catalog: new PostgresMapCatalog(drizzle(openPool(database))),
  objects: new PostgresObjectCatalog(limited(), limited(), settings),
  searchLimits: settings.searchLimits,
  tilesPublicUrl: requireEnv('TILES_PUBLIC_URL'),
  cities: new CityAdmin(new PostgresCityStore(adminPool), systemClock),
  mapUpdates: new MapUpdates(mapUpdates, systemClock),
  mapEffects: new MapEffects(mapUpdates, complaints, systemClock),
  boundaryDrafts: new BoundaryDrafts(new PostgresBoundaryStore(adminPool), systemClock),
  boundaryChanges: new BoundaryChanges(
    new PostgresBoundaryChanges(openChangesPool(database)),
    complaints,
  ),
  boundaryPublications: new BoundaryPublications(
    new PostgresBoundaryPublications(adminPool),
    systemClock,
  ),
  districtFollowing: new DistrictFollowing(new PostgresDistrictFollowing(adminPool), systemClock),
  access: {
    ...readTokens(),
    assertionKey: readPublicKey(requireEnv('ASSERTION_PUBLIC_KEY')),
    clock: systemClock,
  },
});
app.enableShutdownHooks();
await app.listen(requirePort('GEO_SERVICE_PORT'));
