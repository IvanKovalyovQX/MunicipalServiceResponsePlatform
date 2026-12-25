import type { ModerationPage, ModerationResult } from '@msrp/contracts';
import type { Clock } from '@msrp/service-kit';
import type { Complaint } from '../domain/complaint.ts';
import { DomainError } from '../domain/errors.ts';
import { moderate, type ModerationRequest } from '../domain/moderation.ts';
import { isSameDecision } from '../domain/repeat.ts';
import { canSee, type StaffMember } from '../domain/staff-access.ts';
import { moderationScope } from '../domain/staff-cursor.ts';
import type { ListRequest } from './complaint-reads.ts';
import type { ModerationStore, WaitingComplaint } from './moderation-store.ts';
import { readPageOf } from './page.ts';
import { forbidden, notFound, refusal } from './problems.ts';
import { TimeBudget } from './time-budget.ts';

export interface DecisionRequest {
  readonly staff: StaffMember;
  readonly complaintId: string;
  /** Already validated, with IDs in lower case. */
  readonly request: ModerationRequest;
}

const positionOf = ({ complaint: { createdAt, id } }: WaitingComplaint) =>
  ({ group: 0, at: createdAt, id }) as const;

/** What the portal admin of a city decides. It needs no other service and publishes no event. */
export class Moderation {
  constructor(
    private readonly store: ModerationStore,
    private readonly clock: Clock,
  ) {}

  async waiting(staff: StaffMember, request: ListRequest): Promise<ModerationPage> {
    const { cityId } = staff;
    if (cityId === null) throw forbidden();
    const { items, nextCursor } = await readPageOf(
      moderationScope(staff),
      request,
      positionOf,
      (page) => this.store.waiting(cityId, page),
    );
    return { items: items.map(toItem), nextCursor };
  }

  /** The order of the checks is that of spec 4.3. */
  async decide({ staff, complaintId, request }: DecisionRequest): Promise<ModerationResult> {
    const budget = new TimeBudget();
    const { moderationVersion } = request;
    const leftMs = () => budget.leftMs();
    const lock = { complaintId, staffId: staff.id, moderationVersion, leftMs };
    try {
      return await this.store.underLock(lock, async (found, save) => {
        const { complaint, files, knownRevision, saved } = found;
        if (saved && isSameDecision(request, saved.payload)) {
          return { id: complaintId, moderationVersion: moderationVersion + 1 };
        }
        // 0: an identity-service without revisions, which nobody may act through.
        if (staff.revision < 1 || (knownRevision ?? 0) > staff.revision) throw forbidden();
        if (!complaint || !canSee(staff, complaint)) throw notFound();
        const decision = moderate(complaint, files, request, { actor: staff, clock: this.clock });
        if (decision) await save(decision);
        const { moderationVersion: present } = decision?.complaint ?? complaint;
        return { id: complaintId, moderationVersion: present };
      });
    } catch (error) {
      throw error instanceof DomainError ? refusal(error) : error;
    }
  }
}

/** Built from named fields. Never the text, the author or anybody else. */
const toItem = ({ complaint, isProcessing }: WaitingComplaint) => ({
  ...placeOf(complaint),
  filesProcessing: isProcessing,
});
const placeOf = (complaint: Complaint) => ({
  id: complaint.id,
  number: complaint.number,
  status: complaint.status,
  category: { id: complaint.categoryId, name: complaint.categoryName },
  object: complaint.objectSnapshot,
  districtId: complaint.districtId,
  createdAt: complaint.createdAt.toISOString(),
  timeZone: complaint.cityTimezone,
});
