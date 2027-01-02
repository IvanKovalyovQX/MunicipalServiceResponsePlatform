import { randomInt } from 'node:crypto';
import type { OsmElement } from 'geo-service/map-import/domain/osm';
import pg from 'pg';
import { stackEnv } from '../../stack/env.ts';
import {
  cancel,
  ended,
  firstEdition,
  inGeo,
  place,
  publish,
  readUpdate,
  report,
  serveData,
  type Edition,
} from './map-update.ts';
import { addedCity, newRelation } from './new-city.ts';
import { removeSaved } from './panel-renewal.ts';
import { expect } from './test.ts';
import type { Visitor } from './visitor.ts';

/** A city that gets its map in the panel and is not opened yet. */
export const fullData = () => firstEdition(randomInt(10_000_000, 2_000_000_000));
/** Another element of the same shape, 800 m to the east of where the city ends. */
export const moved = <T extends OsmElement>(element: T): T => {
  const shift = place(800, 0).lon - place(0, 0).lon;
  const copy = JSON.parse(JSON.stringify(element), (key, value: unknown) =>
    key === 'lon' && typeof value === 'number' ? value + shift : value,
  ) as T;
  return { ...copy, id: element.id + 5_000 };
};

export async function publishMap(admin: Visitor, id: string) {
  const [updateId] = await report(admin, id);
  await publish(admin, id, updateId, { reviewed: true }, 202);
  expect(await ended(admin, id)).toMatchObject({ id: updateId, state: 'PUBLISHED' });
}
/** Without a map. `made` gets its ID for the end of the file. */
export async function newMapCity(admin: Visitor, made: string[], edition: Edition) {
  const relation = newRelation();
  await serveData(relation, edition);
  const { id } = await addedCity(admin, relation);
  made.push(id);
  return { id, relation };
}
/** Nobody can delete a city, so those of a file are closed. */
export async function closeAll(admin: Visitor, made: readonly string[]): Promise<void> {
  for (const id of made) {
    const { update } = await readUpdate(admin, id);
    if (update) await cancel(admin, id, update.id);
    await inGeo(`UPDATE city SET status = 'DISABLED' WHERE id = $1`, [id]);
    await removeSaved(id);
  }
}

/** One transaction at a time that keeps others from going on, until `letGo`. */
export function holding(database: () => string) {
  let holder: pg.Client | undefined;
  async function letGo(): Promise<void> {
    const client = holder;
    holder = undefined;
    await client?.end();
  }
  /** A lock of a table has no rows. */
  async function hold(text: string, values: unknown[] = [], rows: number | null = 1) {
    holder = new pg.Client({ connectionString: database() });
    holder.on('error', () => undefined);
    await holder.connect();
    await holder.query(`BEGIN; SET LOCAL idle_in_transaction_session_timeout = '60s'`);
    const { rowCount } = await holder.query(text, values);
    expect(rowCount).toBe(rows);
  }
  return { hold, letGo };
}
/** Keeps the catalog from counting a city as open. */
export function catalogHold() {
  const { hold, letGo } = holding(() => stackEnv().CATALOG_DATABASE_URL);
  const holdCatalogRow = (id: string) => hold('SELECT 1 FROM city WHERE id = $1 FOR UPDATE', [id]);
  return { holdCatalogRow, letGo };
}
