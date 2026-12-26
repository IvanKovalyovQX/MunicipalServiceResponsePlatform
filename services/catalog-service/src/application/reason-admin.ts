import { randomUUID } from 'node:crypto';
import type { AdminRejectionReason, LocalizedText } from '@msrp/contracts';
import type { Clock } from '@msrp/service-kit';
import { changeAction } from '../domain/category.ts';
import { reusedNames } from '../domain/category-texts.ts';
import {
  addedReasonCode,
  changeReason,
  leavesNoReason,
  type Reason,
  type ReasonContent,
} from '../domain/rejection-reason.ts';
import type { PageRequest, Refusal } from './catalog.ts';
import type { AdminCall } from './category-admin.ts';
import {
  cityNotFound,
  conflict,
  reasonNotFound,
  refuseReused,
  unavailable,
  versionConflict,
} from './problems.ts';

export interface ReasonRecord {
  readonly actorId: string;
  readonly cityId: string;
  readonly reasonId: string;
  readonly action: 'created' | 'updated' | 'disabled' | 'enabled';
  readonly before: ReasonContent | null;
  readonly after: ReasonContent;
  readonly at: Date;
}

/** One transaction that has the city for itself. */
export interface ReasonChange {
  /** Every reason of the city. */
  reasons(): Promise<Reason[]>;
  /** Behind all others in the list. */
  add(reason: Reason, code: string): Promise<void>;
  save(reason: Reason): Promise<void>;
  record(entry: ReasonRecord): Promise<void>;
}

export interface ReasonStore {
  list(cityId: string, page: PageRequest): Promise<AdminRejectionReason[] | Refusal>;
  /** Null for an unknown one, and in a city that is not published. */
  cityOf(id: string): Promise<string | null>;
  /** All or nothing. Changes of one city happen one after another. */
  inCity<T>(cityId: string, work: (change: ReasonChange) => Promise<T>): Promise<T | Refusal>;
}

const contentOf = ({ name, enabled }: Reason): ReasonContent => ({ name, enabled });
const toAdminReason = (reason: Reason): AdminRejectionReason => ({
  ...{ id: reason.id, ...contentOf(reason), version: reason.version },
});

/** ADM-08: what a platform admin does with the rejection reasons of a city. None is deleted. */
export class ReasonAdmin {
  constructor(
    private readonly store: ReasonStore,
    private readonly clock: Clock,
  ) {}

  list = (cityId: string, page: PageRequest) => this.store.list(cityId, page);

  async add(cityId: string, name: LocalizedText, call: AdminCall): Promise<AdminRejectionReason> {
    const added = await this.store.inCity(cityId, async (change) => {
      refuseReused(reusedNames(name, await change.reasons()));
      const reason: Reason = { id: randomUUID(), cityId, name, enabled: true, version: 1 };
      await change.add(reason, addedReasonCode(randomUUID()));
      await change.record({
        ...{ actorId: call.staffId, cityId, reasonId: reason.id, action: 'created' },
        ...{ before: null, after: contentOf(reason), at: this.clock.now() },
      });
      return reason;
    });
    if (typeof added !== 'string') return toAdminReason(added);
    throw added === 'NOT_READY' ? unavailable() : cityNotFound();
  }

  async change(
    id: string,
    { version, ...wanted }: ReasonContent & { readonly version: number },
    { staffId }: AdminCall,
  ): Promise<AdminRejectionReason> {
    const cityId = await this.store.cityOf(id);
    if (cityId === null) throw reasonNotFound();
    const changed = await this.store.inCity(cityId, async (change) => {
      const all = await change.reasons();
      const known = all.find((it) => it.id === id);
      if (!known) throw reasonNotFound();
      if (known.version !== version) throw versionConflict('rejection reason');
      const others = all.filter((it) => it.id !== id);
      refuseReused(reusedNames(wanted.name, others, known));
      if (leavesNoReason(known, wanted, others)) {
        throw conflict([{ field: 'enabled', reason: 'INVALID' }]);
      }
      const next = changeReason(known, wanted);
      if (!next) return known;
      await change.save(next);
      await change.record({
        ...{ actorId: staffId, cityId, reasonId: id, action: changeAction(known, next) },
        ...{ before: contentOf(known), after: contentOf(next), at: this.clock.now() },
      });
      return next;
    });
    if (typeof changed !== 'string') return toAdminReason(changed);
    throw changed === 'NOT_READY' ? unavailable() : reasonNotFound();
  }
}
