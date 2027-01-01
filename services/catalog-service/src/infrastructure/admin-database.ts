import { randomUUID } from 'node:crypto';
import type pg from 'pg';
import type { PageRequest, Refusal } from '../application/catalog.ts';
import { cityRefusal } from './city-refusal.ts';

/**
 * One transaction that has the city for itself. The city comes first: a synchronisation that adds
 * a district refers to the city, so either the new district is seen here or that run sees the
 * change (8a-1 spec 5.3).
 */
export async function inCity<T>(
  { pool, limitMs }: { readonly pool: pg.Pool; readonly limitMs: number },
  cityId: string,
  work: (client: pg.PoolClient) => Promise<T>,
): Promise<T | Refusal> {
  const client = await pool.connect();
  let isBroken = false;
  try {
    await client.query('BEGIN');
    await client.query(`SELECT set_config('transaction_timeout', $1, true)`, [String(limitMs)]);
    const refusal = await cityRefusal(client, cityId, {
      ...{ audience: 'PANEL', lock: 'FOR UPDATE' },
    });
    const result = refusal ?? (await work(client));
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {
      isBroken = true;
    });
    throw error;
  } finally {
    client.release(isBroken);
  }
}

export interface AdminList {
  readonly table: 'category' | 'department' | 'rejection_reason';
  readonly columns: string;
  /** Which rows are shown. Any row of the city marks a place to continue from. */
  readonly shown?: string;
}

/** A page of a city that the panel has, in the order of the admins. One row more when more follow. */
export async function readPage<Row extends { readonly id: string }>(
  pool: pg.Pool,
  { table, columns, shown = 'true' }: AdminList,
  cityId: string,
  { afterId, limit }: PageRequest,
): Promise<Row[] | Refusal> {
  const refusal = await cityRefusal(pool, cityId, { audience: 'PANEL' });
  if (refusal) return refusal;
  if (afterId) {
    const known = `SELECT 1 FROM ${table} WHERE city_id = $1 AND id = $2`;
    if ((await pool.query(known, [cityId, afterId])).rows.length === 0) return 'UNKNOWN_CURSOR';
  }
  const { rows } = await pool.query<Row>(
    `SELECT ${columns} FROM ${table}
     WHERE city_id = $1 AND ${shown} AND ($2::uuid IS NULL
       OR (position, id) > (SELECT position, id FROM ${table} WHERE id = $2))
     ORDER BY position, id LIMIT $3`,
    [cityId, afterId, limit + 1],
  );
  return rows;
}

export interface AuditEntry {
  readonly entityType: 'CATEGORY' | 'DEPARTMENT' | 'SETTINGS' | 'REJECTION_REASON';
  readonly entityId: string;
  readonly actorId: string;
  readonly cityId: string;
  readonly action: string;
  readonly before: object | null;
  readonly after: object | null;
  readonly at: Date;
}

/** ADM-10. In the transaction of the change. */
export async function writeAudit(client: pg.PoolClient, entry: AuditEntry): Promise<void> {
  const { actorId, cityId, entityType, entityId, action, before, after, at } = entry;
  await client.query(
    `INSERT INTO catalog_audit_log (id, actor_id, city_id, entity_type, entity_id, action,
       old_value, new_value, created_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
    [randomUUID(), actorId, cityId, entityType, entityId, action, before, after, at],
  );
}
