import type { ComplaintEmail, ComplaintRecipients } from '@msrp/contracts/internal';
import type { Complaint } from '../domain/complaint.ts';
import { nothingToSend } from './problems.ts';

/** A result of a complaint that people are told about by email (NOT-01 to NOT-03). */
export type ReportedResult =
  | { readonly event: 'received' }
  | { readonly event: 'closed'; readonly resolutionNo: number }
  | { readonly event: 'rejected' };

export interface ReportedComplaint {
  readonly complaint: Complaint;
  readonly isCityPublished: boolean;
  readonly rejectedAt: Date | null;
}

export interface EmailStore {
  find(id: string): Promise<ReportedComplaint | null>;
  subscribers(id: string): Promise<string[]>;
  isSubscriber(id: string, residentId: string): Promise<boolean>;
}

/** D-04: a closing that was undone, or followed by another, is not reported any more. */
function stands({ status, resolutionNo }: Complaint, result: ReportedResult): boolean {
  switch (result.event) {
    case 'received':
      return true;
    case 'closed':
      return status === 'CLOSED' && resolutionNo === result.resolutionNo;
    case 'rejected':
      return status === 'REJECTED';
  }
}

/** The page of a subscriber does not open while the city is switched off (D-13). */
const reachesSubscribers = ({ isCityPublished }: ReportedComplaint, { event }: ReportedResult) =>
  event !== 'received' && isCityPublished;

/** What notification-service needs to know at the moment of sending. The only read of its kind. */
export class EmailReads {
  constructor(private readonly store: EmailStore) {}

  async recipients(id: string, result: ReportedResult): Promise<ComplaintRecipients> {
    const found = await this.find(id, result);
    const { authorId } = found.complaint;
    const subscribers = reachesSubscribers(found, result) ? await this.store.subscribers(id) : [];
    return {
      recipients: [
        ...(authorId ? [{ residentId: authorId, role: 'AUTHOR' as const }] : []),
        ...subscribers.map((residentId) => ({ residentId, role: 'SUBSCRIBER' as const })),
      ],
    };
  }

  async email(id: string, residentId: string, result: ReportedResult): Promise<ComplaintEmail> {
    const found = await this.find(id, result);
    if (found.complaint.authorId === residentId) return toEmail(found, result, 'AUTHOR');
    if (!reachesSubscribers(found, result)) throw nothingToSend();
    if (!(await this.store.isSubscriber(id, residentId))) throw nothingToSend();
    return toEmail(found, result, 'SUBSCRIBER');
  }

  private async find(id: string, result: ReportedResult): Promise<ReportedComplaint> {
    const found = await this.store.find(id);
    if (!found || !stands(found.complaint, result)) throw nothingToSend();
    return found;
  }
}

/** D-05, HIS-07. Never the description, a comment or a file. */
function toEmail(
  { complaint, rejectedAt }: ReportedComplaint,
  { event }: ReportedResult,
  role: ComplaintEmail['role'],
): ComplaintEmail {
  const { objectSnapshot, closedAt, rejection } = complaint;
  const isAuthor = role === 'AUTHOR';
  return {
    role,
    category: complaint.categoryName,
    submittedAt: complaint.createdAt.toISOString(),
    timeZone: complaint.cityTimezone,
    ...(isAuthor && { number: complaint.number }),
    ...((isAuthor || event !== 'rejected') && {
      object: { title: objectSnapshot.title, detail: objectSnapshot.detail },
    }),
    ...(event === 'closed' && closedAt && { closedAt: closedAt.toISOString() }),
    ...(event === 'rejected' && rejectedAt && { rejectedAt: rejectedAt.toISOString() }),
    ...(event === 'rejected' && rejection && { reason: rejection.name }),
  };
}
