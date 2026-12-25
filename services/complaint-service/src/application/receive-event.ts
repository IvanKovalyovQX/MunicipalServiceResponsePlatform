import type { Clock } from '@msrp/service-kit';
import { InvalidEventError, type DomainEvent } from '@msrp/contracts/events';
import { coversWork } from '../domain/staff-access.ts';
import { transition } from '../domain/transitions.ts';
import type { ComplaintStore } from './complaint-store.ts';
import { logInfo } from './log.ts';
import type { StaffActionStore } from './staff-store.ts';

/** Each queue brings only its own events (spec 4.6). Neither handler calls another service. */
export async function receiveFileEvent(
  event: DomainEvent,
  store: Pick<ComplaintStore, 'applyFile'>,
): Promise<void> {
  if (event.type !== 'media.ready.v1' && event.type !== 'media.failed.v1') {
    throw new InvalidEventError('not for this queue');
  }
  const failure = event.type === 'media.failed.v1' ? event.data.reason : null;
  await store.applyFile(event.eventId, { id: event.data.mediaId, failure });
}

/** PRV-07: the complaints stay, and nothing says any more whose they were (spec 4.7). */
export async function receiveAccountEvent(
  event: DomainEvent,
  store: Pick<ComplaintStore, 'eraseCitizen'>,
): Promise<void> {
  if (event.type !== 'citizen.deleted.v1') throw new InvalidEventError('not for this queue');
  await store.eraseCitizen(event.eventId, event.data.citizenId);
}

/**
 * STF-06: returns to the queue what a person took with an older access and can no longer work on.
 * This holds for events in any order (spec 4.7).
 */
export async function receiveStaffEvent(
  event: DomainEvent,
  store: Pick<StaffActionStore, 'applyAccess'>,
  clock: Clock,
): Promise<void> {
  if (event.type !== 'staff.access-changed.v1') throw new InvalidEventError('not for this queue');
  const { data: access, eventId: id, correlationId } = event;
  const cause = access.active ? 'ACCESS_CHANGED' : 'BLOCKED';
  const count = await store.applyAccess({ id, correlationId }, access, (complaint) =>
    coversWork(access, complaint)
      ? null
      : transition(
          complaint,
          { action: 'release', cause },
          {
            ...{ actor: { type: 'SYSTEM' }, expectedVersion: complaint.version },
            ...{ settings: null, clock },
          },
        ),
  );
  if (count > 0) logInfo('complaints returned to the queue', { count, correlationId });
}
