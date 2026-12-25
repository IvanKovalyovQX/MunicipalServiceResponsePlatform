import { describeError, type Clock } from '@msrp/service-kit';
import { backoffMs } from '../domain/backoff.ts';
import { type ComplaintDelivery, type ComplaintNotice } from '../domain/complaint-notice.ts';
import { renderComplaintEmail } from '../domain/complaint-templates.ts';
import { DeliveryError } from '../domain/delivery-error.ts';
import { isPastRetryLimit, nextAttemptAt } from '../domain/delivery.ts';
import type { Log } from './log.ts';
import { pause } from './pause.ts';
import type {
  ComplaintDeliveryStore,
  ComplaintSource,
  ContactSource,
  Mailer,
  NoticeOutcome,
  Outcome,
} from './ports.ts';

export interface ComplaintSenderOptions {
  readonly store: ComplaintDeliveryStore;
  readonly complaints: ComplaintSource;
  readonly contacts: ContactSource;
  readonly mailer: Mailer;
  readonly citizenWebUrl: string;
  readonly clock: Clock;
  readonly log: Log;
  /** Real time between two looks at a table when nothing is due. */
  readonly pollMs?: number;
}

/** With the consumers they need fewer connections than the pool has. */
const NOTICE_WORKERS = 2;
const EMAIL_WORKERS = 4;

type Unfinished = Extract<Outcome, { status: 'FAILED' | 'PENDING' }>;

const codeOf = (error: unknown): string => {
  if (error instanceof DeliveryError) return error.code;
  const { code, type } = describeError(error);
  return code ?? type;
};

/**
 * Turns each notice into one waiting email per recipient, and sends those. Every recipient has
 * attempts of its own, so a failure for one never repeats or delays the email of another.
 */
export class ComplaintSender {
  readonly #options: ComplaintSenderOptions;
  readonly #stopping = new AbortController();
  #workers: Promise<void>[] = [];
  /** Being handled by this process, even if the database lock was lost with its connection. */
  readonly #inHand = new Set<string>();
  /** Accepted by the mail server, but the database failed before that was saved. */
  readonly #unsavedSentAt = new Map<string, Date>();

  constructor(options: ComplaintSenderOptions) {
    this.#options = options;
  }

  start(): void {
    const { store, clock } = this.#options;
    const expandNext = () => store.nextNotice(clock.now(), (notice) => this.#expand(notice));
    this.#workers = [
      ...Array.from({ length: NOTICE_WORKERS }, () => this.#work(expandNext)),
      ...Array.from({ length: EMAIL_WORKERS }, () => this.#work(() => this.#sendNext())),
    ];
  }

  /** Finishes what is in hand. */
  async stop(): Promise<void> {
    this.#stopping.abort();
    await Promise.all(this.#workers);
  }

  async #work(next: () => Promise<boolean>): Promise<void> {
    const { signal } = this.#stopping;
    let failures = 0;
    while (!signal.aborted) {
      try {
        const handled = await next();
        failures = 0;
        if (!handled) await pause(this.#options.pollMs ?? 1_000, signal);
      } catch (error) {
        const fields = { error: describeError(error) };
        this.#options.log('error', 'complaint email tables unavailable', fields);
        await pause(backoffMs(failures++), signal);
      }
    }
  }

  async #expand(notice: ComplaintNotice): Promise<NoticeOutcome> {
    const fields = fieldsOf(notice);
    const attempts = notice.attempts + 1;
    if (isPastRetryLimit(notice, this.#options.clock.now())) return this.#giveUp(notice, fields);
    try {
      const residentIds = await this.#options.complaints.recipients(notice);
      if (residentIds) return { status: 'EXPANDED', attempts, residentIds };
      this.#options.log('info', 'complaint email no longer needed, not sent', fields);
      return { status: 'CANCELLED', attempts };
    } catch (error) {
      return this.#failed(notice, error, fields);
    }
  }

  async #sendNext(): Promise<boolean> {
    let id: string | undefined;
    try {
      const handled = await this.#options.store.nextDelivery(
        this.#options.clock.now(),
        [...this.#inHand],
        (delivery) => {
          id = delivery.id;
          this.#inHand.add(id);
          return this.#handle(delivery);
        },
      );
      if (id) this.#unsavedSentAt.delete(id);
      return handled;
    } finally {
      if (id) this.#inHand.delete(id);
    }
  }

  async #handle(delivery: ComplaintDelivery): Promise<Outcome> {
    const { clock, log } = this.#options;
    const attempts = delivery.attempts + 1;
    const alreadySentAt = this.#unsavedSentAt.get(delivery.id);
    if (alreadySentAt) return { status: 'SENT', attempts, sentAt: alreadySentAt };
    // The delivery ID leads to nobody once the email is finished.
    const fields = { ...fieldsOf(delivery), deliveryId: delivery.id };
    if (isPastRetryLimit(delivery, clock.now())) return this.#giveUp(delivery, fields);
    try {
      if (!(await this.#send(delivery))) {
        log('info', 'complaint email no longer needed, not sent', fields);
        return { status: 'CANCELLED', attempts };
      }
      const sentAt = clock.now();
      this.#unsavedSentAt.set(delivery.id, sentAt);
      return { status: 'SENT', attempts, sentAt };
    } catch (error) {
      return this.#failed(delivery, error, fields);
    }
  }

  /** Returns false when this person must not get the email any more. */
  async #send(delivery: ComplaintDelivery): Promise<boolean> {
    const { complaints, contacts, mailer, citizenWebUrl } = this.#options;
    const content = await complaints.email(delivery);
    const contact = content && (await contacts.contact(delivery));
    if (!contact) return false;
    const { complaintId, kind, id } = delivery;
    const { locale, email: to } = contact;
    const email = renderComplaintEmail({ complaintId, kind, content, locale, citizenWebUrl });
    await mailer.send({ ...email, to, id });
    return true;
  }

  #failed(item: ComplaintNotice, error: unknown, fields: object): Unfinished {
    const { clock, log } = this.#options;
    const attempts = item.attempts + 1;
    const errorCode = codeOf(error);
    const retryAt = nextAttemptAt(item, clock.now());
    const details = { ...fields, attempts, code: errorCode, error: describeError(error) };
    if (!retryAt) {
      log('error', 'complaint email not sent within the retry limit', details);
      return { status: 'FAILED', attempts, errorCode };
    }
    log('warn', 'complaint email not sent, will retry', details);
    return { status: 'PENDING', attempts, errorCode, nextAttemptAt: retryAt };
  }

  #giveUp({ attempts }: ComplaintNotice, fields: object): Unfinished {
    this.#options.log('error', 'complaint email not sent within the retry limit', { ...fields });
    return { status: 'FAILED', attempts };
  }
}

/** For the log: never a resident. */
const fieldsOf = ({ eventId, correlationId, kind }: ComplaintNotice) => ({
  eventId,
  correlationId,
  kind,
});
