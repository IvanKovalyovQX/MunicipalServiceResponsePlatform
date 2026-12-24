import 'reflect-metadata';
import { requireEnv, requirePort, systemClock } from '@msrp/service-kit';
import { createCatalogApp } from './app.ts';
import { HttpPublishedCities } from './infrastructure/http-published-cities.ts';
import { openReadPool, openWritePool } from './infrastructure/pools.ts';
import { PostgresCatalogReader } from './infrastructure/postgres-catalog-reader.ts';
import { PostgresWriterLock } from './infrastructure/postgres-catalog-writer.ts';
import { SyncLoop } from './infrastructure/sync-loop.ts';
import { readSyncSettings, readTokens } from './settings.ts';

const database = requireEnv('CATALOG_DATABASE_URL');
const reader = new PostgresCatalogReader(openReadPool(database));
const app = await createCatalogApp({
  reader,
  tokens: readTokens(),
});
const loop = new SyncLoop({
  published: new HttpPublishedCities(requireEnv('GEO_SERVICE_URL')),
  lock: new PostgresWriterLock(openWritePool(database)),
  reader,
  clock: systemClock,
  ...readSyncSettings(),
});
app.enableShutdownHooks();
await app.listen(requirePort('CATALOG_SERVICE_PORT'));
loop.start();
