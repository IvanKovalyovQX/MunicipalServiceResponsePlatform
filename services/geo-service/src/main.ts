import 'reflect-metadata';
import { requireEnv, requirePort } from '@msrp/service-kit';
import { drizzle } from 'drizzle-orm/node-postgres';
import { createGeoApp } from './app.ts';
import { openPool, openLimitedPool } from './infrastructure/pools.ts';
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
});
app.enableShutdownHooks();
await app.listen(requirePort('GEO_SERVICE_PORT'));
