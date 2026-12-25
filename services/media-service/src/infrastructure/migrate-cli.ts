import { requireEnv } from '@msrp/service-kit';
import { migrateMediaDatabase } from './migrate.ts';

await migrateMediaDatabase(requireEnv('MEDIA_DATABASE_URL'));
console.log('media database is up to date');
