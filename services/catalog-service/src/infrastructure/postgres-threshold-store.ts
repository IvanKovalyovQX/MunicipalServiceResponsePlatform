import type { AdminUnit } from '@msrp/contracts';
import type pg from 'pg';
import type { Refusal } from '../application/catalog.ts';
import type {
  ThresholdChange,
  ThresholdRecord,
  ThresholdStore,
} from '../application/threshold-admin.ts';
import { ADMIN_UNIT } from './admin-unit.ts';
import { inCity, writeAudit } from './admin-database.ts';
import { IN_PANEL } from './city-refusal.ts';
import { ADMIN_WRITE_MS } from './postgres-category-store.ts';

export class PostgresThresholdStore implements ThresholdStore {
  constructor(private readonly pool: pg.Pool) {}

  async cityOf(unitId: string): Promise<string | null> {
    const { rows } = await this.pool.query<{ city_id: string }>(
      `SELECT d.city_id FROM unit u JOIN district d ON d.id = u.district_id
       JOIN city c ON c.id = d.city_id WHERE u.id = $1 AND ${IN_PANEL}`,
      [unitId],
    );
    return rows[0]?.city_id ?? null;
  }

  inCity<T>(cityId: string, work: (change: ThresholdChange) => Promise<T>): Promise<T | Refusal> {
    return inCity({ pool: this.pool, limitMs: ADMIN_WRITE_MS }, cityId, (client) =>
      work(new PostgresThresholdChange(client)),
    );
  }
}

class PostgresThresholdChange implements ThresholdChange {
  constructor(private readonly client: pg.PoolClient) {}

  async unit(id: string): Promise<AdminUnit | null> {
    const { columns, from } = ADMIN_UNIT;
    const { rows } = await this.client.query<AdminUnit>(
      `SELECT ${columns} FROM ${from} WHERE u.id = $1 AND p.deleted_at IS NULL`,
      [id],
    );
    return rows[0] ?? null;
  }

  async set(id: string, percent: number): Promise<void> {
    await this.client.query('UPDATE unit SET overdue_threshold_percent = $2 WHERE id = $1', [
      ...[id, percent],
    ]);
  }

  record(entry: ThresholdRecord): Promise<void> {
    return writeAudit(this.client, entry);
  }
}
