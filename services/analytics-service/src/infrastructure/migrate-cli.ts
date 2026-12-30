import { requireEnv } from '@msrp/service-kit';
import { migrateAnalyticsDatabase } from './migrate.ts';

await migrateAnalyticsDatabase(requireEnv('ANALYTICS_DATABASE_URL'));
console.log('analytics database is up to date');
