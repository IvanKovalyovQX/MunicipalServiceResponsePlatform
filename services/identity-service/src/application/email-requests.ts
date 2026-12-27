import type { Locale } from '@msrp/contracts';
import type { DomainEvent, EmailRequestKind } from '@msrp/contracts/events';
import type { AccountType, EmailTemplate } from '@msrp/contracts/internal';
import { and, eq, inArray, isNull } from 'drizzle-orm';
import { isLinkUsable, LINK_HOURS, type LinkKind } from '../domain/one-time-link.ts';
import type { Connection } from '../infrastructure/database.ts';
import { emailRequest, outbox } from '../infrastructure/schema.ts';
import type { Context, RequestInfo } from './context.ts';
import { newId } from './ids.ts';
import { invalidToken } from './problems.ts';

const isLinkKind = (kind: EmailTemplate): kind is LinkKind => kind in LINK_HOURS;

export interface NewEmailRequest {
  readonly kind: EmailTemplate;
  readonly accountType: AccountType;
  /** The account, or an address when there is none. */
  readonly to: { readonly accountId: string } | { readonly recipient: string };
  readonly locale: Locale;
  readonly returnTo?: string | null;
  readonly linkHours?: number;
  readonly accessRequestId?: string;
}

/** Stores what to send. The email itself is composed later, by notification-service. */
export async function insertEmailRequest(
  tx: Connection,
  request: NewEmailRequest,
  now: Date,
): Promise<string> {
  const id = newId(now);
  const { kind, to } = request;
  const hours = request.linkHours ?? (isLinkKind(kind) ? LINK_HOURS[kind] : null);
  await tx.insert(emailRequest).values({
    id,
    kind,
    accountType: request.accountType,
    accountId: 'accountId' in to ? to.accountId : null,
    recipient: 'recipient' in to ? to.recipient : null,
    accessRequestId: request.accessRequestId ?? null,
    locale: request.locale,
    returnTo: request.returnTo ?? null,
    linkHours: hours,
    expiresAt: hours === null ? null : new Date(now.getTime() + hours * 3_600_000),
    createdAt: now,
  });
  return id;
}

export async function publish(
  tx: Connection,
  { type, data }: Pick<DomainEvent, 'type' | 'data'>,
  info: Pick<RequestInfo, 'correlationId'>,
  now: Date,
): Promise<void> {
  await tx.insert(outbox).values({
    id: newId(now),
    type,
    payload: data,
    correlationId: info.correlationId,
    occurredAt: now,
  });
}

export async function requestEmail(
  tx: Connection,
  request: NewEmailRequest & { readonly kind: EmailRequestKind },
  info: RequestInfo,
  now: Date,
): Promise<void> {
  const emailRequestId = await insertEmailRequest(tx, request, now);
  const data = { emailRequestId, kind: request.kind };
  await publish(tx, { type: 'identity.email-requested.v1', data }, info, now);
}

/** Unused links stop working and their unsent emails are not sent. */
export async function cancelLinks(
  tx: Connection,
  accountId: string,
  kinds: readonly LinkKind[] | 'all',
  now: Date,
): Promise<void> {
  await tx
    .update(emailRequest)
    .set({ cancelledAt: now })
    .where(
      and(
        eq(emailRequest.accountId, accountId),
        isNull(emailRequest.usedAt),
        isNull(emailRequest.cancelledAt),
        kinds === 'all' ? undefined : inArray(emailRequest.kind, [...kinds]),
      ),
    );
}

export interface UsableLink {
  readonly requestId: string;
  readonly accountId: string;
  readonly returnTo: string | null;
}

/** Finds the link of a token. Any problem gives the same answer. */
export async function findLink(
  { links, clock }: Context,
  conn: Connection,
  token: string,
  kinds: readonly LinkKind[],
  lock = false,
): Promise<UsableLink> {
  const id = links.readId(token);
  if (!id) throw invalidToken();
  const query = conn.select().from(emailRequest).where(eq(emailRequest.id, id));
  const [found] = await (lock ? query.for('update') : query);
  if (
    !found?.accountId ||
    !kinds.some((kind) => kind === found.kind) ||
    !links.matches(token, id, found.kind) ||
    !isLinkUsable(found, clock.now())
  ) {
    throw invalidToken();
  }
  return { requestId: id, accountId: found.accountId, returnTo: found.returnTo };
}

/** Locks the link and marks it used: of two parallel requests only one succeeds. */
export async function useLink(
  context: Context,
  tx: Connection,
  token: string,
  kinds: readonly LinkKind[],
): Promise<UsableLink> {
  const link = await findLink(context, tx, token, kinds, true);
  await tx
    .update(emailRequest)
    .set({ usedAt: context.clock.now() })
    .where(eq(emailRequest.id, link.requestId));
  return link;
}
