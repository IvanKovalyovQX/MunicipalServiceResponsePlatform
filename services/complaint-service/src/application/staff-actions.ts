import { randomUUID } from 'node:crypto';
import type { StaffActionResult } from '@msrp/contracts';
import type { SubmissionRules } from '@msrp/contracts/internal';
import type { Clock } from '@msrp/service-kit';
import type { Complaint, MediaFile } from '../domain/complaint.ts';
import { DomainError } from '../domain/errors.ts';
import { assertMediaCount } from '../domain/media-rules.ts';
import { isSameRequest, type StaffRequest } from '../domain/repeat.ts';
import type { ComplaintSettings } from '../domain/settings.ts';
import { canSee, type StaffMember } from '../domain/staff-access.ts';
import { requireAllowed, transition, type Change, type Command } from '../domain/transitions.ts';
import { checkEvidence, unavailableEvidence, type EvidenceOwner } from './evidence-checks.ts';
import { logError } from './log.ts';
import { OutageError, type Catalog, type Media } from './ports.ts';
import {
  evidenceRequired,
  forbidden,
  invalid,
  notFound,
  staffRefusal,
  upstreamDown,
} from './problems.ts';
import type { LockedComplaint, LockedWrites, StaffActionStore } from './staff-store.ts';
import { TimeBudget } from './time-budget.ts';

export interface StaffActionRequest {
  readonly staff: StaffMember;
  readonly complaintId: string;
  /** The one that the person saw. */
  readonly version: number;
  readonly correlationId: string;
  /** Already validated, with IDs in lower case. */
  readonly wish: StaffRequest;
}
type Wish<Action extends StaffRequest['action']> = Extract<StaffRequest, { action: Action }>;

/** The person did this before. The answer is the one of then, and nothing happens (spec 4.4). */
class Repeated {
  constructor(readonly result: StaffActionResult) {}
}
/** What a request found when it was allowed to go on. */
interface Checked {
  readonly complaint: Complaint;
  readonly districtName: LockedComplaint['districtName'];
}
/** Null when the action depends on no setting. */
type Settings = ComplaintSettings | null;

export interface StaffActionsOptions {
  readonly store: StaffActionStore;
  readonly catalog: Pick<Catalog, 'rules'>;
  readonly media: Pick<Media, 'facts' | 'attach'>;
  readonly clock: Clock;
}

const toResult = ({ complaint: { id, status, version } }: Change): StaffActionResult => ({
  ...{ id, status, version },
});

/** What staff do with a complaint. The order of the checks is that of spec 4.2. */
export class StaffActions {
  constructor(private readonly options: StaffActionsOptions) {}

  async act(request: StaffActionRequest): Promise<StaffActionResult> {
    const budget = new TimeBudget();
    try {
      const result = await this.run(request, budget);
      return result instanceof Repeated ? result.result : result;
    } catch (error) {
      if (error instanceof DomainError) throw staffRefusal(error);
      if (!(error instanceof OutageError)) throw error;
      const { complaintId, correlationId } = request;
      const { dependency, cause } = error;
      logError('staff action stopped', cause, { dependency, complaintId, correlationId });
      throw upstreamDown();
    }
  }

  private run(
    request: StaffActionRequest,
    budget: TimeBudget,
  ): Promise<StaffActionResult | Repeated> {
    const { wish } = request;
    switch (wish.action) {
      case 'transfer':
        return this.transfer(request, wish, budget);
      case 'reject':
        return this.reject(request, wish, budget);
      case 'close':
        return this.close(request, wish, budget);
      default:
        return this.save(request, wish, null, budget);
    }
  }

  private async transfer(
    request: StaffActionRequest,
    { categoryId, districtId, comment }: Wish<'transfer'>,
    budget: TimeBudget,
  ) {
    const found = await this.check(request, budget);
    if (found instanceof Repeated) return found;
    const { cityId } = found.complaint;
    const rules = await this.rules({ cityId, categoryId, districtId }, budget);
    const { category, district, unitId } = rules;
    if (!category) throw invalid('categoryId');
    if (!district) throw invalid('districtId');
    const { id, name, enabled: isEnabled } = category;
    const command: Command = {
      ...{ action: 'transfer', category: { id, name, isEnabled }, district, unitId, comment },
      // Of the version that the request names, so it is still right when this is saved.
      fromDistrictName: found.districtName,
    };
    return this.save(request, command, rules, budget);
  }

  private async reject(request: StaffActionRequest, wish: Wish<'reject'>, budget: TimeBudget) {
    const found = await this.check(request, budget);
    if (found instanceof Repeated) return found;
    return this.save(request, wish, await this.rules(found.complaint, budget), budget);
  }

