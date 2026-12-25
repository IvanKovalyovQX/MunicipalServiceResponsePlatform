import { InvalidEventError, type DomainEvent } from '@msrp/contracts/events';
import type { Clock } from '@msrp/service-kit';
import type { Discard } from './discard.ts';
import type { MediaStore } from './ports.ts';

export interface ReceiveOptions {
  readonly store: Pick<MediaStore, 'deleteOwner'>;
  readonly discard: Pick<Discard, 'files'>;
  readonly clock: Clock;
}

/** DF-09: a deleted account loses its unattached files; attached ones stay without an owner. */
export async function receiveEvent(event: DomainEvent, options: ReceiveOptions): Promise<void> {
  if (event.type !== 'citizen.deleted.v1') throw new InvalidEventError('not for this queue');
  const { store, discard, clock } = options;
  const { citizenId } = event.data;
  await discard.files(await store.deleteOwner(event.eventId, citizenId, clock.now()));
}
