import type pg from 'pg';
import type { CatalogWriter, WriterLock } from '../application/catalog.ts';
import { categoryId, departmentId, unitId } from '../domain/ids.ts';
import { INITIAL_CATEGORIES, INITIAL_REASONS, INITIAL_SETTINGS } from '../domain/initial-data.ts';
import type { PreparedCity, PublishedDistrict } from '../domain/published.ts';

/** Any fixed number. It names the lock of a synchronisation run in this database. */
const RUN_LOCK = 7_302_441;

export class PostgresWriterLock implements WriterLock {
  constructor(private readonly pool: pg.Pool) {}

  async exclusively(work: (writer: CatalogWriter) => Promise<void>): Promise<boolean> {
    const client = await this.pool.connect();
    let isClean = false;
    try {
      const { rows } = await client.query<{ locked: boolean }>(
        'SELECT pg_try_advisory_lock($1) AS locked',
        [RUN_LOCK],
      );
      if (!rows[0]?.locked) {
        isClean = true;
        return false;
      }
      // The lock and the writes share one connection: a lost lock also stops the writes.
      const writer = new PostgresCatalogWriter(client);
      await work(writer);
      writer.requireConnection();
      await client.query('SELECT pg_advisory_unlock($1)', [RUN_LOCK]);
      isClean = true;
      return true;
    } finally {
      // Closing the connection releases the lock.
      client.release(!isClean);
    }
  }
}

/** Changes a row only when its content differs, and never one that an admin may have changed. */
class PostgresCatalogWriter implements CatalogWriter {
  /** True when nobody knows whether a transaction is still open on the connection. */
  private isLost = false;

  constructor(private readonly client: pg.PoolClient) {}

  /**
   * A stalled connection can come back. The next commit on it would then also store what an
   * unfinished transaction left behind, so nothing more is sent and the connection is closed.
   */
  requireConnection(): void {
    if (this.isLost) throw new Error('The database connection was lost during a transaction');
  }

  async applyCityList(cityIds: readonly string[]): Promise<void> {
    await this.inTransaction(async () => {
      await this.client.query(
        `INSERT INTO city (id, published) SELECT id, true FROM unnest($1::uuid[]) AS id
         ON CONFLICT (id) DO NOTHING`,
        [cityIds],
      );
      await this.client.query(
        'UPDATE city SET published = false WHERE published AND id <> ALL($1::uuid[])',
        [cityIds],
      );
    });
  }

  async applyCity(
    cityId: string,
    districts: readonly PublishedDistrict[],
    now: Date,
  ): Promise<void> {
    await this.inTransaction(async () => {
      await this.client.query(
        `UPDATE city SET published = true, awaits_opening = false,
           synced_at = coalesce(synced_at, $2)
         WHERE id = $1 AND (NOT published OR awaits_opening OR synced_at IS NULL)`,
        [cityId, now],
      );
      await this.fillCity(cityId, districts, now);
    });
  }

  async applyPreparedCity({ id, districts }: PreparedCity, now: Date): Promise<void> {
    await this.inTransaction(async () => {
      // Two statements that leave an unchanged row alone: an admin who is saving does not wait.
      await this.client.query(
        `INSERT INTO city (id, published, awaits_opening, synced_at) VALUES ($1, false, true, $2)
         ON CONFLICT (id) DO NOTHING`,
        [id, now],
      );
      await this.client.query(
        `UPDATE city SET awaits_opening = true, synced_at = coalesce(synced_at, $2)
         WHERE id = $1 AND (NOT awaits_opening OR synced_at IS NULL)`,
        [id, now],
      );
      await this.fillCity(id, districts, now);
    });
  }

  async keepPrepared(cityIds: readonly string[]): Promise<void> {
    await this.inTransaction(async () => {
      await this.client.query(
        'UPDATE city SET awaits_opening = false WHERE awaits_opening AND id <> ALL($1::uuid[])',
        [cityIds],
      );
    });
  }

  async markSynced(now: Date): Promise<void> {
    this.requireConnection();
    await this.client.query(
      'UPDATE catalog_state SET first_synced_at = $1 WHERE first_synced_at IS NULL',
      [now],
    );
  }

  private async fillCity(cityId: string, districts: readonly PublishedDistrict[], now: Date) {
    await this.saveDistricts(cityId, districts);
    await this.giveInitialData(cityId, now);
    await this.addMissingUnits(cityId);
    await this.giveInitialRoutes(cityId, now);
  }

