import 'reflect-metadata';
import { readPublicKey, requireEnv, requirePort, systemClock } from '@msrp/service-kit';
import { createCatalogApp } from './app.ts';
import { CategoryAdmin } from './application/category-admin.ts';
import { HttpCategoryUsage } from './infrastructure/http-category-usage.ts';
import { HttpPublishedCities } from './infrastructure/http-published-cities.ts';
import { openAdminPool, openReadPool, openWritePool } from './infrastructure/pools.ts';
import { PostgresCatalogReader } from './infrastructure/postgres-catalog-reader.ts';
import { PostgresWriterLock } from './infrastructure/postgres-catalog-writer.ts';
import { PostgresCategoryStore } from './infrastructure/postgres-category-store.ts';
import { SyncLoop } from './infrastructure/sync-loop.ts';
import { readAdminSettings, readSyncSettings, readTokens } from './settings.ts';

const database = requireEnv('CATALOG_DATABASE_URL');
const reader = new PostgresCatalogReader(openReadPool(database));
const { complaintUrl, usageToken, assertionPublicKey } = readAdminSettings();
const app = await createCatalogApp({
  reader,
  admin: new CategoryAdmin(
    new PostgresCategoryStore(openAdminPool(database)),
    new HttpCategoryUsage(complaintUrl, usageToken),
    systemClock,
  ),
  access: {
    tokens: readTokens(),
    assertionKey: readPublicKey(assertionPublicKey),
    clock: systemClock,
  },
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
