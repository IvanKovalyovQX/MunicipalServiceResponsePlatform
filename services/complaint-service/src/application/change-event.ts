import type { DomainEvent } from '@msrp/contracts/events';
import type { Change } from '../domain/transitions.ts';

/** IDs, codes and times only: never a comment, a text or a person (invariant 8). */
export function toChangeEvent({ complaint, log }: Change): Pick<DomainEvent, 'type' | 'data'> {
  const { id: complaintId, cityId, districtId, categoryId, unitId, version } = complaint;
  const place = { complaintId, cityId, districtId, categoryId, unitId, version };
  switch (log.action) {
    case 'take':
      return { type: 'complaint.taken.v1', data: place };
    case 'release':
    case 'return':
      return { type: 'complaint.released.v1', data: place };
    case 'transfer':
      return { type: 'complaint.transferred.v1', data: place };
    case 'reject': {
      if (!complaint.rejection) break;
      return {
        type: 'complaint.rejected.v1',
        data: { ...place, reasonCode: complaint.rejection.code },
      };
    }
    case 'close': {
      const { resolutionNo, slaStartedAt, dueAt, closedAt } = complaint;
      if (!closedAt) break;
      const times = {
        slaStartedAt: slaStartedAt.toISOString(),
        dueAt: dueAt.toISOString(),
        closedAt: closedAt.toISOString(),
      };
      return { type: 'complaint.closed.v1', data: { ...place, resolutionNo, ...times } };
    }
    case 'reopen': {
      const { resolutionNo, slaStartedAt, dueAt } = complaint;
      // Of the closing that was undone: the complaint itself has none any more.
      const { closedAt } = log.payload as { closedAt: string };
      const times = {
        closedAt,
        slaStartedAt: slaStartedAt.toISOString(),
        dueAt: dueAt.toISOString(),
      };
      return { type: 'complaint.reopened.v1', data: { ...place, resolutionNo, ...times } };
    }
    case 'overdue': {
      const { slaStartedAt, dueAt } = complaint;
      const times = { slaStartedAt: slaStartedAt.toISOString(), dueAt: dueAt.toISOString() };
      return { type: 'complaint.overdue.v1', data: { ...place, ...times } };
    }
  }
  throw new Error(`No event for ${log.action}`);
}
