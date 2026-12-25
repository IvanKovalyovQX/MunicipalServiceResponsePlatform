import type { ComplaintEmail, ResidentContact } from '@msrp/contracts/internal';
import type { ComplaintSource, ContactSource } from '../application/ports.ts';
import {
  parseComplaintEmail,
  parseContact,
  parseRecipients,
  type ComplaintDelivery,
  type ComplaintNotice,
} from '../domain/complaint-notice.ts';
import { getInternal, type InternalApi } from './internal-get.ts';

const queryOf = ({ kind, resolutionNo }: ComplaintNotice) =>
  new URLSearchParams({
    event: kind,
    ...(resolutionNo !== null && { resolutionNo: String(resolutionNo) }),
  }).toString();

/** `null` from JSON is an invalid answer; a missing one was a 410. */
async function parsed<T>(answer: Promise<unknown>, parse: (value: unknown) => T) {
  const value = await answer;
  return value === null ? null : parse(value);
}

export class ComplaintClient implements ComplaintSource {
  constructor(private readonly api: InternalApi) {}

  recipients(notice: ComplaintNotice): Promise<string[] | null> {
    const path = `/internal/complaints/${notice.complaintId}/recipients?${queryOf(notice)}`;
    return parsed(this.get(path, notice), parseRecipients);
  }

  email(delivery: ComplaintDelivery): Promise<ComplaintEmail | null> {
    const { complaintId, residentId, kind } = delivery;
    const query = queryOf(delivery);
    const path = `/internal/complaints/${complaintId}/recipients/${residentId}?${query}`;
    return parsed(this.get(path, delivery), (value) => parseComplaintEmail(value, kind));
  }

  private get(path: string, { correlationId }: ComplaintNotice): Promise<unknown> {
    return getInternal(this.api, { name: 'COMPLAINT', path, correlationId });
  }
}

export class ContactClient implements ContactSource {
  constructor(private readonly api: InternalApi) {}

  contact({ residentId, correlationId }: ComplaintDelivery): Promise<ResidentContact | null> {
    const path = `/internal/residents/${residentId}/contact`;
    return parsed(getInternal(this.api, { name: 'IDENTITY', path, correlationId }), parseContact);
  }
}
