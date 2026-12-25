import type { MediaFailure } from '@msrp/contracts';
import type { Clock } from '@msrp/service-kit';
import type pg from 'pg';
import type { ComplaintStore, ListPage } from '../application/complaint-store.ts';
import type { PublishedCity } from '../application/ports.ts';
import type { Complaint } from '../domain/complaint.ts';
import type { ComplaintFile } from '../domain/visibility.ts';
import { toComplaint, toFile, type ComplaintRow, type FileRow } from './complaint-rows.ts';
import { inTransaction } from './database.ts';
import { isErased, lockResident, rememberErased } from './resident-lock.ts';

const IN_PUBLISHED_CITY = 'EXISTS (SELECT 1 FROM city WHERE id = c.city_id AND published)';
const FIND_PUBLIC = `SELECT c.* FROM complaint c WHERE c.id = $1 AND ${IN_PUBLISHED_CITY}`;

export class PostgresComplaintStore implements ComplaintStore {
  constructor(
    private readonly pool: pg.Pool,
    private readonly clock: Clock,
  ) {}

  history(objectId: string, { after, limit }: ListPage): Promise<Complaint[]> {
    return this.select(
      `SELECT c.* FROM complaint c
       WHERE c.object_id = $1 AND c.status <> 'REJECTED' AND ${IN_PUBLISHED_CITY}
         AND ($2::int IS NULL OR (c.status <> 'CLOSED')::int > $2
           OR ((c.status <> 'CLOSED')::int = $2
             AND (coalesce(c.closed_at, c.created_at), c.id) < ($3::timestamptz, $4::uuid)))
       ORDER BY (c.status <> 'CLOSED'), coalesce(c.closed_at, c.created_at) DESC, c.id DESC
       LIMIT $5`,
      [objectId, after?.group ?? null, after?.at ?? null, after?.id ?? null, limit + 1],
    );
  }

  own(citizenId: string, objectId: string | null, { after, limit }: ListPage) {
    return this.select(
      `SELECT c.* FROM complaint c
       WHERE c.author_id = $1 AND ($2::uuid IS NULL OR c.object_id = $2)
         AND ($3::timestamptz IS NULL OR (c.created_at, c.id) < ($3, $4::uuid))
       ORDER BY c.created_at DESC, c.id DESC LIMIT $5`,
      [citizenId, objectId, after?.at ?? null, after?.id ?? null, limit + 1],
    );
  }

  similar(objectId: string, categoryId: string, { after, limit }: ListPage) {
    return this.select(
      `SELECT c.* FROM complaint c
       WHERE c.object_id = $1 AND c.category_id = $2 AND c.status IN ('OPEN', 'IN_PROGRESS')
         AND ${IN_PUBLISHED_CITY}
         AND ($3::timestamptz IS NULL OR (c.created_at, c.id) < ($3, $4::uuid))
       ORDER BY c.created_at DESC, c.id DESC LIMIT $5`,
      [objectId, categoryId, after?.at ?? null, after?.id ?? null, limit + 1],
    );
  }

  async findInPublishedCity(id: string): Promise<Complaint | null> {
    return (await this.select(FIND_PUBLIC, [id]))[0] ?? null;
  }

  async findOwn(citizenId: string, id: string): Promise<Complaint | null> {
    const query = 'SELECT * FROM complaint WHERE id = $1 AND author_id = $2';
    return (await this.select(query, [id, citizenId]))[0] ?? null;
  }

  async files(complaintIds: readonly string[]): Promise<ReadonlyMap<string, ComplaintFile[]>> {
    const files = new Map<string, ComplaintFile[]>(complaintIds.map((id) => [id, []]));
    if (complaintIds.length === 0) return files;
    const { rows } = await this.pool.query<FileRow>(
      `SELECT complaint_id, media_id, media_type, kind, resolution_no, status, reason, is_hidden
       FROM complaint_media WHERE complaint_id = ANY ($1::uuid[])
       ORDER BY complaint_id, kind, resolution_no, position`,
      [complaintIds],
    );
    for (const row of rows) files.get(row.complaint_id)?.push(toFile(row));
    return files;
  }