  /**
   * LIF-05, LIF-06 (spec 4.3). Files are attached before the closing is saved, and nothing here
   * ever releases them: another attempt at the same closing may need them. The release job does,
   * when this number can no longer be used.
   */
  private async close(
    request: StaffActionRequest,
    { evidenceMediaIds: mediaIds, comment }: Wish<'close'>,
    budget: TimeBudget,
  ) {
    const found = await this.check(request, budget);
    if (found instanceof Repeated) return found;
    if (mediaIds.length === 0) throw evidenceRequired();
    const { complaint } = found;
    const { id: complaintId, cityId } = complaint;
    const resolutionNo = complaint.resolutionNo + 1;
    const owner = { staffId: request.staff.id, cityId, complaintId, resolutionNo };
    const { media, store } = this.options;
    const [rules, facts] = await Promise.all([
      this.rules(complaint, budget),
      media.facts(mediaIds, budget.callMs()),
    ]);
    assertMediaCount(checkEvidence(mediaIds, facts, owner), rules);

    const attemptId = randomUUID();
    budget.assertCanSave();
    const recorded = await this.locked(request, budget, async (_checked, writes) => {
      await writes.recordAttempt({ id: attemptId, resolutionNo, mediaIds });
    });
    if (recorded instanceof Repeated) return recorded;

    const attachment = { complaintId, purpose: 'EVIDENCE', resolutionNo } as const;
    const wish = { attachment, ownerId: owner.staffId, cityId, mediaIds };
    const attached = await media.attach(wish, budget.callMs());
    if (!Array.isArray(attached)) {
      await store.forgetAttempt(attemptId);
      throw await this.explainRefusal(mediaIds, owner, attached.position, budget);
    }
    const evidence = checkEvidence(mediaIds, attached, owner);
    const command: Command = { action: 'close', evidence, ...(comment && { comment }) };
    return this.save(request, command, rules, budget, (writes) =>
      writes.saveEvidence(attemptId, evidence satisfies MediaFile[]),
    );
  }

  /** The state of a file changed after it was checked, or it has expired: only attaching sees that. */
  private async explainRefusal(
    mediaIds: readonly string[],
    owner: EvidenceOwner,
    position: number | null,
    budget: TimeBudget,
  ): Promise<Error> {
    const facts = await this.options.media.facts(mediaIds, budget.callMs());
    checkEvidence(mediaIds, facts, owner);
    return position === null ? upstreamDown() : notFound([unavailableEvidence(position)]);
  }

  private rules(
    { cityId, categoryId, districtId }: Pick<Complaint, 'cityId' | 'categoryId' | 'districtId'>,
    budget: TimeBudget,
  ): Promise<SubmissionRules> {
    return this.options.catalog.rules({ cityId, categoryId, districtId }, budget.callMs());
  }

  /** Before other services are asked. Everything is checked again when the action is saved. */
  private check(request: StaffActionRequest, budget: TimeBudget): Promise<Checked | Repeated> {
    return this.locked(request, budget, (checked) => Promise.resolve(checked));
  }

  private save(
    request: StaffActionRequest,
    command: Command,
    settings: Settings,
    budget: TimeBudget,
    also: (writes: LockedWrites) => Promise<void> = () => Promise.resolve(),
  ): Promise<StaffActionResult | Repeated> {
    budget.assertCanSave();
    const { staff: actor, version: expectedVersion, correlationId } = request;
    return this.locked(request, budget, async ({ complaint }, writes) => {
      const { clock } = this.options;
      const change = transition(complaint, command, { actor, expectedVersion, settings, clock });
      await writes.save(change, correlationId);
      await also(writes);
      return toResult(change);
    });
  }

  /** Runs `work` only for a request that is allowed, while nobody can change that. */
  private locked<T>(
    request: StaffActionRequest,
    budget: TimeBudget,
    work: (checked: Checked, writes: LockedWrites) => Promise<T>,
  ): Promise<T | Repeated> {
    const { staff, complaintId, version, wish } = request;
    const leftMs = () => budget.leftMs();
    const lock = { complaintId, staffId: staff.id, version, leftMs };
    return this.options.store.underLock<T | Repeated>(lock, async (found, writes) => {
      const { complaint, saved, knownRevision, districtName } = found;
      if (saved?.action === wish.action && isSameRequest(wish, saved.payload)) {
        return new Repeated({ id: complaintId, status: saved.toStatus, version: version + 1 });
      }
      // 0: an identity-service without revisions, which nobody may act through (spec 5.4).
      if (staff.revision < 1 || (knownRevision ?? 0) > staff.revision) throw forbidden();
      if (!complaint || !canSee(staff, complaint)) throw notFound();
      requireAllowed(complaint, wish.action, staff, version);
      return work({ complaint, districtName }, writes);
    });
  }
}
