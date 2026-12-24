import { requireEnv } from '@msrp/service-kit';
import { migrateIdentityDatabase } from './migrate.ts';

await migrateIdentityDatabase(requireEnv('IDENTITY_DATABASE_URL'));
console.log('identity database is up to date');
