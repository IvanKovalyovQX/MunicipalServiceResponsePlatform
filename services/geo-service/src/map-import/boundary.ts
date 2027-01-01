import type pg from 'pg';
import type { ImportedCity } from './import-city.ts';

export interface BoundaryHolder {
  readonly id: string;
  readonly name: { readonly en: string };
}

/** Two cities with one boundary would show every place twice. */
export class BoundaryTaken extends Error {
  constructor({ name }: Pick<ImportedCity, 'name'>, holder: BoundaryHolder) {
    super(
      `${name.en} was not imported: another city has the same boundary, ${holder.name.en} ` +
        `(${holder.id}). Manage that city in the admin panel; if residents must see it first, ` +
        'set VITE_DEFAULT_CITY_ID to its ID.',
    );
  }
}

/**
 * ADM-01: refuses a city that has no map yet when another city has its boundary. A city with a map
 * is updated as before, also when there is a second one already. The test cities have no boundary.
 */
export async function checkBoundary(
  db: pg.ClientBase,
  city: Pick<ImportedCity, 'id' | 'name' | 'osmRelationId'>,
): Promise<void> {
  if (city.osmRelationId === undefined) return;
  const { rows } = await db.query<BoundaryHolder>(
    `SELECT id, name FROM city WHERE osm_relation_id = $1 AND id <> $2
       AND NOT EXISTS (SELECT 1 FROM map_release WHERE city_id = $2)
     ORDER BY id LIMIT 1`,
    [city.osmRelationId, city.id],
  );
  if (rows[0]) throw new BoundaryTaken(city, rows[0]);
}

/**
 * The same inside the transaction of the publication, which then keeps others from adding a city
 * until its end. The row of the city comes first, as in every change of a city in the panel.
 */
export async function holdBoundary(
  db: pg.ClientBase,
  city: Pick<ImportedCity, 'id' | 'name' | 'osmRelationId'>,
): Promise<void> {
  if (city.osmRelationId === undefined) return;
  await db.query('SELECT 1 FROM city WHERE id = $1 FOR UPDATE', [city.id]);
  const { rows } = await db.query('SELECT 1 FROM map_release WHERE city_id = $1 LIMIT 1', [
    city.id,
  ]);
  if (rows.length > 0) return;
  await db.query(`SELECT pg_advisory_xact_lock(hashtext('city-admin'))`);
  await checkBoundary(db, city);
}
