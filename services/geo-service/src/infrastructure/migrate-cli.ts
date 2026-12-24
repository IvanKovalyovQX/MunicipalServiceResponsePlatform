import { requireEnv } from '@msrp/service-kit';
import { migrateGeoDatabase } from './migrate.ts';

await migrateGeoDatabase(requireEnv('GEO_DATABASE_URL'));
console.log('geo database is up to date');
