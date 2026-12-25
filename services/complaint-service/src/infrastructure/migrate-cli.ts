import { requireEnv } from '@msrp/service-kit';
import { migrateComplaintDatabase } from './migrate.ts';

await migrateComplaintDatabase(requireEnv('COMPLAINT_DATABASE_URL'));
console.log('complaint database is up to date');
