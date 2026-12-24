import { describeError, type Clock } from '@msrp/service-kit';
import { backoffMs } from '../domain/backoff.ts';
import { DeliveryError } from '../domain/delivery-error.ts';
import { isPastRetryLimit, nextAttemptAt, type Delivery } from '../domain/delivery.ts';
import { renderEmail } from '../domain/templates.ts';
import type { Log } from './log.ts';
import { pause } from './pause.ts';
import type { DeliveryStore, Mailer, NoticeSource, Outcome } from './ports.ts';

export interface SenderOptions {
  readonly store: DeliveryStore;
  readonly notices: NoticeSource;
  readonly mailer: Mailer;
  readonly clock: Clock;
  readonly log: Log;
  /** Emails sent at the same time. */
  readonly workers?: number;
  /** Real time between two looks at the table when nothing is due. */
  readonly pollMs?: number;
}

const codeOf = (error: unknown): string => {
  if (error instanceof DeliveryError) return error.code;
  const { code, type } = describeError(error);
  return code ?? type;
};

/** Sends due emails until it is stopped. */
export class Sender {
  readonly #options: SenderOptions;
  readonly #stopping = new AbortController();
  #workers: Promise<void>[] = [];
  /** Being handled by this process, even if the database lock was lost with its connection. */
  readonly #inHand = new Set<string>();
  /** Accepted by the mail server, but the database failed before that was saved. */
  readonly #unsavedSentAt = new Map<string, Date>();

  constructor(options: SenderOptions) {
    this.#options = options;
  }

  start(): void {
    this.#workers = Array.from({ length: this.#options.workers ?? 4 }, () => this.#work());
  }

  /** Finishes the emails in hand. */
  async stop(): Promise<void> {
    this.#stopping.abort();
    await Promise.all(this.#workers);
  }

  async #work(): Promise<void> {
    const { signal } = this.#stopping;
    let failures = 0;
    while (!signal.aborted) {
      try {
        const handled = await this.sendNext();
        failures = 0;
        if (!handled) await pause(this.#options.pollMs ?? 1_000, signal);
      } catch (error) {
        this.#options.log('error', 'delivery table unavailable', { error: describeError(error) });
        await pause(backoffMs(failures++), signal);
      }
    }
  }

  /** Handles one due delivery. Returns false when nothing is due. */
  async sendNext(): Promise<boolean> {
    let eventId: string | undefined;
    try {
      const handled = await this.#options.store.handleNextDue(
        this.#options.clock.now(),
        [...this.#inHand],
        (delivery) => {
          eventId = delivery.eventId;
          this.#inHand.add(eventId);
          return this.#handle(delivery);
        },
      );
      if (eventId) this.#unsavedSentAt.delete(eventId);
      return handled;
    } finally {
      if (eventId) this.#inHand.delete(eventId);
    }
  }

  async #handle(delivery: Delivery): Promise<Outcome> {
    const { clock, log } = this.#options;
    const { eventId, correlationId, kind } = delivery;
    const attempts = delivery.attempts + 1;
    const alreadySentAt = this.#unsavedSentAt.get(eventId);
    if (alreadySentAt) return { status: 'SENT', attempts, sentAt: alreadySentAt };
    if (isPastRetryLimit(delivery, clock.now())) {
      log('error', 'email not sent within the retry limit', { eventId, correlationId, kind });
      return { status: 'FAILED', attempts: delivery.attempts };
    }
    try {
      const sent = await this.#send(delivery);
      if (!sent) {
        log('info', 'email no longer needed, not sent', { eventId, correlationId, kind });
        return { status: 'CANCELLED', attempts };
      }
      const sentAt = clock.now();
      this.#unsavedSentAt.set(eventId, sentAt);
      return { status: 'SENT', attempts, sentAt };
    } catch (error) {
      const errorCode = codeOf(error);
      const retryAt = nextAttemptAt(delivery, clock.now());
      const fields = { eventId, correlationId, kind, attempts, error: describeError(error) };
      if (!retryAt) {
        log('error', 'email not sent within the retry limit', fields);
        return { status: 'FAILED', attempts, errorCode };
      }
      log('warn', 'email not sent, will retry', fields);
      return { status: 'PENDING', attempts, errorCode, nextAttemptAt: retryAt };
    }
  }

  /** Returns false when identity-service says the email must not be sent any more. */
  async #send(delivery: Delivery): Promise<boolean> {
    const notice = await this.#options.notices.fetch(delivery);
    if (!notice) return false;
    const email = renderEmail(notice);
    await this.#options.mailer.send({ ...email, to: notice.recipient, id: delivery.eventId });
    return true;
  }
}
