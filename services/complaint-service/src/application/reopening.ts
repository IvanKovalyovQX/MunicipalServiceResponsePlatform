import type { ReopenedComplaint } from '@msrp/contracts';
import type { Clock } from '@msrp/service-kit';
import type { Complaint } from '../domain/complaint.ts';
import { DomainError } from '../domain/errors.ts';
import { isSameReopening } from '../domain/repeat.ts';
import { transition, type Change, type LogEntry } from '../domain/transitions.ts';
import { logError } from './log.ts';
import { OutageError, type Catalog } from './ports.ts';
import { notFound, refusal, unauthenticated, upstreamDown } from './problems.ts';
import { TimeBudget } from './time-budget.ts';

export interface ReopeningKey {
  readonly citizenId: string;
  readonly complaintId: string;
  /** The one that the author saw. */
  readonly version: number;
}
export interface ReopeningRequest extends ReopeningKey {
  readonly reason: string;
  readonly correlationId: string;
}
export interface OwnedComplaint {
  /** Null unless the caller is the author. */
  readonly complaint: Complaint | null;
  /** The reopening that followed the version of the request, if any. */
  readonly saved: LogEntry | null;
}

export interface ReopeningStore {
  find(key: ReopeningKey): Promise<OwnedComplaint>;
  /**
   * Holds the resident and then the complaint while `work` decides and saves, all in one
   * transaction. Nothing is saved when `work` throws.
   */
  underLock<T>(
    key: ReopeningKey & { readonly leftMs: () => number },
    work: (
      found: OwnedComplaint,
      save: (change: Change, correlationId: string) => Promise<void>,
    ) => Promise<T>,
  ): Promise<T | 'ERASED'>;
}

/** LIF-09. The order of the checks is that of spec 4.4. */
export class Reopening {
  constructor(
    private readonly store: ReopeningStore,
    private readonly catalog: Pick<Catalog, 'rules'>,
    private readonly clock: Clock,
  ) {}

  async reopen(request: ReopeningRequest): Promise<ReopenedComplaint> {
    try {
      return await this.run(request, new TimeBudget());
    } catch (error) {
      if (error instanceof DomainError) throw refusal(error);
      if (!(error instanceof OutageError)) throw error;
      const { complaintId, correlationId } = request;
      const { dependency, cause } = error;
      logError('reopening stopped', cause, { dependency, complaintId, correlationId });
      throw upstreamDown();
    }
  }

  private async run(request: ReopeningRequest, budget: TimeBudget): Promise<ReopenedComplaint> {
    const { store, catalog, clock } = this;
    const { citizenId, version: expectedVersion, reason, correlationId } = request;
    const found = await store.find(request);
    const { complaint } = found;
    if (!complaint) throw notFound();
    const repeated = answerOf(request, found);
    if (repeated) return repeated;
    const settings = await catalog.rules(complaint, budget.callMs());
    budget.assertCanSave();
    const lock = { ...request, leftMs: () => budget.leftMs() };
    const result = await store.underLock(lock, async (held, save) => {
      if (!held.complaint) throw notFound();
      // The same request may have been saved since the first look.
      const saved = answerOf(request, held);
      if (saved) return saved;
      const change = transition(
        held.complaint,
        { action: 'reopen', reason },
        { actor: { type: 'RESIDENT', id: citizenId }, expectedVersion, settings, clock },
      );
      await save(change, correlationId);
      const { id, status, version } = change.complaint;
      return { id, status, version };
    });
    if (result === 'ERASED') throw unauthenticated();
    return result;
  }
}

/** The answer of the first time, whatever has happened to the complaint since then (D-16). */
function answerOf(
  { complaintId: id, version, reason }: ReopeningRequest,
  { saved }: OwnedComplaint,
): ReopenedComplaint | null {
  if (!saved || !isSameReopening(reason, saved.payload)) return null;
  return { id, status: saved.toStatus, version: version + 1 };
}
