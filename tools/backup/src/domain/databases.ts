/**
 * The order of the snapshots. `media` comes after `complaint`: a closing is saved after its files
 * are attached, so every closing in the backup finds its evidence attached (invariant 1).
 * `notification` is after them, so that it is never older than what its emails speak about.
 * They are all that a backup of version 1 holds.
 */
export const OLD_DATABASES = [
  'complaint',
  'identity',
  'catalog',
  'geo',
  'media',
  'notification',
] as const;
/** The place of `analytics` does not matter: its facts are built again after a restore. */
export const DATABASES = [...OLD_DATABASES, 'analytics'] as const;
export type OldDatabase = (typeof OLD_DATABASES)[number];
export type Database = (typeof DATABASES)[number];

/**
 * Tables that only this database has, so that a mixed-up address is noticed. All of `analytics`,
 * because a damaged one is made new instead of saved.
 */
export const OWN_TABLES: Readonly<Record<Database, readonly string[]>> = {
  complaint: ['public.complaint_log'],
  identity: ['public.staff'],
  catalog: ['public.routing_rule'],
  geo: ['public.geo_object'],
  media: ['public.media'],
  notification: ['public.delivery'],
  analytics: [
    ...['public.complaint_fact', 'public.complaint_closing'],
    ...['public.history_state', 'public.processed_event'],
  ],
};

/** Its rows can be made again by an import, and they are most of the map database. */
export const UNSAVED_SCHEMA = 'osm_import';

/** Entries of these tables are never changed or deleted (invariant 7). */
export const APPEND_ONLY: readonly { database: Database; trigger: string }[] = [
  { database: 'complaint', trigger: 'complaint_log_append_only' },
  { database: 'complaint', trigger: 'complaint_log_no_truncate' },
  { database: 'identity', trigger: 'staff_audit_log_append_only' },
  { database: 'catalog', trigger: 'catalog_audit_log_append_only' },
];

/** The same image as in infra/compose: a dump needs a server that is not older than its own. */
export const POSTGRES_IMAGE =
  'imresamu/postgis@sha256:b5766ee720aca09c61b9a868abefbf273348a4b90ad4cf146b4f8c9ac85d48e4';
