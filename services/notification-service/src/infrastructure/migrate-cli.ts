import { requireEnv } from '@msrp/service-kit';
import { migrateNotificationDatabase } from './migrate.ts';

await migrateNotificationDatabase(requireEnv('NOTIFICATION_DATABASE_URL'));
console.log('notification database is up to date');
