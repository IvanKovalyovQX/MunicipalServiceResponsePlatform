import { setTimeout as pause } from 'node:timers/promises';
import type { GeoObject, SubmitComplaint } from '@msrp/contracts';
import type { MediaFacts, SubmissionRules } from '@msrp/contracts/internal';
import { ProblemError, type Clock } from '@msrp/service-kit';
import type { MediaFile } from '../domain/complaint.ts';
import { DomainError } from '../domain/errors.ts';
import { localDay } from '../domain/local-day.ts';
import { assertMediaCount } from '../domain/media-rules.ts';
import { contentHash } from '../domain/request-hash.ts';
import { assertDailyLimit, submitComplaint } from '../domain/submit.ts';
import { checkFiles, toMediaFile, unavailableFile } from './file-checks.ts';
import { logError } from './log.ts';
import { OutageError, type Catalog, type Geo, type Media, type PublishedCity } from './ports.ts';
import {
  categoryDisabled,
  conflict,
  dailyLimit,
  invalid,
  notFound,
  reusedKey,
  stillRunning,
  tooManyFiles,
  unauthenticated,
  upstreamDown,
} from './problems.ts';
import type { Attempt, SubmissionStore } from './submission-store.ts';
import { TimeBudget } from './time-budget.ts';

const WAIT_MS = 3_000;
const POLL_MS = 50;

export interface SubmissionRequest {
  readonly citizenId: string;
  readonly key: string;
  readonly correlationId: string;
  /** Already validated, with IDs in lower case. */
  readonly content: Readonly<SubmitComplaint>;
}
export interface SubmissionResult {
  readonly isNew: boolean;
  readonly id: string;
  readonly number: number;
}
export interface SubmissionsOptions {
  readonly store: SubmissionStore;
  readonly geo: Geo;
  readonly catalog: Catalog;
  readonly media: Media;
  readonly clock: Clock;
}

/** Everything that the complaint is made of, as it was read for this request. */
interface Plan {
  readonly object: GeoObject;
  readonly city: PublishedCity;
  readonly rules: SubmissionRules;
  readonly category: NonNullable<SubmissionRules['category']>;
  readonly files: readonly MediaFile[];
}

const secondsBetween = (from: Date, to: Date) =>
  Math.max(1, Math.ceil((to.getTime() - from.getTime()) / 1000));
/** Another request has the attempt now. This one must not touch its files. */
class LostAttempt extends Error {}
/** Refused before anything was recorded. Another request with the same key may be the reason. */
class RefusedEarly {
  constructor(readonly problem: unknown) {}
}
/** The request can never succeed as it is. Anything else may, so the attempt is kept for it. */
const isRefusal = (error: unknown) => error instanceof ProblemError && error.status < 500;

/** Submits complaints. The order of its steps and what each failure leaves behind: spec 4.3-4.5. */
export class Submissions {
  constructor(private readonly options: SubmissionsOptions) {}

  async submit(request: SubmissionRequest): Promise<SubmissionResult> {
    const budget = new TimeBudget();
    const hash = contentHash(request.content);
    let waitsUntilMs: number | null = null;
    let refused: RefusedEarly | null = null;
    for (;;) {
      const claim = await this.options.store.claim(request.citizenId, request.key, hash);
      switch (claim.kind) {
        case 'SAVED':
          return { isNew: false, id: claim.id, number: claim.number };
        case 'REUSED':
          throw reusedKey();
        case 'BUSY':
          waitsUntilMs ??= performance.now() + Math.min(WAIT_MS, budget.leftMs());
          if (performance.now() >= waitsUntilMs) throw stillRunning();
          await pause(POLL_MS);
          // The other request decides. If it leaves nothing behind, everything is checked again.
          refused = null;
          break;
        case 'REPLACED':
          await this.release(claim.attempt, budget);
          // Its files are free again, so an earlier refusal may be out of date.
          refused = null;
          break;
        default: {
          if (refused && claim.kind === 'NONE') throw refused.problem;
          const attempt = claim.kind === 'RESUMED' ? claim.attempt : null;
          const result = await this.run(request, hash, attempt, budget).catch((error: unknown) => {
            if (!(error instanceof OutageError)) throw error;
            const { correlationId } = request;
            const { dependency, cause } = error;
            logError('submission stopped', cause, { dependency, correlationId });
            throw upstreamDown();
          });
          if (result instanceof RefusedEarly) refused = result;
          else if (result !== 'TAKEN') return result;
        }
      }
    }
  }

  private async run(
    request: SubmissionRequest,
    hash: string,
    resumed: Attempt | null,
    budget: TimeBudget,
  ): Promise<SubmissionResult | RefusedEarly | 'TAKEN'> {
    const { store, media } = this.options;
    let attempt = resumed;
    try {
      const plan = await this.check(request, resumed?.complaintId ?? null, budget);
      budget.assertCanSave();
      if (!attempt) {
        const { citizenId, key } = request;
        const begun = await store.begin({
          ...{ citizenId, key, hash, cityId: plan.city.id, media: plan.files },
        });
        if (begun === 'TAKEN') return 'TAKEN';
        if (begun === 'ERASED') throw unauthenticated();
        attempt = begun;
      }
      const { complaintId, mediaIds } = attempt;
      const attached = await media.attach(
        {
          attachment: { complaintId, purpose: 'REPORT' },
          ...{ mediaIds, ownerId: request.citizenId, cityId: plan.city.id },
        },
        budget.callMs(),
      );
      if (!Array.isArray(attached)) {
        throw await this.explainRefusal(request, plan, attempt, attached.position, budget);
      }
      return await this.save(request, plan, attempt, attached, budget);
    } catch (error) {
      if (error instanceof LostAttempt) throw stillRunning();
      if (attempt) await this.end(attempt, error, budget);
      else if (isRefusal(error)) return new RefusedEarly(error);
      throw error;
    }
  }

