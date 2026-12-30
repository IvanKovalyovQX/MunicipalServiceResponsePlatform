import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { migrateAnalyticsDatabase } from 'analytics-service/migrate';
import { migrateCatalogDatabase } from 'catalog-service/migrate';
import { migrateComplaintDatabase } from 'complaint-service/migrate';
import { migrateGeoDatabase } from 'geo-service/migrate';
import { migrateIdentityDatabase } from 'identity-service/migrate';
import { migrateMediaDatabase } from 'media-service/migrate';
import { migrateNotificationDatabase } from 'notification-service/migrate';
import { DATABASES, type Database } from '../domain/databases.ts';

/** Each service changes its own schema, by its own code. */
export const MIGRATE: Readonly<Record<Database, (url: string) => Promise<void>>> = {
  complaint: migrateComplaintDatabase,
  identity: migrateIdentityDatabase,
  catalog: migrateCatalogDatabase,
  geo: migrateGeoDatabase,
  media: migrateMediaDatabase,
  notification: migrateNotificationDatabase,
  analytics: migrateAnalyticsDatabase,
};

/** The hashes that a database gets from this code, made as drizzle makes them. */
export async function knownMigrations(): Promise<Record<Database, string[]>> {
  const known = {} as Record<Database, string[]>;
  for (const name of DATABASES) {
    const folder = new URL('../../drizzle/', import.meta.resolve(`${name}-service/migrate`));
    const journal = JSON.parse(await readFile(new URL('meta/_journal.json', folder), 'utf8')) as {
      entries: { tag: string }[];
    };
    known[name] = await Promise.all(
      journal.entries.map(async ({ tag }) =>
        createHash('sha256')
          .update(await readFile(new URL(`${tag}.sql`, folder), 'utf8'))
          .digest('hex'),
      ),
    );
  }
  return known;
}
