import { randomUUID } from 'node:crypto';
import type pg from 'pg';
import type {
  ThresholdChange,
  ThresholdFacts,
  ThresholdStore,
} from '../application/check-thresholds.ts';
import { inTransaction } from './database.ts';
import { addExceeded } from './outbox.ts';

/** An advisory lock of this database, after those of `postgres-fact-store.ts`. */
const CHECKING = 3;

/** Of the partial index `complaint_fact_active`. */
const IS_ACTIVE = `state IN ('OPEN', 'IN_PROGRESS')`;

const CITIES = `
  SELECT city_id AS id FROM complaint_fact WHERE ${IS_ACTIVE} AND unit_id IS NOT NULL
  UNION SELECT city_id FROM threshold_state WHERE is_exceeded`;

/**
 * One statement, because a rebuild empties the facts and `history_state` in one transaction. Between
 * two statements it could leave no facts and a history that looks complete.
 */
const FACTS = `
  SELECT history.last_read_at AS "lastReadAt",
    (SELECT coalesce(jsonb_agg(unit), '[]') FROM (
       SELECT city_id AS "cityId", unit_id AS "unitId", count(*) AS active,
         count(*) FILTER (WHERE is_overdue) AS overdue
       FROM complaint_fact
       WHERE ${IS_ACTIVE} AND unit_id IS NOT NULL AND city_id = ANY ($1)
       GROUP BY city_id, unit_id) unit) AS counts
  FROM history_state history`;

const SAVE = `
  INSERT INTO threshold_state (unit_id, city_id, is_exceeded, changed_at)
  SELECT "unitId", "cityId", "isExceeded", $2
  FROM jsonb_to_recordset($1) AS changed ("unitId" uuid, "cityId" uuid, "isExceeded" boolean)
  ON CONFLICT (unit_id) DO UPDATE
  SET city_id = EXCLUDED.city_id, is_exceeded = EXCLUDED.is_exceeded,
    changed_at = EXCLUDED.changed_at`;

export class PostgresThresholdStore implements ThresholdStore {
  constructor(private readonly pool: pg.Pool) {}

  async cities(): Promise<string[]> {
    const { rows } = await this.pool.query<{ id: string }>(CITIES);
    return rows.map(({ id }) => id);
  }

  update(
    cityIds: readonly string[],
    decide: (facts: ThresholdFacts) => ThresholdChange[],
    now: Date,
  ): Promise<ThresholdChange[]> {
    return inTransaction(this.pool, async (client) => {
      const lock = await client.query<{ taken: boolean }>(
        'SELECT pg_try_advisory_xact_lock($1) AS taken',
        [CHECKING],
      );
      if (!lock.rows[0]?.taken) return [];
      const { rows } = await client.query<Pick<ThresholdFacts, 'lastReadAt' | 'counts'>>(FACTS, [
        cityIds,
      ]);
      const [facts] = rows;
      if (!facts) throw new Error('The database has no state of the history');
      const remembered = await client.query<{ id: string }>(
        'SELECT unit_id AS id FROM threshold_state WHERE is_exceeded AND city_id = ANY ($1)',
        [cityIds],
      );
      const exceeded = new Set(remembered.rows.map(({ id }) => id));
      const changes = decide({ ...facts, exceeded });
      if (changes.length === 0) return changes;
      await client.query(SAVE, [JSON.stringify(changes), now]);
      const correlationId = randomUUID();
      for (const { isExceeded, ...unit } of changes) {
        if (isExceeded) await addExceeded(client, unit, correlationId, now);
      }
      return changes;
    });
  }
}
