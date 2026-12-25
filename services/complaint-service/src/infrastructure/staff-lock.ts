import type pg from 'pg';

/** Another kind of lock than that of a resident with the same ID. */
const STAFF = 1;

/**
 * What a person does, and what is learnt about their access, happens one after another. It always
 * comes before the lock of a complaint.
 */
export const lockStaff = (client: pg.PoolClient, staffId: string) =>
  client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, $2))', [staffId, STAFF]);
