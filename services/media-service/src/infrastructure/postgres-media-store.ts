import { createHash } from 'node:crypto';
import type pg from 'pg';
import {
  after,
  DAY_MS,
  decideAttach,
  decideRelease,
  secondsUntilPlace,
  UPLOAD_MS,
  type Attachment,
  type AttachWish,
  type Media,
  type Owner,
} from '../domain/media.ts';
import type { AttachRefusal, MediaStore, NewMedia, StorageState } from '../application/ports.ts';
import { inTransaction } from './database.ts';
import { MEDIA_COLUMNS, REMOVED, toMedia, type MediaRow } from './media-rows.ts';
import { PostgresJobStore } from './postgres-job-store.ts';

const OWN = 'owner_type = $1 AND owner_id = $2 AND id = $3 AND deleted_at IS NULL';
const EXPIRE_BATCH = 100;
/** Longer than a request can be under way: a permission of the gateway is valid for a minute. */
const ERASED_MS = 10 * 60_000;
/** Enough to recognise an account, but its ID is nowhere in the database. */
const hashOf = (ownerId: string) => createHash('sha256').update(ownerId).digest('hex');

/**
 * Files and their owners. Each change is one conditional statement or holds the row, so attaching,
 * removal, cleanup and account deletion never both succeed for one file.
 */
export class PostgresMediaStore extends PostgresJobStore implements MediaStore {
  constructor(pool: pg.Pool, leaseSeconds: number) {
    super(pool, leaseSeconds);
  }

  async isReachable(): Promise<boolean> {
    await this.pool.query('SELECT 1 FROM media LIMIT 1');
    return true;
  }

