import type { AdminRejectionReason, LocalizedText } from '@msrp/contracts';
import type pg from 'pg';
import type { PageRequest, Refusal } from '../application/catalog.ts';
import type { ReasonChange, ReasonRecord, ReasonStore } from '../application/reason-admin.ts';
import type { Reason } from '../domain/rejection-reason.ts';
import { inCity, readPage, writeAudit } from './admin-database.ts';
import { IN_PANEL } from './city-refusal.ts';
import { ADMIN_WRITE_MS } from './postgres-category-store.ts';

interface ReasonRow {
  readonly id: string;
  readonly name: LocalizedText;
  readonly enabled: boolean;
  readonly version: number;
}
const COLUMNS = `id, name, status = 'ENABLED' AS enabled, version`;

export class PostgresReasonStore implements ReasonStore {
  constructor(private readonly pool: pg.Pool) {}

  list(cityId: string, page: PageRequest): Promise<AdminRejectionReason[] | Refusal> {
    const list = { table: 'rejection_reason' as const, columns: COLUMNS };
    return readPage<AdminRejectionReason>(this.pool, list, cityId, page);
  }

  async cityOf(id: string): Promise<string | null> {
    const { rows } = await this.pool.query<{ city_id: string }>(
      `SELECT r.city_id FROM rejection_reason r JOIN city c ON c.id = r.city_id
       WHERE r.id = $1 AND ${IN_PANEL}`,
      [id],
    );
    return rows[0]?.city_id ?? null;
  }

  inCity<T>(cityId: string, work: (change: ReasonChange) => Promise<T>) {
    return inCity({ pool: this.pool, limitMs: ADMIN_WRITE_MS }, cityId, (client) =>
      work(new PostgresReasonChange(client, cityId)),
    );
  }
}

class PostgresReasonChange implements ReasonChange {
  constructor(
    private readonly client: pg.PoolClient,
    private readonly cityId: string,
  ) {}

  async reasons(): Promise<Reason[]> {
    const { rows } = await this.client.query<ReasonRow>(
      `SELECT ${COLUMNS} FROM rejection_reason WHERE city_id = $1 ORDER BY position, id`,
      [this.cityId],
    );
    return rows.map((row) => ({ ...row, cityId: this.cityId }));
  }

  async add({ id, name, version }: Reason, code: string): Promise<void> {
    await this.client.query(
      `INSERT INTO rejection_reason (id, city_id, code, position, name, status, version)
       SELECT $1, $2, $3, coalesce(max(position), 0) + 1, $4, 'ENABLED', $5
       FROM rejection_reason WHERE city_id = $2`,
      [id, this.cityId, code, name, version],
    );
  }

  async save({ id, name, enabled, version }: Reason): Promise<void> {
    await this.client.query(
      'UPDATE rejection_reason SET name = $2, status = $3, version = $4 WHERE id = $1',
      [id, name, enabled ? 'ENABLED' : 'DISABLED', version],
    );
  }

  record({ reasonId, ...entry }: ReasonRecord): Promise<void> {
    return writeAudit(this.client, {
      ...entry,
      ...{ entityType: 'REJECTION_REASON', entityId: reasonId },
    });
  }
}
