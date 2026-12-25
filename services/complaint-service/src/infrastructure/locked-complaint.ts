import type pg from 'pg';
import type { Complaint } from '../domain/complaint.ts';
import { toComplaint, type ComplaintRow } from './complaint-rows.ts';
import { lockStaff } from './staff-lock.ts';

/** The gateway gives up after a while, and nothing may be saved after that. */
export const limitTransaction = (client: pg.PoolClient, leftMs: () => number) =>
  client.query(`SELECT set_config('transaction_timeout', $1, true)`, [
    String(Math.max(1, Math.round(leftMs()))),
  ]);

/** The complaint stays as it is until the end of the transaction. */
export async function holdComplaint(client: pg.PoolClient, id: string): Promise<Complaint | null> {
  const { rows } = await client.query<ComplaintRow>(
    'SELECT * FROM complaint WHERE id = $1 FOR UPDATE',
    [id],
  );
  return rows[0] ? toComplaint(rows[0]) : null;
}

export interface StaffHold {
  readonly complaintId: string;
  readonly staffId: string;
  readonly leftMs: () => number;
}

/** First the staff member, then the complaint. Everything that holds both uses this order. */
export async function holdForStaff(
  client: pg.PoolClient,
  { complaintId, staffId, leftMs }: StaffHold,
) {
  await limitTransaction(client, leftMs);
  await lockStaff(client, staffId);
  const complaint = await holdComplaint(client, complaintId);
  const { rows } = await client.query<{ revision: number }>(
    'SELECT revision FROM staff_access WHERE staff_id = $1',
    [staffId],
  );
  return { complaint, knownRevision: rows[0]?.revision ?? null };
}
