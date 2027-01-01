import { randomUUID } from 'node:crypto';
import type { LocalizedText } from '@msrp/contracts';
import type pg from 'pg';
import type { CityChange, CityRecord, CityStore } from '../application/city-admin.ts';
import type { ManagedCity } from '../domain/city-change.ts';
import type { PageRequest } from '../domain/page.ts';
import { answered, inTransaction } from './admin-database.ts';

const COLUMNS = `id, name, timezone, status = 'ACTIVE' AS enabled, version,
  default_language AS "defaultLanguage"`;

export class PostgresCityStore implements CityStore {
  constructor(private readonly pool: pg.Pool) {}

  async list({ afterId, limit }: PageRequest): Promise<ManagedCity[]> {
    const { rows } = await answered(
      this.pool.query<ManagedCity>(
        `SELECT ${COLUMNS} FROM city WHERE $1::uuid IS NULL OR id > $1 ORDER BY id LIMIT $2`,
        [afterId, limit + 1],
      ),
    );
    return rows;
  }

  inCity<T>(cityId: string, work: (change: CityChange) => Promise<T>): Promise<T | null> {
    return inTransaction(this.pool, async (client) => {
      // A running map import holds this row too.
      const { rows } = await client.query<ManagedCity>(
        `SELECT ${COLUMNS} FROM city WHERE id = $1 FOR UPDATE`,
        [cityId],
      );
      const [known] = rows;
      if (!known) return null;
      // Otherwise two cities could get one name at the same time.
      await client.query(`SELECT pg_advisory_xact_lock(hashtext('city-admin'))`);
      return work(new PostgresCityChange(client, known));
    });
  }
}

class PostgresCityChange implements CityChange {
  constructor(
    private readonly client: pg.PoolClient,
    readonly known: ManagedCity,
  ) {}

  async otherNames(): Promise<LocalizedText[]> {
    const { rows } = await this.client.query<{ name: LocalizedText }>(
      'SELECT name FROM city WHERE id <> $1',
      [this.known.id],
    );
    return rows.map(({ name }) => name);
  }

  async save(city: ManagedCity): Promise<void> {
    const { id, name, timezone, enabled, version, defaultLanguage } = city;
    await this.client.query(
      `UPDATE city SET name = $2, timezone = $3, status = $4, version = $5, default_language = $6
       WHERE id = $1`,
      [id, name, timezone, enabled ? 'ACTIVE' : 'DISABLED', version, defaultLanguage],
    );
  }

  async record({ actorId, cityId, action, before, after, at }: CityRecord): Promise<void> {
    await this.client.query(
      `INSERT INTO geo_audit_log (id, actor_id, city_id, entity_type, entity_id, action,
         old_value, new_value, created_at)
       VALUES ($1, $2, $3, 'CITY', $3, $4, $5, $6, $7)`,
      [randomUUID(), actorId, cityId, action, before, after, at],
    );
  }
}
