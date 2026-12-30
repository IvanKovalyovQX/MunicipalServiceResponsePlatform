import type pg from 'pg';
import type { Database } from '../domain/databases.ts';
import type { Source } from '../domain/settings.ts';
import type { HistoryState, StateOf, Statistics } from '../domain/statistics.ts';
import { connect } from './source-databases.ts';

/** Every place that can name a resident. Each query gives the IDs of the list that it finds. */
const PLACES: readonly { readonly database: Database; readonly select: string }[] = [
  {
    database: 'identity',
    select: `
      SELECT id FROM citizen WHERE id = ANY($1) AND (deleted_at IS NULL OR email IS NOT NULL)
      UNION SELECT account_id FROM session WHERE account_id = ANY($1)
      UNION SELECT account_id FROM email_request WHERE account_id = ANY($1)
      UNION SELECT citizen_id FROM citizen_identity WHERE citizen_id = ANY($1)`,
  },
  {
    database: 'complaint',
    select: `
      SELECT author_id AS id FROM complaint WHERE author_id = ANY($1)
      UNION SELECT author_id FROM submission WHERE author_id = ANY($1)
      UNION SELECT citizen_id FROM complaint_subscriber WHERE citizen_id = ANY($1)`,
  },
  {
    database: 'media',
    select: `SELECT owner_id AS id FROM media WHERE owner_type = 'RESIDENT' AND owner_id = ANY($1)`,
  },
  {
    database: 'notification',
    select: 'SELECT resident_id AS id FROM complaint_delivery WHERE resident_id = ANY($1)',
  },
];

export interface HangingFile {
  readonly mediaId: string;
  /** Null for a file that is attached to no complaint. */
  readonly complaintId: string | null;
}

/** Reads the running system. Nothing can be written over these connections. */
export class RunningSystem {
  constructor(
    private readonly source: Source,
    private readonly signal: AbortSignal,
  ) {}

  private async rows<T extends pg.QueryResultRow>(
    database: Database,
    text: string,
    values: unknown[],
  ): Promise<T[]> {
    const client = await connect(this.source.databases[database], this.signal);
    try {
      await client.query('SET default_transaction_read_only = on');
      return (await client.query<T>(text, values)).rows;
    } finally {
      await client.end();
    }
  }

  /** How many of these accounts are still named somewhere. */
  async countLinked(ids: readonly string[]): Promise<number> {
    const linked = new Set<string>();
    for (const { database, select } of PLACES) {
      for (const { id } of await this.rows<{ id: string }>(database, select, [ids])) linked.add(id);
    }
    return linked.size;
  }

  /** The history state first: a reading that ends meanwhile is not taken for an old one. */
  async statistics(): Promise<Statistics> {
    const [history] = await this.rows<HistoryState>(
      'analytics',
      'SELECT completed_at AS "completedAt", last_read_at AS "lastReadAt" FROM history_state',
      [],
    );
    const complaints = {
      saved: await this.rows<StateOf>('complaint', 'SELECT id, status AS state FROM complaint', []),
      facts: await this.rows<StateOf>(
        'analytics',
        `SELECT complaint_id AS id, CASE WHEN submitted_at IS NOT NULL THEN state END AS state
         FROM complaint_fact`,
        [],
      ),
    };
    // Read as text: a time that does not exist would fail the whole query.
    const saved = await this.rows<{ id: string; resolutionNo: number; closedAt: string }>(
      'complaint',
      `SELECT payload->>'complaintId' AS id, (payload->>'resolutionNo')::int AS "resolutionNo",
         payload->>'closedAt' AS "closedAt" FROM outbox WHERE type = 'complaint.closed.v1'`,
      [],
    );
    const facts = await this.rows<Statistics['closings']['facts'][number]>(
      'analytics',
      `SELECT complaint_id AS id, resolution_no AS "resolutionNo", closed_at AS "closedAt"
       FROM complaint_closing`,
      [],
    );
    const closings = {
      saved: saved.map((it) => ({ ...it, closedAt: new Date(it.closedAt) })),
      facts,
    };
    return { history: history ?? null, complaints, closings };
  }

  /** Files whose processing should have ended: their upload was complete before the backup. */
  async hangingFiles(dataTime: Date): Promise<HangingFile[]> {
    const waiting = await this.rows<HangingFile>(
      'media',
      `SELECT id AS "mediaId", complaint_id AS "complaintId" FROM media
       WHERE status = 'PROCESSING' AND deleted_at IS NULL AND completed_at < $1 ORDER BY id`,
      [dataTime],
    );
    const inComplaints = await this.rows<HangingFile>(
      'complaint',
      `SELECT media_id AS "mediaId", complaint_id AS "complaintId" FROM complaint_media
       WHERE status = 'PROCESSING' ORDER BY media_id`,
      [],
    );
    const atWork = await this.rows<{ id: string }>(
      'media',
      `SELECT id FROM media WHERE id = ANY($1)
         AND status IN ('UPLOADING', 'PROCESSING') AND deleted_at IS NULL`,
      [inComplaints.map(({ mediaId }) => mediaId)],
    );
    const known = new Set([...atWork.map(({ id }) => id), ...waiting.map((it) => it.mediaId)]);
    return [...waiting, ...inComplaints.filter(({ mediaId }) => !known.has(mediaId))];
  }
}
