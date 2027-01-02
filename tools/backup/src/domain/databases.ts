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
/** The place of `analytics` does not matter: its facts are built again, and its alerts judged again. */
export const DATABASES = [...OLD_DATABASES, 'analytics'] as const;
export type OldDatabase = (typeof OLD_DATABASES)[number];
export type Database = (typeof DATABASES)[number];

const FIRST_STATISTICS = [
  ...['public.complaint_fact', 'public.complaint_closing'],
  ...['public.history_state', 'public.processed_event'],
];
/** Of the second migration of `analytics-service`. */
const ALERTS = ['public.threshold_state', 'public.outbox'];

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
  analytics: [...FIRST_STATISTICS, ...ALERTS],
};

/** The statistics as they were before the alerts: healthy, and one migration behind. */
export const awaitsAlerts = (present: readonly string[], migrations: number): boolean =>
  migrations === 1 &&
  FIRST_STATISTICS.every((table) => present.includes(table)) &&
  !ALERTS.some((table) => present.includes(table));

/** Its rows can be made again by an import, and they are most of the map database. */
export const UNSAVED_SCHEMA = 'osm_import';

interface AppendOnly {
  readonly database: Database;
  readonly trigger: string;
  /** `createdAt` of the migration that creates it. Absent for those that every backup has. */
  readonly since?: string;
}
/** Entries of these tables are never changed or deleted (invariant 7). */
export const APPEND_ONLY: readonly AppendOnly[] = [
  { database: 'complaint', trigger: 'complaint_log_append_only' },
  { database: 'complaint', trigger: 'complaint_log_no_truncate' },
  { database: 'identity', trigger: 'staff_audit_log_append_only' },
  { database: 'catalog', trigger: 'catalog_audit_log_append_only' },
  { database: 'geo', trigger: 'geo_audit_log_append_only', since: '1798243200000' },
  { database: 'geo', trigger: 'boundary_log_append_only', since: '1798848000000' },
];

type Migrated = Partial<
  Readonly<Record<Database, { readonly migrations: readonly { readonly createdAt: string }[] }>>
>;
/** What a set must have. One from before a migration gets its trigger when it is restored. */
export const demandedTriggers = (databases: Migrated): readonly AppendOnly[] =>
  APPEND_ONLY.filter(
    ({ database, since }) =>
      since === undefined ||
      databases[database]?.migrations.some(({ createdAt }) => createdAt === since) === true,
  );

/** The same image as in infra/compose: a dump needs a server that is not older than its own. */
export const POSTGRES_IMAGE =
  'imresamu/postgis@sha256:b5766ee720aca09c61b9a868abefbf273348a4b90ad4cf146b4f8c9ac85d48e4';