  private async saveDistricts(cityId: string, districts: readonly PublishedDistrict[]) {
    const ids = districts.map(({ id }) => id);
    await this.client.query(
      `INSERT INTO district AS known (id, city_id, name, active)
       SELECT id, $1, name, true FROM unnest($2::uuid[], $3::jsonb[]) AS listed (id, name)
       ON CONFLICT (id) DO UPDATE SET name = excluded.name, active = true
       WHERE known.name <> excluded.name OR NOT known.active`,
      [cityId, ids, districts.map(({ name }) => JSON.stringify(name))],
    );
    await this.client.query(
      'UPDATE district SET active = false WHERE city_id = $1 AND active AND id <> ALL($2::uuid[])',
      [cityId, ids],
    );
  }

  /** Once for each city (DF-01). The mark is set in the same transaction. */
  private async giveInitialData(cityId: string, now: Date) {
    const { rowCount } = await this.client.query(
      'UPDATE city SET initial_data_at = $2 WHERE id = $1 AND initial_data_at IS NULL',
      [cityId, now],
    );
    if (rowCount === 0) return;
    for (const [index, { code, category, examples, department }] of INITIAL_CATEGORIES.entries()) {
      const position = index + 1;
      const mainDepartment = departmentId(cityId, code);
      await this.client.query(
        `INSERT INTO department (id, city_id, code, position, name, status)
         VALUES ($1, $2, $3, $4, $5, 'ENABLED')`,
        [mainDepartment, cityId, code, position, department],
      );
      await this.client.query(
        `INSERT INTO category (id, city_id, code, position, department_id, name, examples, status)
         VALUES ($1, $2, $3, $4, $5, $6, $7, 'ENABLED')`,
        [categoryId(cityId, code), cityId, code, position, mainDepartment, category, examples],
      );
    }
    for (const [key, value] of Object.entries(INITIAL_SETTINGS)) {
      await this.client.query(
        'INSERT INTO setting (city_id, key, value, updated_at) VALUES ($1, $2, $3, $4)',
        [cityId, key, value, now],
      );
    }
    for (const [index, { code, name }] of INITIAL_REASONS.entries()) {
      await this.client.query(
        `INSERT INTO rejection_reason (city_id, code, position, name, status)
         VALUES ($1, $2, $3, $4, 'ENABLED')`,
        [cityId, code, index + 1, name],
      );
    }
  }

  /** A unit of every department that is not deleted in every active district. */
  private async addMissingUnits(cityId: string) {
    const { rows } = await this.client.query<{
      department_id: string;
      code: string;
      district_id: string;
    }>(
      `SELECT p.id AS department_id, p.code, d.id AS district_id
       FROM department p JOIN district d ON d.city_id = p.city_id AND d.active
       WHERE p.city_id = $1 AND p.deleted_at IS NULL AND NOT EXISTS (
         SELECT 1 FROM unit u WHERE u.department_id = p.id AND u.district_id = d.id)`,
      [cityId],
    );
    if (rows.length === 0) return;
    await this.client.query(
      `INSERT INTO unit (id, department_id, district_id)
       SELECT * FROM unnest($1::uuid[], $2::uuid[], $3::uuid[])`,
      [
        rows.map(({ district_id, code }) => unitId(district_id, code)),
        rows.map(({ department_id }) => department_id),
        rows.map(({ district_id }) => district_id),
      ],
    );
  }

  /** Once for each district (D-03): a route that was removed later must not come back. */
  private async giveInitialRoutes(cityId: string, now: Date) {
    await this.client.query(
      `WITH fresh AS (
         UPDATE district SET initial_routes_at = $2
         WHERE city_id = $1 AND active AND initial_routes_at IS NULL RETURNING id
       )
       INSERT INTO routing_rule (category_id, district_id, unit_id)
       SELECT k.id, u.district_id, u.id
       FROM fresh
       JOIN unit u ON u.district_id = fresh.id
       JOIN category k ON k.department_id = u.department_id
       ON CONFLICT DO NOTHING`,
      [cityId, now],
    );
  }

  private async inTransaction(work: () => Promise<void>): Promise<void> {
    this.requireConnection();
    try {
      await this.client.query('BEGIN');
      await work();
      await this.client.query('COMMIT');
    } catch (error) {
      await this.client.query('ROLLBACK').catch(() => {
        this.isLost = true;
      });
      throw error;
    }
  }
}
