import { InvalidEventError, type DomainEvent } from '@msrp/contracts/events';
import type { ComplaintStore } from './complaint-store.ts';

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
