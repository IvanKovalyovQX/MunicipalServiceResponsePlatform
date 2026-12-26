import type pg from 'pg';
import type { Refusal } from '../application/catalog.ts';

export async function isCatalogReady(client: pg.Pool | pg.PoolClient): Promise<boolean> {
  const { rows } = await client.query<{ ready: boolean }>(
    'SELECT first_synced_at IS NOT NULL AS ready FROM catalog_state',
  );
  return rows[0]?.ready === true;
}

/** `lock` keeps the city for this transaction (spec 5.3). */
export async function cityRefusal(
  client: pg.Pool | pg.PoolClient,
  cityId: string,
  { mustBePublished, lock = '' }: { mustBePublished: boolean; lock?: 'FOR UPDATE' | '' },
): Promise<Refusal | null> {
  const { rows } = await client.query<{ published: boolean; is_read: boolean }>(
    `SELECT published, synced_at IS NOT NULL AS is_read FROM city WHERE id = $1 ${lock}`,
    [cityId],
  );
  const [city] = rows;
  // Before the first run, an unknown city may simply not have been read yet.
  if (!city) return (await isCatalogReady(client)) ? 'UNKNOWN_CITY' : 'NOT_READY';
  if (mustBePublished && !city.published) return 'UNKNOWN_CITY';
  return city.is_read ? null : 'NOT_READY';
}