  /** Every check that needs another service. Records nothing (spec 4.2). */
  private async check(
    { citizenId, content }: SubmissionRequest,
    complaintId: string | null,
    budget: TimeBudget,
  ): Promise<Plan> {
    const { store, geo, catalog, media, clock } = this.options;
    const [object, cities] = await Promise.all([
      geo.object(content.objectId, budget.callMs()),
      geo.publishedCities(budget.callMs()),
    ]);
    const city = cities.find(({ id }) => id === object?.cityId);
    if (!object || !city) throw notFound([{ field: 'objectId', reason: 'INVALID' }]);
    if (object.status === 'HIDDEN') {
      throw conflict('The object is no longer on the map', [
        { field: 'objectId', reason: 'INVALID' },
      ]);
    }
    const { categoryId, mediaIds } = content;
    const route = { cityId: city.id, categoryId, districtId: object.districtId };
    const [rules, facts] = await Promise.all([
      catalog.rules(route, budget.callMs()),
      media.facts(mediaIds, budget.callMs()),
    ]);
    const { category } = rules;
    if (!category) throw invalid('categoryId');
    if (!category.enabled) throw categoryDisabled();
    const files = checkFiles(mediaIds, facts, { citizenId, cityId: city.id, complaintId });
    try {
      assertMediaCount(files, rules);
    } catch {
      throw tooManyFiles();
    }
    const now = clock.now();
    const day = localDay(now, city.timezone);
    try {
      assertDailyLimit(await store.countSubmitted(citizenId, city.id, day), rules);
    } catch (error) {
      if (!(error instanceof DomainError)) throw error;
      throw dailyLimit(secondsBetween(now, day.end));
    }
    return { object, city, rules, category, files };
  }

  /** The state of a file changed after it was checked, or it has expired: only attaching sees that. */
  private async explainRefusal(
    { citizenId, content: { mediaIds } }: SubmissionRequest,
    { city }: Plan,
    { complaintId, mediaIds: attached }: Attempt,
    position: number | null,
    budget: TimeBudget,
  ): Promise<ProblemError> {
    const facts = await this.options.media.facts(mediaIds, budget.callMs());
    checkFiles(mediaIds, facts, { citizenId, cityId: city.id, complaintId });
    // An earlier request with the same files may have named them in another order.
    const index = position === null ? -1 : mediaIds.indexOf(attached[position] ?? '');
    return index < 0 ? upstreamDown() : notFound([unavailableFile(index)]);
  }

  private async save(
    { citizenId, correlationId, content }: SubmissionRequest,
    { object, city, rules, category }: Plan,
    attempt: Attempt,
    facts: readonly MediaFacts[],
    budget: TimeBudget,
  ): Promise<SubmissionResult> {
    const { store, clock } = this.options;
    budget.assertCanSave();
    // An earlier request may have attached a file that has failed since then.
    const owner = { citizenId, cityId: city.id, complaintId: attempt.complaintId };
    checkFiles(content.mediaIds, facts, owner);
    let untilMidnight = 1;
    const saved = await store
      .save(
        attempt,
        { citizenId, city, facts, correlationId, leftMs: () => budget.leftMs() },
        async (reads) => {
          // Read under the lock, so that the day and the count belong together.
          const now = clock.now();
          const day = localDay(now, city.timezone);
          untilMidnight = secondsBetween(now, day.end);
          const submittedToday = await reads.countSubmitted(day);
          assertDailyLimit(submittedToday, rules);
          const { type, title, detail, districtName } = object;
          return submitComplaint(
            {
              id: attempt.complaintId,
              number: await reads.nextNumber(),
              authorId: citizenId,
              city,
              districtId: object.districtId,
              object: { id: object.id, snapshot: { type, title, detail, districtName } },
              category: { id: category.id, name: category.name, isEnabled: category.enabled },
              unitId: rules.unitId,
              description: content.description,
              media: facts.map(toMediaFile),
              submittedToday,
            },
            rules,
            { now: () => now },
          );
        },
      )
      .catch((error: unknown) => {
        const isLimit = error instanceof DomainError && error.code === 'DAILY_LIMIT_REACHED';
        throw isLimit ? dailyLimit(untilMidnight) : error;
      });
    if (saved === 'ERASED') throw unauthenticated();
    if (saved === 'LOST') throw new LostAttempt();
    return { isNew: true, id: saved.complaint.id, number: saved.complaint.number };
  }

  /** After a refusal the files and the key are free again. After a failure a repeat can go on. */
  private async end(attempt: Attempt, error: unknown, budget: TimeBudget): Promise<void> {
    if (isRefusal(error)) return this.release(attempt, budget);
    // Without the database the lease ends by itself.
    await this.options.store
      .free(attempt)
      .catch((failure: unknown) => logError('lease not ended', failure));
  }

  private async release(attempt: Attempt, budget: TimeBudget): Promise<void> {
    const { store, media } = this.options;
    const { complaintId, mediaIds, isResumed } = attempt;
    try {
      if (!(await store.giveUp(attempt))) return;
      await media.release({ complaintId, purpose: 'REPORT' }, mediaIds, budget.callMs());
      await (isResumed ? store.retire(attempt) : store.remove(attempt));
    } catch (error) {
      logError('files not released yet', error, { complaintId });
      await store.free(attempt).catch((failure: unknown) => logError('lease not ended', failure));
    }
  }
}
