import type pg from 'pg';
import { pause } from '../application/pause.ts';
import type { Counts, FactStore } from '../application/ports.ts';
import {
  applyEvent,
  type Closing,
  type ComplaintEvent,
  type ComplaintFact,
  type Facts,
} from '../domain/complaint-facts.ts';
import { inTransaction } from './database.ts';

/** Advisory locks of this database. */
const WRITING = 1;
const READING_HISTORY = 2;
const LOCK_POLL_MS = 500;

const COMPLAINT = {
  complaintId: 'complaint_id',
  cityId: 'city_id',
  submittedAt: 'submitted_at',
  firstDistrictId: 'first_district_id',
  firstUnitId: 'first_unit_id',
  firstUnitVersion: 'first_unit_version',
  state: 'state',
  unitId: 'unit_id',
  districtId: 'district_id',
  stateVersion: 'state_version',
  placeVersion: 'place_version',
  reopenedVersion: 'reopened_version',
  overdueVersion: 'overdue_version',
  isOverdue: 'is_overdue',
  rejectedAt: 'rejected_at',
  rejectedUnitId: 'rejected_unit_id',
  rejectedDistrictId: 'rejected_district_id',
} as const satisfies Record<keyof ComplaintFact, string>;
const CLOSING = {
  complaintId: 'complaint_id',
  resolutionNo: 'resolution_no',
  slaStartedAt: 'sla_started_at',
  dueAt: 'due_at',
  closedAt: 'closed_at',
  unitId: 'unit_id',
  districtId: 'district_id',
  reopenedAt: 'reopened_at',
} as const satisfies Record<keyof Closing, string>;

type Columns = Readonly<Record<string, string>>;

const selectAll = (table: string, columns: Columns) =>
  `SELECT ${Object.entries(columns)
    .map(([name, column]) => `${column} AS "${name}"`)
    .join(', ')} FROM ${table} WHERE complaint_id = ANY ($1)`;

/** All rows in one statement. Names come from the constants above, values as one parameter. */
async function save(
  client: pg.PoolClient,
  { table, key, columns }: { table: string; key: string; columns: Columns },
  rows: readonly (ComplaintFact | Closing)[],
): Promise<void> {
  if (rows.length === 0) return;
  const names = Object.values(columns);
  const values = rows.map((row) =>
    Object.fromEntries(
      Object.entries(row).map(([name, value]: [string, unknown]) => [columns[name] ?? name, value]),
    ),
  );
  await client.query(
    `INSERT INTO ${table} (${names.join(', ')})
     SELECT ${names.join(', ')} FROM jsonb_populate_recordset(NULL::${table}, $1)
     ON CONFLICT (${key}) DO UPDATE
     SET ${names.map((name) => `${name} = EXCLUDED.${name}`).join(', ')}`,
    [JSON.stringify(values)],
  );
}

async function applyAll(client: pg.PoolClient, events: readonly ComplaintEvent[]): Promise<void> {
  const ids = [...new Set(events.map(({ data }) => data.complaintId))];
  const { rows: complaints } = await client.query<ComplaintFact>(
    selectAll('complaint_fact', COMPLAINT),
    [ids],
  );
  const { rows: closings } = await client.query<Closing>(selectAll('complaint_closing', CLOSING), [
    ids,
  ]);
  const closingsOf = Map.groupBy(closings, ({ complaintId }) => complaintId);
  const facts = new Map<string, Facts>(
    complaints.map((complaint) => [
      complaint.complaintId,
      { complaint, closings: closingsOf.get(complaint.complaintId) ?? [] },
    ]),
  );
  for (const event of events) {
    const { complaintId } = event.data;
    facts.set(complaintId, applyEvent(facts.get(complaintId), event));
  }
  const changed = [...facts.values()];
  await save(
    client,
    { table: 'complaint_fact', key: 'complaint_id', columns: COMPLAINT },
    changed.map(({ complaint }) => complaint),
  );
  await save(
    client,
    { table: 'complaint_closing', key: 'complaint_id, resolution_no', columns: CLOSING },
    changed.flatMap((it) => it.closings),
  );
}

export class PostgresFactStore implements FactStore {
  constructor(private readonly pool: pg.Pool) {}

  /** Facts are read, changed and saved, so only one transaction at a time does that. */
  private write<T>(work: (client: pg.PoolClient) => Promise<T>): Promise<T> {
    return inTransaction(this.pool, async (client) => {
      await client.query('SELECT pg_advisory_xact_lock($1)', [WRITING]);
      return work(client);
    });
  }

  async apply(events: readonly ComplaintEvent[]): Promise<void> {
    if (events.length > 0) await this.write((client) => applyAll(client, events));
  }

  applyQueued(event: ComplaintEvent, now: Date): Promise<void> {
    return this.write(async (client) => {
      const { rowCount } = await client.query(
        'INSERT INTO processed_event (event_id, processed_at) VALUES ($1, $2) ON CONFLICT DO NOTHING',
        [event.eventId, now],
      );
      if (rowCount === 1) await applyAll(client, [event]);
    });
  }

  async finishReading(isComplete: boolean, now: Date): Promise<void> {
    await this.pool.query(
      `UPDATE history_state SET last_read_at = $1,
         completed_at = CASE WHEN $2 THEN COALESCE(completed_at, $1) ELSE completed_at END`,
      [now, isComplete],
    );
  }

  clear(): Promise<void> {
    return this.write(async (client) => {
      await client.query('TRUNCATE complaint_closing, complaint_fact, processed_event');
      await client.query('UPDATE history_state SET completed_at = NULL, last_read_at = NULL');
    });
  }

  async count(): Promise<Counts> {
    const { rows } = await this.pool.query<Counts>(
      `SELECT (SELECT count(*)::int FROM complaint_fact) AS complaints,
         (SELECT count(*)::int FROM complaint_closing) AS closings`,
    );
    const [row] = rows;
    if (!row) throw new Error('The database did not count the facts');
    return row;
  }

  /** The lock belongs to a connection, and the database frees it when that is lost. */
  async alone<T>(work: (check: () => void) => Promise<T>, stopping?: AbortSignal): Promise<T> {
    const client = await this.pool.connect();
    let isLost = false;
    client.once('error', () => (isLost = true));
    client.once('end', () => (isLost = true));
    try {
      // Asked again and again: a waiting statement would run into its time limit.
      for (;;) {
        stopping?.throwIfAborted();
        const { rows } = await client.query<{ taken: boolean }>(
          'SELECT pg_try_advisory_lock($1) AS taken',
          [READING_HISTORY],
        );
        if (rows[0]?.taken) break;
        await pause(LOCK_POLL_MS, stopping);
      }
      return await work(() => {
        stopping?.throwIfAborted();
        if (isLost) throw new Error('The lock of the history was lost');
      });
    } finally {
      // Closed, not reused: this frees the lock.
      client.release(true);
    }
  }

  async ping(): Promise<void> {
    await this.pool.query('SELECT 1');
  }
}
