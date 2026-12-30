import { InvalidEventError, parseEvent } from '@msrp/contracts/events';
import { isUuid, type Clock } from '@msrp/service-kit';
import { isComplaintEvent, type ComplaintEvent } from '../domain/complaint-facts.ts';
import { impossibleTime } from '../domain/event-times.ts';
import { logError } from './log.ts';
import { pause } from './pause.ts';
import type { FactStore, HistoryPage, HistorySource } from './ports.ts';

const LONGEST_WAIT_MS = 30_000;
const backoffMs = (failures: number) => Math.min(1_000 * 2 ** failures, LONGEST_WAIT_MS);

export interface History {
  readonly source: HistorySource;
  readonly store: FactStore;
  readonly clock: Clock;
  /** Called for each event that cannot be applied. */
  readonly onRefused?: () => void;
}

export function toComplaintEvent(value: unknown): ComplaintEvent {
  const event = parseEvent(value);
  if (!isComplaintEvent(event)) throw new InvalidEventError('not about a complaint');
  // Such an event can never be saved, and would hold up all later ones.
  const name = impossibleTime(event);
  if (name) throw new InvalidEventError(`${name} is no real time`);
  return event;
}

/** The events that can be applied. The others are logged by their ID. */
function readable({ events }: HistoryPage, onRefused?: () => void): ComplaintEvent[] {
  return events.flatMap((value) => {
    try {
      return [toComplaintEvent(value)];
    } catch (error) {
      if (!(error instanceof InvalidEventError)) throw error;
      const id = (value as { eventId?: unknown } | null)?.eventId;
      const eventId = isUuid(id) ? id : 'unknown';
      logError(`event of the history refused: ${error.reason}`, undefined, { eventId });
      onRefused?.();
      return [];
    }
  });
}

/** From the first page to the last. Returns whether every event was applied. */
async function readAll(
  { store, clock, onRefused }: History,
  page: (after: string | null) => Promise<HistoryPage>,
  check: () => void,
): Promise<boolean> {
  let isComplete = true;
  let after: string | null = null;
  do {
    const read = await page(after);
    check();
    const events = readable(read, onRefused);
    if (events.length < read.events.length) isComplete = false;
    await store.apply(events);
    after = read.next;
  } while (after !== null);
  check();
  await store.finishReading(isComplete, clock.now());
  return isComplete;
}

/**
 * Reads the whole history once, however long that takes: a page that fails is asked for again, and
 * a failure of the database starts the reading again.
 */
export async function keepReading(history: History, stopping: AbortSignal): Promise<void> {
  const { source, store } = history;
  const patient = async (after: string | null): Promise<HistoryPage> => {
    for (let failures = 0; ; failures++) {
      try {
        return await source.page(after, stopping);
      } catch (error) {
        stopping.throwIfAborted();
        logError('the history of complaints could not be read, will retry', error);
        await pause(backoffMs(failures), stopping);
        stopping.throwIfAborted();
      }
    }
  };
  for (let failures = 0; !stopping.aborted; failures++) {
    try {
      await store.alone((check) => readAll(history, patient, check), stopping);
      return;
    } catch (error) {
      if (stopping.aborted) return;
      logError('the history of complaints could not be saved, will retry', error);
      await pause(backoffMs(failures), stopping);
    }
  }
}

/**
 * Removes all facts and builds them again. Does not try twice: a failure after the removal leaves
 * the history incomplete, and the next start of the service or the next rebuild finishes the work.
 */
export async function rebuild(history: History) {
  const { source, store } = history;
  // Without an answer nothing has been removed yet.
  await source.page(null);
  return store.alone(async (check) => {
    check();
    await store.clear();
    const isComplete = await readAll(history, (after) => source.page(after), check);
    return { isComplete, ...(await store.count()) };
  });
}
