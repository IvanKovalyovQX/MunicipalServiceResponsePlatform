import { requireEnv } from '@msrp/service-kit';
import { migrateCatalogDatabase } from './migrate.ts';

await migrateCatalogDatabase(requireEnv('CATALOG_DATABASE_URL'));
console.log('catalog database is up to date');
