import 'reflect-metadata';
import { readPublicKey, requireEnv, requirePort, systemClock } from '@msrp/service-kit';
import { createCatalogApp } from './app.ts';
import { CategoryAdmin } from './application/category-admin.ts';
import { DepartmentAdmin } from './application/department-admin.ts';
import { ReasonAdmin } from './application/reason-admin.ts';
import { RouteAdmin } from './application/route-admin.ts';
import { SettingsAdmin } from './application/settings-admin.ts';
import { ThresholdAdmin } from './application/threshold-admin.ts';
import { HttpCategoryUsage } from './infrastructure/http-category-usage.ts';
import { HttpPublishedCities } from './infrastructure/http-published-cities.ts';
import { openAdminPool, openReadPool, openWritePool } from './infrastructure/pools.ts';
import { PostgresCatalogReader } from './infrastructure/postgres-catalog-reader.ts';
import { PostgresWriterLock } from './infrastructure/postgres-catalog-writer.ts';
import { PostgresCategoryStore } from './infrastructure/postgres-category-store.ts';
import { PostgresDepartmentStore } from './infrastructure/postgres-department-store.ts';
import { PostgresReasonStore } from './infrastructure/postgres-reason-store.ts';
import { PostgresRouteStore } from './infrastructure/postgres-route-store.ts';
import { PostgresSettingsStore } from './infrastructure/postgres-settings-store.ts';
import { PostgresThresholdStore } from './infrastructure/postgres-threshold-store.ts';
import { SyncLoop } from './infrastructure/sync-loop.ts';
import { readAdminSettings, readGeoSettings, readSyncSettings, readTokens } from './settings.ts';

const database = requireEnv('CATALOG_DATABASE_URL');
const reader = new PostgresCatalogReader(openReadPool(database));
const { complaintUrl, usageToken, assertionPublicKey } = readAdminSettings();
const geo = readGeoSettings();
// All of them share the few connections of the admins.
const admins = openAdminPool(database);
const app = await createCatalogApp({
  reader,
  admin: new CategoryAdmin(
    new PostgresCategoryStore(admins),
    new HttpCategoryUsage(complaintUrl, usageToken),
    systemClock,
  ),
  departments: new DepartmentAdmin(new PostgresDepartmentStore(admins), systemClock),
  routes: new RouteAdmin(new PostgresRouteStore(admins), systemClock),
  settings: new SettingsAdmin(new PostgresSettingsStore(admins), systemClock),
  reasons: new ReasonAdmin(new PostgresReasonStore(admins), systemClock),
  thresholds: new ThresholdAdmin(new PostgresThresholdStore(admins), systemClock),
  access: {
    tokens: readTokens(),
    assertionKey: readPublicKey(assertionPublicKey),
    clock: systemClock,
  },
});
const loop = new SyncLoop({
  published: new HttpPublishedCities(geo.url, geo.token),
  lock: new PostgresWriterLock(openWritePool(database)),
  reader,
  clock: systemClock,
  ...readSyncSettings(),
});
app.enableShutdownHooks();
await app.listen(requirePort('CATALOG_SERVICE_PORT'));
loop.start();
