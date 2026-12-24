import 'reflect-metadata';
import { requireEnv, requirePort } from '@msrp/service-kit';
import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import { createGeoApp } from './app.ts';
import { PostgresMapCatalog } from './infrastructure/postgres-map-catalog.ts';

const pool = new pg.Pool({ connectionString: requireEnv('GEO_DATABASE_URL') });
// Without a listener, losing an idle connection would stop the process.
pool.on('error', () => console.error(JSON.stringify({ service: 'geo-service', error: 'db' })));

const app = await createGeoApp({
  catalog: new PostgresMapCatalog(drizzle(pool)),
  tilesPublicUrl: requireEnv('TILES_PUBLIC_URL'),
});
app.enableShutdownHooks();
await app.listen(requirePort('GEO_SERVICE_PORT'));