  add(media: NewMedia, now: Date): Promise<number | 'ERASED' | null> {
    const { id, owner, cityId, kind, size, limitBytes } = media;
    return inTransaction(this.pool, async (client) => {
      // Parallel requests of one account would otherwise all see the last free place.
      await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [owner.id]);
      const erased = await client.query('SELECT 1 FROM erased_owner WHERE owner_hash = $1', [
        hashOf(owner.id),
      ]);
      if (erased.rowCount !== 0) return 'ERASED';
      const { rows } = await client.query<{ free_at: Date }>(
        `SELECT CASE WHEN deleted_at IS NULL THEN expires_at ELSE upload_expires_at END AS free_at
         FROM media
         WHERE owner_type = $1 AND owner_id = $2 AND complaint_id IS NULL
           AND (deleted_at IS NULL OR upload_expires_at > $3)`,
        [owner.type, owner.id, now],
      );
      const wait = secondsUntilPlace(
        rows.map((row) => row.free_at),
        now,
      );
      if (wait !== null) return wait;
      await client.query(
        `INSERT INTO media (id, owner_type, owner_id, city_id, kind, status, size, limit_bytes,
           original_key, created_at, upload_expires_at, expires_at)
         VALUES ($1::uuid, $2, $3, $4, $5, 'UPLOADING', $6, $7, $1::text, $8, $9, $10)`,
        [
          ...[id, owner.type, owner.id, cityId, kind, size, limitBytes, now],
          ...[after(now, UPLOAD_MS), after(now, DAY_MS)],
        ],
      );
      return null;
    });
  }

  async findOwn(owner: Owner, id: string): Promise<Media | null> {
    const { rows } = await this.pool.query<MediaRow>(
      `SELECT ${MEDIA_COLUMNS} FROM media WHERE ${OWN}`,
      [owner.type, owner.id, id],
    );
    return rows[0] ? toMedia(rows[0]) : null;
  }

  async findUnattached(
    owner: Owner,
    { afterId, limit }: { readonly afterId: string | null; readonly limit: number },
    now: Date,
  ): Promise<Media[] | null> {
    let after: { created_at: Date } | undefined;
    if (afterId) {
      // A file that was removed or attached meanwhile still marks its place.
      const { rows } = await this.pool.query<{ created_at: Date }>(
        'SELECT created_at FROM media WHERE owner_type = $1 AND owner_id = $2 AND id = $3',
        [owner.type, owner.id, afterId],
      );
      [after] = rows;
      if (!after) return null;
    }
    const { rows } = await this.pool.query<MediaRow>(
      `SELECT ${MEDIA_COLUMNS} FROM media
       WHERE owner_type = $1 AND owner_id = $2 AND deleted_at IS NULL AND complaint_id IS NULL
         AND expires_at > $3 AND ($4::uuid IS NULL OR (created_at, id) < ($5, $4))
       ORDER BY created_at DESC, id DESC LIMIT $6`,
      [owner.type, owner.id, now, afterId, after?.created_at ?? null, limit + 1],
    );
    return rows.map(toMedia);
  }

  async complete(owner: Owner, id: string, now: Date): Promise<Media | null> {
    await this.pool.query(
      `UPDATE media SET status = 'PROCESSING', completed_at = $4
       WHERE ${OWN} AND status = 'UPLOADING'`,
      [owner.type, owner.id, id, now],
    );
    return this.findOwn(owner, id);
  }

  async remove(owner: Owner, id: string, now: Date) {
    const { rowCount } = await this.pool.query(
      `UPDATE media SET ${REMOVED} WHERE owner_type = $2 AND owner_id = $3 AND id = $4
         AND deleted_at IS NULL AND complaint_id IS NULL`,
      [now, owner.type, owner.id, id],
    );
    if (rowCount === 1) return 'REMOVED';
    return (await this.findOwn(owner, id)) ? 'ATTACHED' : 'NOT_FOUND';
  }

  async findMany(ids: readonly string[]): Promise<Media[]> {
    const { rows } = await this.pool.query<MediaRow>(
      `SELECT ${MEDIA_COLUMNS} FROM media WHERE id = ANY ($1) AND deleted_at IS NULL`,
      [ids],
    );
    return rows.map(toMedia);
  }

  attach(ids: readonly string[], wish: AttachWish, now: Date): Promise<Media[] | AttachRefusal> {
    return inTransaction(this.pool, async (client) => {
      const media = await lockRows(client, ids);
      const decisions = ids.map((id) => decideAttach(media.get(id), wish, now));
      const position = decisions.findIndex((it) => it === 'NOT_FOUND' || it === 'CONFLICT');
      const refusal = decisions[position];
      if (refusal === 'NOT_FOUND' || refusal === 'CONFLICT') return { refusal, position };
      const { complaintId, purpose, resolutionNo } = wish.attachment;
      await client.query(
        `UPDATE media SET complaint_id = $2, purpose = $3, resolution_no = $4, expires_at = NULL
         WHERE id = ANY ($1)`,
        [
          ids.filter((_, index) => decisions[index] === 'ATTACH'),
          complaintId,
          purpose,
          resolutionNo,
        ],
      );
      return ids.flatMap((id) => {
        const item = media.get(id);
        return item ? { ...item, attachment: wish.attachment, expiresAt: null } : [];
      });
    });
  }

  release(ids: readonly string[], attachment: Attachment, now: Date): Promise<string[]> {
    return inTransaction(this.pool, async (client) => {
      const media = [...(await lockRows(client, ids)).values()];
      const of = (decision: string) =>
        media.filter((it) => decideRelease(it, attachment) === decision).map(({ id }) => id);
      await client.query(
        `UPDATE media SET complaint_id = NULL, purpose = NULL, resolution_no = NULL, expires_at = $2
         WHERE id = ANY ($1)`,
        [of('RELEASE'), after(now, DAY_MS)],
      );
      const removed = of('REMOVE');
      await client.query(`UPDATE media SET ${REMOVED} WHERE id = ANY ($2)`, [now, removed]);
      return removed;
    });
  }

  async expire(now: Date): Promise<string[]> {
    const { rows } = await this.pool.query<{ id: string }>(
      `UPDATE media SET ${REMOVED}
       WHERE id IN (SELECT id FROM media WHERE deleted_at IS NULL AND expires_at <= $1
                    ORDER BY expires_at LIMIT ${EXPIRE_BATCH} FOR UPDATE SKIP LOCKED)
         AND complaint_id IS NULL AND expires_at <= $1
       RETURNING id`,
      [now],
    );
    return rows.map(({ id }) => id);
  }

  /** The owner of a removed file is kept only as long as its place is counted. */
  async forgetOwners(now: Date): Promise<void> {
    await this.pool.query(
      `UPDATE media SET owner_id = NULL
       WHERE owner_id IS NOT NULL AND deleted_at IS NOT NULL AND upload_expires_at <= $1`,
      [now],
    );
    await this.pool.query('DELETE FROM erased_owner WHERE erased_at <= $1', [
      after(now, -ERASED_MS),
    ]);
  }

  deleteOwner(eventId: string, residentId: string, now: Date): Promise<string[]> {
    return inTransaction(this.pool, async (client) => {
      const { rowCount } = await client.query(
        `INSERT INTO processed_event (event_id, processed_at) VALUES ($1, $2)
         ON CONFLICT DO NOTHING`,
        [eventId, now],
      );
      if (rowCount === 0) return [];
      await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [residentId]);
      await client.query(
        `INSERT INTO erased_owner (owner_hash, erased_at) VALUES ($1, $2)
         ON CONFLICT (owner_hash) DO UPDATE SET erased_at = excluded.erased_at`,
        [hashOf(residentId), now],
      );
      const { rows } = await client.query<{ id: string }>(
        `UPDATE media SET ${REMOVED}, owner_id = NULL
         WHERE owner_type = 'RESIDENT' AND owner_id = $2 AND complaint_id IS NULL
           AND deleted_at IS NULL
         RETURNING id`,
        [now, residentId],
      );
      await client.query(
        `UPDATE media SET owner_id = NULL WHERE owner_type = 'RESIDENT' AND owner_id = $1`,
        [residentId],
      );
      return rows.map(({ id }) => id);
    });
  }

  async storageStates(ids: readonly string[]): Promise<Map<string, StorageState>> {
    const { rows } = await this.pool.query<{
      id: string;
      is_open: boolean;
      file_key: string | null;
      preview_key: string | null;
    }>(
      `SELECT id, deleted_at IS NULL AND status IN ('UPLOADING', 'PROCESSING') AS is_open,
              file_key, preview_key
       FROM media WHERE id::text = ANY ($1)`,
      [ids],
    );
    return new Map(
      rows.map(({ id, is_open, file_key, preview_key }) => [
        id,
        {
          needsUpload: is_open,
          resultKeys: is_open ? null : [file_key, preview_key].filter((key) => key !== null),
        },
      ]),
    );
  }
}

/** In the order of their IDs, so that two calls never wait for each other. */
async function lockRows(client: pg.PoolClient, ids: readonly string[]) {
  const { rows } = await client.query<MediaRow>(
    `SELECT ${MEDIA_COLUMNS} FROM media WHERE id = ANY ($1) AND deleted_at IS NULL
     ORDER BY id FOR UPDATE`,
    [ids],
  );
  return new Map(rows.map((row) => [row.id, toMedia(row)]));
}
