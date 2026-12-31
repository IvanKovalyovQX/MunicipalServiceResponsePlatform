import { describeError, type Clock } from '@msrp/service-kit';
import { backoffMs } from '../domain/backoff.ts';
import { isPastRetryLimit, nextAttemptAt } from '../domain/delivery.ts';
import {
  renderThresholdEmail,
  type ThresholdDelivery,
  type ThresholdNotice,
} from '../domain/threshold-email.ts';
import { codeOf } from './error-code.ts';
import type { Log, LogFields } from './log.ts';
import { pause } from './pause.ts';
import type { Mailer, Outcome } from './ports.ts';
import type {
  ControllerSource,
  ThresholdNoticeOutcome,
  ThresholdStore,
  UnitSource,
} from './threshold-ports.ts';

export interface ThresholdSenderOptions {
  readonly store: ThresholdStore;
  readonly controllers: ControllerSource;
  readonly units: UnitSource;
  readonly mailer: Mailer;
  readonly servicePortalUrl: string;
  readonly clock: Clock;
  readonly log: Log;
  /** Real time between two looks at a table when nothing is due. */
  readonly pollMs?: number;
}

type Unfinished = Extract<Outcome, { status: 'FAILED' | 'PENDING' }>;

/**
 * Emails to the controllers of a city about a unit above its threshold. One worker only: it uses
 * the last free connection of the pool, and any number of these emails holds up no other kind.
 */
export class ThresholdSender {
  readonly #options: ThresholdSenderOptions;
  readonly #stopping = new AbortController();
  #worker: Promise<void> | undefined;
  /** Accepted by the mail server, but the database failed before that was saved. */
  readonly #unsavedSentAt = new Map<string, Date>();

  constructor(options: ThresholdSenderOptions) {
    this.#options = options;
  }

  start(): void {
    this.#worker = this.#work();
  }

  /** Finishes what is in hand. */
  async stop(): Promise<void> {
    this.#stopping.abort();
    await this.#worker;
  }

  async #work(): Promise<void> {
    const { signal } = this.#stopping;
    let failures = 0;
    while (!signal.aborted) {
      try {
        // Both each time, so that neither table waits until the other one is empty.
        const expanded = await this.#expandNext();
        const sent = await this.#sendNext();
        failures = 0;
        if (!expanded && !sent) await pause(this.#options.pollMs ?? 1_000, signal);
      } catch (error) {
        const fields = { error: describeError(error) };
        this.#options.log('error', 'threshold email tables unavailable', fields);
        await pause(backoffMs(failures++), signal);
      }
    }
  }

  async #expandNext(): Promise<boolean> {
    const { store, clock, log } = this.#options;
    let given: LogFields | undefined;
    const handled = await store.nextNotice(clock.now(), async (notice) => {
      const outcome = await this.#expand(notice);
      if (outcome.status === 'EXPANDED') {
        const { cityId } = notice;
        given = { ...fieldsOf(notice), cityId, recipients: outcome.staffIds.length };
      }
      return outcome;
    });
    // Only now is it saved. A city without a controller is seen here, and nowhere else.
    if (given) log('info', 'threshold email given to its recipients', given);
    return handled;
  }

  async #expand(notice: ThresholdNotice): Promise<ThresholdNoticeOutcome> {
    const fields = fieldsOf(notice);
    if (isPastRetryLimit(notice, this.#options.clock.now())) return this.#giveUp(notice, fields);
    try {
      const staffIds = await this.#options.controllers.recipients(notice);
      return { status: 'EXPANDED', attempts: notice.attempts + 1, staffIds };
    } catch (error) {
      return this.#failed(notice, error, fields);
    }
  }

  async #sendNext(): Promise<boolean> {
    let id: string | undefined;
    const handled = await this.#options.store.nextDelivery(
      this.#options.clock.now(),
      (delivery) => {
        id = delivery.id;
        return this.#handle(delivery);
      },
    );
    if (id) this.#unsavedSentAt.delete(id);
    return handled;
  }

  async #handle(delivery: ThresholdDelivery): Promise<Outcome> {
    const { clock, log } = this.#options;
    const attempts = delivery.attempts + 1;
    const alreadySentAt = this.#unsavedSentAt.get(delivery.id);
    if (alreadySentAt) return { status: 'SENT', attempts, sentAt: alreadySentAt };
    // The delivery ID leads to nobody once the email is finished.
    const fields = { ...fieldsOf(delivery), deliveryId: delivery.id };
    if (isPastRetryLimit(delivery, clock.now())) return this.#giveUp(delivery, fields);
    try {
      if (!(await this.#send(delivery))) {
        log('info', 'threshold email no longer needed, not sent', fields);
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
  async #send(delivery: ThresholdDelivery): Promise<boolean> {
    const { controllers, units, mailer, servicePortalUrl } = this.#options;
    // First: who lost the role gets nothing, also while names cannot be read.
    const contact = await controllers.contact(delivery);
    if (!contact) return false;
    const unit = await units.name(delivery);
    const { locale, email: to } = contact;
    const email = renderThresholdEmail({ ...delivery, unit, locale, servicePortalUrl });
    await mailer.send({ ...email, to, id: delivery.id });
    return true;
  }

  #failed(item: ThresholdNotice, error: unknown, fields: object): Unfinished {
    const { clock, log } = this.#options;
    const attempts = item.attempts + 1;
    const errorCode = codeOf(error);
    const retryAt = nextAttemptAt(item, clock.now());
    if (!retryAt) return { ...this.#giveUp({ attempts }, fields), errorCode };
    const details = { ...fields, attempts, code: errorCode, error: describeError(error) };
    log('warn', 'threshold email not sent, will retry', details);
    return { status: 'PENDING', attempts, errorCode, nextAttemptAt: retryAt };
  }

  #giveUp({ attempts }: Pick<ThresholdNotice, 'attempts'>, fields: object) {
    this.#options.log('error', 'threshold email not sent within the retry limit', { ...fields });
    return { status: 'FAILED' as const, attempts };
  }
}

/** For the log: never a person or a name. */
const fieldsOf = ({ eventId, correlationId }: ThresholdNotice) => ({ eventId, correlationId });
