import { createHash } from 'node:crypto';
import type pg from 'pg';

const hashOf = (citizenId: string) => createHash('sha256').update(citizenId).digest('hex');

/** Everything that stores or erases the ID of one resident happens one after another. */
export const lockResident = (client: pg.PoolClient, citizenId: string) =>
  client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [citizenId]);

/** Under the lock: the account was deleted, although its session may still be accepted. */
export async function isErased(client: pg.PoolClient, citizenId: string): Promise<boolean> {
  const { rowCount } = await client.query('SELECT 1 FROM erased_citizen WHERE id_hash = $1', [
    hashOf(citizenId),
  ]);
  return rowCount !== 0;
}

export const rememberErased = (client: pg.PoolClient, citizenId: string) =>
  client.query(
    `INSERT INTO erased_citizen (id_hash, erased_at) VALUES ($1, now())
     ON CONFLICT (id_hash) DO UPDATE SET erased_at = excluded.erased_at`,
    [hashOf(citizenId)],
  );
