import { randomUUID } from 'node:crypto';
import type { MediaFacts, MediaFactsList } from '@msrp/contracts/internal';
import { SERVICE_TOKEN_HEADER } from '@msrp/service-kit';
import type pg from 'pg';
import { toChangeEvent } from '../../src/application/change-event.ts';
import { SETTINGS } from '../../src/domain/fixtures.ts';
import { transition, type Change, type Command } from '../../src/domain/transitions.ts';
import {
  insertLog,
  toColumns,
  toComplaint,
  type ComplaintRow,
} from '../../src/infrastructure/complaint-rows.ts';
import { inTransaction } from '../../src/infrastructure/database.ts';
import { addEvent } from '../../src/infrastructure/outbox.ts';

/** Rows of a new complaint, for tests of other packages. */
export { complaint } from '../../src/domain/fixtures.ts';
export { addEvent } from '../../src/infrastructure/outbox.ts';
export { insertComplaint, insertLog } from '../../src/infrastructure/complaint-rows.ts';

export interface FixtureOptions {
  readonly pool: pg.Pool;
  readonly mediaUrl: string;
  readonly mediaToken: string;
  /** Every change also writes its event, as the service does. */
  readonly hasEvents?: boolean;
}
interface Who {
  readonly staffId: string;
  /** The present when missing. */
  readonly at?: Date;
}

/**
 * Staff work for tests of what residents see, also at another time. Tests of staff actions use the
 * actions themselves. The domain
 * decides every status, and evidence is attached by media-service. It writes no
 * event unless asked.
 */
export class ComplaintFixture {
  constructor(private readonly options: FixtureOptions) {}

  take = (id: string, who: Who) => this.change(id, who, { action: 'take' });

  reject = (id: string, who: Who & { readonly reason: string; readonly comment: string }) =>
    this.change(id, who, { action: 'reject', reason: who.reason, comment: who.comment });

  /** By its author. */
  reopen = (id: string, reason: string, at?: Date) =>
    this.change(id, { ...(at && { at }) }, { action: 'reopen', reason });

  /** Of a complaint that this person has taken, with own files. */
  async close(
    id: string,
    who: Who & { readonly mediaIds: readonly string[]; readonly comment?: string },
  ): Promise<Change> {
    const { mediaIds, staffId, comment } = who;
    const facts = (await this.media<MediaFactsList>('query', { mediaIds })).items;
    const evidence = facts.map(({ id: mediaId, kind, status, ownerId }) => ({
      ...{ id: mediaId, type: kind, status, ownerId: ownerId ?? null },
    }));
    const command = {
      action: 'close',
      evidence,
      ...(comment !== undefined && { comment }),
    } as const;
    return this.change(id, who, command, async (client, { complaint }) => {
      const { resolutionNo, cityId } = complaint;
      await this.media('attachments', {
        ...{ complaintId: id, ownerType: 'STAFF', ownerId: staffId, cityId },
        ...{ purpose: 'EVIDENCE', resolutionNo, mediaIds },
      });
      for (const [position, fact] of facts.entries()) {
        await insertEvidence(client, id, resolutionNo, position + 1, fact);
      }
    });
  }

  private change(
    id: string,
    { staffId, at }: Partial<Who>,
    command: Command,
    also: (client: pg.PoolClient, change: Change) => Promise<void> = () => Promise.resolve(),
  ): Promise<Change> {
    return inTransaction(this.options.pool, async (client) => {
      const { rows } = await client.query<ComplaintRow>(
        'SELECT * FROM complaint WHERE id = $1 FOR UPDATE',
        [id],
      );
      if (!rows[0]) throw new Error('No such complaint');
      const complaint = toComplaint(rows[0]);
      const change = transition(complaint, command, {
        actor: staffId
          ? { type: 'STAFF', id: staffId, role: 'EXECUTOR', revision: 1 }
          : { type: 'RESIDENT', id: complaint.authorId ?? '' },
        expectedVersion: complaint.version,
        settings: SETTINGS,
        clock: { now: () => at ?? new Date() },
      });
      const columns = toColumns(change.complaint);
      const names = Object.keys(columns).map((name, index) => `${name} = $${index + 2}`);
      await client.query(`UPDATE complaint SET ${names.join(', ')} WHERE id = $1`, [
        id,
        ...Object.values(columns),
      ]);
      await insertLog(client, change.log);
      if (this.options.hasEvents) {
        await addEvent(client, toChangeEvent(change), randomUUID(), change.log.createdAt);
      }
      await also(client, change);
      return change;
    });
  }

  private async media<T>(path: string, body: object): Promise<T> {
    const { mediaUrl, mediaToken } = this.options;
    const response = await fetch(`${mediaUrl}/internal/media/${path}`, {
      method: 'POST',
      headers: { [SERVICE_TOKEN_HEADER]: mediaToken, 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (response.status !== 200) throw new Error(`${path} answered ${response.status}`);
    return (await response.json()) as T;
  }
}

const insertEvidence = (
  client: pg.PoolClient,
  complaintId: string,
  resolutionNo: number,
  position: number,
  { id, kind, status, reason }: MediaFacts,
) =>
  client.query(
    `INSERT INTO complaint_media
       (complaint_id, media_id, position, media_type, kind, resolution_no, status, reason)
     VALUES ($1, $2, $3, $4, 'EVIDENCE', $5, $6, $7)`,
    [complaintId, id, position, kind, resolutionNo, status, reason ?? null],
  );
