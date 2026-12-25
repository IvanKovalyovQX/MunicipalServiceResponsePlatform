import { InvalidEventError, type DomainEvent } from '@msrp/contracts/events';
import type { Clock } from '@msrp/service-kit';
import { noticeFor } from '../domain/complaint-notice.ts';
import type { ComplaintDeliveryStore } from './ports.ts';

/** Only saves the event. Asking for recipients here would hold up the queue. */
export async function receiveComplaintEvent(
  event: DomainEvent,
  store: ComplaintDeliveryStore,
  clock: Clock,
): Promise<void> {
  const notice = noticeFor(event);
  if (!notice) throw new InvalidEventError('no email for this type');
  const { eventId, correlationId } = event;
  await store.add({ ...notice, eventId, correlationId, createdAt: clock.now() });
}

export async function receiveAccountEvent(
  event: DomainEvent,
  store: ComplaintDeliveryStore,
): Promise<void> {
  if (event.type !== 'citizen.deleted.v1') throw new InvalidEventError('not about a resident');
  await store.forget(event.data.citizenId);
}
