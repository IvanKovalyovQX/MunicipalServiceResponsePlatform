import { InvalidEventError, parseEvent } from '@msrp/contracts/events';
import type { Clock } from '@msrp/service-kit';
import { emailFor } from '../domain/delivery.ts';
import type { DeliveryStore } from './ports.ts';

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

function parseJson(content: Buffer): unknown {
  try {
    return JSON.parse(content.toString('utf8'));
  } catch {
    // The original error quotes the content.
    throw new InvalidEventError('not JSON');
  }
}

/**
 * Saves the delivery an event asks for. The message is checked before the event ID is looked up:
 * a broken copy of a known event is an error, not a duplicate (AC-NFR-13).
 * Throws InvalidEventError when the message can never be processed; any other error is temporary.
 */
export async function receiveEvent(
  content: Buffer,
  store: DeliveryStore,
  clock: Clock,
): Promise<void> {
  const event = parseEvent(parseJson(content));
  const email = emailFor(event);
  if (!email) throw new InvalidEventError('no email for this type');
  const { eventId, correlationId } = event;
  await store.add({ ...email, eventId, correlationId, createdAt: clock.now() });
}

/** The event ID of an invalid message for the log, or null when that field holds anything else. */
export function eventIdOf(content: Buffer): string | null {
  try {
    const value = parseJson(content) as { eventId?: unknown } | null;
    const id = value?.eventId;
    return typeof id === 'string' && UUID.test(id) ? id : null;
  } catch {
    return null;
  }
}
