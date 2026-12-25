import type pg from 'pg';
import { toChangeEvent } from '../application/change-event.ts';
import type { Change } from '../domain/transitions.ts';
import { insertLog, updateComplaint } from './complaint-rows.ts';
import { addEvent } from './outbox.ts';

/** The complaint, its log entry and its event belong to one transaction (LIF-10, invariant 6). */
export async function saveChange(client: pg.PoolClient, change: Change, correlationId: string) {
  await updateComplaint(client, change.complaint);
  await insertLog(client, change.log);
  await addEvent(client, toChangeEvent(change), correlationId, change.log.createdAt);
}