  async joined(citizenId: string, complaintIds: readonly string[]): Promise<ReadonlySet<string>> {
    const { rows } = await this.pool.query<{ complaint_id: string }>(
      `SELECT complaint_id FROM complaint_subscriber
       WHERE citizen_id = $1 AND complaint_id = ANY ($2::uuid[])`,
      [citizenId, complaintIds],
    );
    return new Set(rows.map(({ complaint_id }) => complaint_id));
  }

  subscribe(
    citizenId: string,
    id: string,
    check: (complaint: Complaint | null) => void,
  ): Promise<'DONE' | 'ERASED'> {
    return inTransaction(this.pool, async (client) => {
      await lockResident(client, citizenId);
      if (await isErased(client, citizenId)) return 'ERASED';
      const { rows } = await client.query<ComplaintRow>(`${FIND_PUBLIC} FOR SHARE OF c`, [id]);
      check(rows[0] ? toComplaint(rows[0]) : null);
      await client.query(
        `INSERT INTO complaint_subscriber (complaint_id, citizen_id, created_at)
         VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`,
        [id, citizenId, this.clock.now()],
      );
      return 'DONE';
    });
  }

  async unsubscribe(citizenId: string, id: string): Promise<void> {
    await this.pool.query(
      'DELETE FROM complaint_subscriber WHERE complaint_id = $1 AND citizen_id = $2',
      [id, citizenId],
    );
  }

  applyFile(
    eventId: string,
    { id, failure }: { readonly id: string; readonly failure: MediaFailure | null },
  ): Promise<void> {
    return this.once(eventId, (client) =>
      // The first result is final. A file that this service does not know is nothing unusual.
      client.query(
        `UPDATE complaint_media SET status = $2, reason = $3
         WHERE media_id = $1 AND status = 'PROCESSING'`,
        [id, failure ? 'FAILED' : 'READY', failure],
      ),
    );
  }

  eraseCitizen(eventId: string, citizenId: string): Promise<void> {
    return this.once(eventId, async (client) => {
      await lockResident(client, citizenId);
      await rememberErased(client, citizenId);
      await client.query('UPDATE complaint SET author_id = NULL WHERE author_id = $1', [citizenId]);
      await client.query('DELETE FROM complaint_subscriber WHERE citizen_id = $1', [citizenId]);
      await client.query(`DELETE FROM submission WHERE author_id = $1 AND state = 'SAVED'`, [
        citizenId,
      ]);
      // Recovery still has to free their files.
      await client.query(
        `UPDATE submission SET author_id = NULL, idempotency_key = NULL, request_hash = NULL
         WHERE author_id = $1`,
        [citizenId],
      );
    });
  }

  savePublishedCities(cities: readonly PublishedCity[]): Promise<void> {
    return inTransaction(this.pool, async (client) => {
      const ids = cities.map(({ id }) => id);
      await client.query(
        `INSERT INTO city (id, published, timezone, synced_at)
         SELECT id, true, timezone, now() FROM unnest($1::uuid[], $2::text[]) AS c (id, timezone)
         ORDER BY id
         ON CONFLICT (id) DO UPDATE
           SET published = true, timezone = excluded.timezone, synced_at = excluded.synced_at`,
        [ids, cities.map(({ timezone }) => timezone)],
      );
      await client.query(
        'UPDATE city SET published = false, synced_at = now() WHERE id <> ALL ($1::uuid[])',
        [ids],
      );
    });
  }

  async isReachable(): Promise<boolean> {
    await this.pool.query('SELECT 1');
    return true;
  }

  private async select(query: string, values: unknown[]): Promise<Complaint[]> {
    return (await this.pool.query<ComplaintRow>(query, values)).rows.map(toComplaint);
  }

  /** An event that was applied before changes nothing. */
  private once(eventId: string, work: (client: pg.PoolClient) => Promise<unknown>): Promise<void> {
    return inTransaction(this.pool, async (client) => {
      const { rowCount } = await client.query(
        `INSERT INTO processed_event (event_id, processed_at) VALUES ($1, $2)
         ON CONFLICT DO NOTHING`,
        [eventId, this.clock.now()],
      );
      if (rowCount !== 0) await work(client);
    });
  }
}
