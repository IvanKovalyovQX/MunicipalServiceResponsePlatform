import type pg from 'pg';
import type { Refusal } from '../application/catalog.ts';

export async function isCatalogReady(client: pg.Pool | pg.PoolClient): Promise<boolean> {
  const { rows } = await client.query<{ ready: boolean }>(
    'SELECT first_synced_at IS NOT NULL AS ready FROM catalog_state',
  );
  return rows[0]?.ready === true;
}

/**
 * Who asks. `RESIDENTS` see open cities. `SERVICES` also work for a city that was disabled, and so
 * does the public list of rejection reasons, which its staff read. The `PANEL` also has the cities
 * that wait to be opened (stage3-new-city-catalog 4.3). `ROLES`, the service that gives roles, has
 * all of these, for the units only (stage3-new-city-staff 4.5). Nobody else learns of a waiting city.
 */
export type Audience = 'RESIDENTS' | 'SERVICES' | 'ROLES' | 'PANEL';
/** The city is `c`. */
export const IN_PANEL = '(c.published OR c.awaits_opening)';
const SEEN: Record<Audience, string> = {
  RESIDENTS: 'c.published',
  SERVICES: '(c.published OR NOT c.awaits_opening)',
  ROLES: 'true',
  PANEL: IN_PANEL,
};

/** `lock` keeps the city for this transaction (spec 5.3). */
export async function cityRefusal(
  client: pg.Pool | pg.PoolClient,
  cityId: string,
  { audience, lock = '' }: { audience: Audience; lock?: 'FOR UPDATE' | '' },
): Promise<Refusal | null> {
  const { rows } = await client.query<{ is_seen: boolean; is_read: boolean }>(
    `SELECT ${SEEN[audience]} AS is_seen, c.synced_at IS NOT NULL AS is_read
     FROM city c WHERE c.id = $1 ${lock}`,
    [cityId],
  );
  const [city] = rows;
  // Before the first run, an unknown city may simply not have been read yet.
  if (!city) return (await isCatalogReady(client)) ? 'UNKNOWN_CITY' : 'NOT_READY';
  if (!city.is_seen) return 'UNKNOWN_CITY';
  return city.is_read ? null : 'NOT_READY';
}
