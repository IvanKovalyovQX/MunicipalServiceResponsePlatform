import { eq } from 'drizzle-orm';
import type { Transaction } from '../infrastructure/database.ts';
import { citizen, citizenIdentity, emailRequest, session } from '../infrastructure/schema.ts';
import type { RequestInfo } from './context.ts';
import { publish } from './email-requests.ts';

/** PRV-07, DF-13. Only the ID and the deletion time remain. Other services hear of it. */
export async function eraseResident(
  tx: Transaction,
  { id, deletedAt }: { readonly id: string; readonly deletedAt: Date },
  info: Pick<RequestInfo, 'correlationId'>,
  now: Date,
): Promise<void> {
  await tx.delete(session).where(eq(session.accountId, id));
  await tx.delete(citizenIdentity).where(eq(citizenIdentity.citizenId, id));
  await tx.delete(emailRequest).where(eq(emailRequest.accountId, id));
  const erased = {
    email: null,
    emailVerifiedAt: null,
    passwordHash: null,
    locale: null,
    createdAt: null,
  };
  await tx
    .update(citizen)
    .set({ ...erased, deletedAt })
    .where(eq(citizen.id, id));
  await publish(tx, { type: 'citizen.deleted.v1', data: { citizenId: id } }, info, now);
}
