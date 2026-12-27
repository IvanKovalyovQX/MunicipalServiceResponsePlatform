import { randomUUID } from 'node:crypto';
import type { EventType } from '@msrp/contracts/events';
import type { Clock } from '@msrp/service-kit';
import { and, eq, gte, inArray, isNotNull, isNull, lt } from 'drizzle-orm';
import { openDatabase, type Transaction } from '../infrastructure/database.ts';
import { authChallenge, citizen, emailRequest, outbox, session } from '../infrastructure/schema.ts';
import { publish } from './email-requests.ts';
import { eraseResident } from './erase-resident.ts';

/** Ask for an email. An old one must not be sent (NOT-07). */
const EMAIL_EVENTS: EventType[] = ['identity.email-requested.v1', 'staff.access-decided.v1'];

export interface RestoredIdentity {
  /** Accounts that residents have deleted, as all readable backups know them. */
  readonly deleted: readonly { readonly id: string; readonly deletedAt: Date }[];
  /** Changes of data since then may be unknown to other services. */
  readonly dataEventsFrom: Date;
  /** Emails that were asked for since then are sent, older ones never. */
  readonly emailEventsFrom: Date;
}

export interface IdentityCleanUp {
  readonly erased: number;
  /** IDs that the backup does not know. They are saved, so that the next backup knows them. */
  readonly remembered: number;
  readonly sessions: number;
  readonly links: number;
  readonly events: number;
  readonly droppedEmailEvents: number;
}

/**
 * Brings accounts, sessions and links of a restored database to where they must be before anybody
 * uses it (PRV-07, NFR-07). Only the restore calls this, while no service runs. All or nothing.
 */
export async function cleanRestoredIdentity(
  databaseUrl: string,
  input: RestoredIdentity,
  clock: Clock,
): Promise<IdentityCleanUp> {
  const { db, pool } = openDatabase(databaseUrl);
  try {
    return await db.transaction(async (tx) => {
      const now = clock.now();
      const accounts = await deleteAccounts(tx, input.deleted, now);
      return { ...accounts, ...(await endAccess(tx, now)), ...(await markEvents(tx, input, now)) };
    });
  } finally {
    await pool.end();
  }
}

const newRequest = () => ({ correlationId: randomUUID() });

async function deleteAccounts(tx: Transaction, deleted: RestoredIdentity['deleted'], now: Date) {
  let [erased, remembered] = [0, 0];
  for (const account of deleted) {
    const [known] = await tx
      .select({ deletedAt: citizen.deletedAt })
      .from(citizen)
      .where(eq(citizen.id, account.id));
    if (!known) {
      await tx.insert(citizen).values(account);
      // Its files can be in the backup: `media` is saved a moment later than `identity`.
      const data = { citizenId: account.id };
      await publish(tx, { type: 'citizen.deleted.v1', data }, newRequest(), now);
      remembered += 1;
    } else if (!known.deletedAt) {
      await eraseResident(tx, account, newRequest(), now);
      erased += 1;
    }
  }
  return { erased, remembered };
}

/** Passwords, blocks, roles and 2FA stay those of the backup. */
async function endAccess(tx: Transaction, now: Date) {
  const sessions = await tx
    .update(session)
    .set({ revokedAt: now })
    .where(isNull(session.revokedAt));
  await tx.update(authChallenge).set({ consumedAt: now }).where(isNull(authChallenge.consumedAt));
  const links = await tx
    .update(emailRequest)
    .set({ cancelledAt: now })
    .where(
      and(
        isNotNull(emailRequest.expiresAt),
        isNull(emailRequest.usedAt),
        isNull(emailRequest.cancelledAt),
      ),
    );
  return { sessions: sessions.rowCount ?? 0, links: links.rowCount ?? 0 };
}

async function markEvents(
  tx: Transaction,
  { dataEventsFrom, emailEventsFrom }: RestoredIdentity,
  now: Date,
) {
  const again = async (types: EventType[], from?: Date) => {
    const { rowCount } = await tx
      .update(outbox)
      .set({ publishedAt: null })
      .where(and(inArray(outbox.type, types), from && gte(outbox.occurredAt, from)));
    return rowCount ?? 0;
  };
  const events =
    (await again(['citizen.deleted.v1'])) +
    (await again(['staff.access-changed.v1'], dataEventsFrom)) +
    (await again(EMAIL_EVENTS, emailEventsFrom));
  const dropped = await tx
    .update(outbox)
    .set({ publishedAt: now })
    .where(
      and(
        inArray(outbox.type, EMAIL_EVENTS),
        lt(outbox.occurredAt, emailEventsFrom),
        isNull(outbox.publishedAt),
      ),
    );
  return { events, droppedEmailEvents: dropped.rowCount ?? 0 };
}
