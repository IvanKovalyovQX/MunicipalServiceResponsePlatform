import { InvalidEventError, type DomainEvent } from '@msrp/contracts/events';
import type { Clock } from '@msrp/service-kit';
import { thresholdNoticeFor } from '../domain/threshold-email.ts';
import type { ThresholdStore } from './threshold-ports.ts';

/** Only saves the event. Asking for recipients here would hold up the queue. */
export async function receiveThresholdEvent(
  event: DomainEvent,
  store: Pick<ThresholdStore, 'add'>,
  clock: Clock,
): Promise<void> {
  const notice = thresholdNoticeFor(event);
  if (!notice) throw new InvalidEventError('not about a threshold');
  const { eventId, correlationId } = event;
  await store.add({ ...notice, eventId, correlationId, createdAt: clock.now() });
}
