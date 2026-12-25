import type pg from 'pg';
import type { EmailStore, ReportedComplaint } from '../application/email-reads.ts';
import { toComplaint, type ComplaintRow } from './complaint-rows.ts';

interface ReportedRow extends ComplaintRow {
  readonly is_published: boolean;
  readonly rejected_at: Date | null;
}

export class PostgresEmailStore implements EmailStore {
  constructor(private readonly pool: pg.Pool) {}

  async find(id: string): Promise<ReportedComplaint | null> {
    const { rows } = await this.pool.query<ReportedRow>(
      `SELECT c.*,
         EXISTS (SELECT 1 FROM city WHERE id = c.city_id AND published) AS is_published,
         (SELECT max(created_at) FROM complaint_log
          WHERE complaint_id = c.id AND action = 'reject') AS rejected_at
       FROM complaint c WHERE c.id = $1`,
      [id],
    );
    const [row] = rows;
    if (!row) return null;
    return {
      complaint: toComplaint(row),
      isCityPublished: row.is_published,
      rejectedAt: row.rejected_at,
    };
  }

  async subscribers(id: string): Promise<string[]> {
    const { rows } = await this.pool.query<{ citizen_id: string }>(
      `SELECT citizen_id FROM complaint_subscriber WHERE complaint_id = $1
       ORDER BY created_at, citizen_id`,
      [id],
    );
    return rows.map(({ citizen_id }) => citizen_id);
  }

  async isSubscriber(id: string, residentId: string): Promise<boolean> {
    const { rowCount } = await this.pool.query(
      'SELECT 1 FROM complaint_subscriber WHERE complaint_id = $1 AND citizen_id = $2',
      [id, residentId],
    );
    return rowCount === 1;
  }
}
