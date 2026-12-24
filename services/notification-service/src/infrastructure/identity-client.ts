import type { Notice } from '@msrp/contracts/internal';
import { CORRELATION_HEADER, SERVICE_TOKEN_HEADER } from '@msrp/service-kit';
import type { NoticeSource } from '../application/ports.ts';
import { DeliveryError } from '../domain/delivery-error.ts';
import type { Delivery } from '../domain/delivery.ts';
import { parseNotice } from '../domain/notice.ts';

export interface IdentityOptions {
  readonly baseUrl: string;
  readonly token: string;
  /** Origins that links in emails may lead to. */
  readonly linkOrigins: readonly string[];
  readonly timeoutMs?: number;
}

function pathFor({ kind, referenceId }: Delivery): string {
  const isDecision = kind === 'staff-access-approved' || kind === 'staff-access-rejected';
  return isDecision
    ? `/internal/access-requests/${referenceId}/notice`
    : `/internal/email-requests/${referenceId}`;
}

/** Responses hold addresses and links, so nothing here logs them or puts them in an error. */
export class IdentityClient implements NoticeSource {
  constructor(private readonly options: IdentityOptions) {}

  async fetch(delivery: Delivery): Promise<Notice | null> {
    const { status, body } = await this.#get(delivery);
    if (status === 410) return null;
    // Also 404: it comes from a wrong address or a proxy, and must not lose the email.
    if (status !== 200) throw new DeliveryError(`IDENTITY_${status}`);
    const notice = parseNotice(body, this.options.linkOrigins);
    if (notice.template !== delivery.kind) throw new DeliveryError('UNEXPECTED_TEMPLATE');
    return notice;
  }

  async #get(delivery: Delivery): Promise<{ status: number; body: unknown }> {
    const { baseUrl, token, timeoutMs = 5_000 } = this.options;
    try {
      const response = await fetch(new URL(pathFor(delivery), baseUrl), {
        headers: {
          accept: 'application/json',
          [SERVICE_TOKEN_HEADER]: token,
          [CORRELATION_HEADER]: delivery.correlationId,
        },
        // A redirect would send the credential to another address.
        redirect: 'error',
        signal: AbortSignal.timeout(timeoutMs),
      });
      const { status } = response;
      if (status === 200) return { status, body: await response.json() };
      await response.body?.cancel();
      return { status, body: undefined };
    } catch (cause) {
      throw new DeliveryError('IDENTITY_UNAVAILABLE', { cause });
    }
  }
}
