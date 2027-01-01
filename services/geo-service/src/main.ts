import 'reflect-metadata';
import { readPublicKey, requireEnv, requirePort, systemClock } from '@msrp/service-kit';
import { drizzle } from 'drizzle-orm/node-postgres';
import { createGeoApp } from './app.ts';
import { CityAdmin } from './application/city-admin.ts';
import { openAdminPool, openLimitedPool, openPool } from './infrastructure/pools.ts';
import { PostgresCityStore } from './infrastructure/postgres-city-store.ts';
import { PostgresMapCatalog } from './infrastructure/postgres-map-catalog.ts';
import { PostgresObjectCatalog } from './infrastructure/postgres-object-catalog.ts';
import { readSettings } from './settings.ts';

const settings = readSettings();
const database = requireEnv('GEO_DATABASE_URL');
const limited = () => openLimitedPool(database, settings.searchTimeoutMs);

const app = await createGeoApp({
  catalog: new PostgresMapCatalog(drizzle(openPool(database))),
  objects: new PostgresObjectCatalog(limited(), limited(), settings),
  searchLimits: settings.searchLimits,
  tilesPublicUrl: requireEnv('TILES_PUBLIC_URL'),
  cities: new CityAdmin(new PostgresCityStore(openAdminPool(database)), systemClock),
  access: {
    gatewayToken: requireEnv('GEO_GATEWAY_TOKEN'),
    assertionKey: readPublicKey(requireEnv('ASSERTION_PUBLIC_KEY')),
    clock: systemClock,
  },
});
app.enableShutdownHooks();
await app.listen(requirePort('GEO_SERVICE_PORT'));
