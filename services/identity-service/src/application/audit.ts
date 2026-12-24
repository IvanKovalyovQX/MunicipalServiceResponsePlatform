import type { Connection } from '../infrastructure/database.ts';
import { staffAuditLog, type AuditAction } from '../infrastructure/schema.ts';
import { newId } from './ids.ts';

export interface AuditEntry {
  /** Null for a command run on the server. */
  readonly actorId: string | null;
  readonly subjectType: 'STAFF' | 'ACCESS_REQUEST';
  readonly subjectId: string;
  readonly action: AuditAction;
  /** IDs and fixed values only: no email, name or reason text. */
  readonly old: Readonly<Record<string, unknown>>;
  readonly new: Readonly<Record<string, unknown>>;
}

/** Writes the entry in the transaction of the action, so that neither exists without the other. */
export async function writeAudit(tx: Connection, entry: AuditEntry, now: Date): Promise<void> {
  await tx.insert(staffAuditLog).values({ id: newId(now), ...entry, createdAt: now });
}
