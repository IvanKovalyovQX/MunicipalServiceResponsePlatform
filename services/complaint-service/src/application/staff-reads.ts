import type { StaffComplaint, StaffComplaintPage, StaffComplaintUnits } from '@msrp/contracts';
import { closingsOf } from '../domain/closings.ts';
import type { Complaint } from '../domain/complaint.ts';
import { localDayOf } from '../domain/local-day.ts';
import { allowedActions, canModerate, canSee, type StaffMember } from '../domain/staff-access.ts';
import { staffListScope, type StaffFilters } from '../domain/staff-cursor.ts';
import { authorFiles } from '../domain/visibility.ts';
import type { ListRequest } from './complaint-reads.ts';
import { readLinks } from './file-links.ts';
import { logError } from './log.ts';
import { readPageOf } from './page.ts';
import { CALL_MS, OutageError, type Catalog, type Identity, type Media } from './ports.ts';
import { badRequest, notFound, upstreamDown } from './problems.ts';
import type { StaffReadStore } from './staff-store.ts';
import {
  toLogView,
  toStaffFile,
  toStaffItem,
  toStaffRound,
  toUnitView,
  unitsIn,
  type NamesById,
  type UnitsById,
} from './staff-view.ts';

export interface StaffReadsOptions {
  readonly store: StaffReadStore;
  readonly media: Pick<Media, 'links'>;
  readonly catalog: Pick<Catalog, 'units' | 'filters'>;
  readonly identity: Identity;
}

const positionOf = ({ isPriority, createdAt, id }: Complaint) =>
  ({ group: isPriority ? 0 : 1, at: createdAt, id }) as const;

/** What staff see. Each other service may be down: then a part is missing, and it says so. */
export class StaffReads {
  constructor(private readonly options: StaffReadsOptions) {}

  async list(
    staff: StaffMember,
    filters: StaffFilters,
    request: ListRequest,
  ): Promise<StaffComplaintPage> {
    const scope = staffListScope(staff, filters);
    const { items, nextCursor } = await readPageOf(scope, request, positionOf, async (page) => {
      const days = await this.daysOf(filters, filters.cityId ?? staff.cityId);
      return this.options.store.list({ staff, filters, ...days, ...page });
    });
    const routed = items.filter(({ unitId }) => unitId !== null);
    const { units, unitsUnavailable } = await this.readUnits(routed.map(({ cityId }) => cityId));
    return {
      items: items.map((complaint) => toStaffItem(complaint, staff.id, units)),
      nextCursor,
      unitsUnavailable,
    };
  }

  /** By what the list can be filtered: all of it or nothing. */
  async units(staff: StaffMember, cityId: string): Promise<StaffComplaintUnits> {
    const { catalog } = this.options;
    const [all, filters] = await Promise.all([
      catalog.units(cityId, CALL_MS),
      catalog.filters(cityId, CALL_MS),
    ]).catch((error: unknown) => {
      if (!(error instanceof OutageError)) throw error;
      logError('no filters', error.cause, { dependency: error.dependency });
      throw upstreamDown();
    });
    const units = all ?? [];
    const isOwn = ({ id }: { id: string }) => staff.unitIds.includes(id);
    const shown = staff.role === 'EXECUTOR' ? units.filter(isOwn) : units;
    return {
      items: shown.map(({ id, districtId, name, active }) => ({ id, districtId, name, active })),
      categories: filters?.categories ?? [],
      districts: filters?.districts ?? [],
    };
  }

  async card(staff: StaffMember, id: string): Promise<StaffComplaint> {
    const { store, media } = this.options;
    const found = await store.find(id);
    // The same answer for both, so that it tells nothing about other units and cities (T-8).
    if (!found || !canSee(staff, found.complaint)) throw notFound();
    const { complaint, files: all, log, subscriberCount } = found;
    const { files, evidence, earlier } = authorFiles(complaint, all);
    const linked = [...files, ...evidence, ...earlier.flatMap((round) => round.files)];
    const closings = closingsOf(log);
    const { assigneeId, unitId, rejection, closingComment } = complaint;
    const people = log.flatMap(({ actor }) => (actor.type === 'STAFF' ? [actor.id] : []));
    const hasUnits = unitId !== null || unitsIn(log).length > 0;
    const [{ links, filesUnavailable }, { names, namesUnavailable }, { units, unitsUnavailable }] =
      await Promise.all([
        readLinks(media, id, linked),
        this.readNames(assigneeId === null ? people : [...people, assigneeId]),
        this.readUnits(hasUnits ? [complaint.cityId] : []),
      ]);
    const name = assigneeId === null ? undefined : names.get(assigneeId);
    return {
      ...toStaffItem(complaint, staff.id, units),
      unit: toUnitView(unitId, units),
      objectId: complaint.objectId,
      moderationStatus: complaint.moderationStatus,
      moderationVersion: complaint.moderationVersion,
      canModerate: canModerate(staff, complaint),
      description: complaint.description,
      subscriberCount,
      files: files.map((file) => toStaffFile(file, links)),
      evidence: evidence.map((file) => toStaffFile(file, links)),
      earlierEvidence: earlier.map((round) => toStaffRound(round, closings, links)),
      ...(closingComment !== null && { closingComment }),
      ...(rejection && {
        rejection: {
          reason: { code: rejection.code, name: rejection.name },
          comment: rejection.comment,
        },
      }),
      ...(assigneeId !== null && {
        assignee: { ...(name !== undefined && { name }), isMe: assigneeId === staff.id },
      }),
      log: log.map((entry) => toLogView(entry, complaint, names, units)),
      actions: allowedActions(staff, complaint),
      ...{ filesUnavailable, namesUnavailable, unitsUnavailable },
    };
  }

  /** The borders of the days in the time zone of the city, whatever its clocks do. */
  private async daysOf({ from, to }: StaffFilters, cityId: string | null) {
    if (from === undefined && to === undefined) return { createdFrom: null, createdBefore: null };
    const known = cityId === null ? null : await this.options.store.timeZone(cityId);
    // Without a known city there are no complaints either, so any days will do.
    const timeZone = known ?? 'UTC';
    const dayOf = (date: string | undefined) => {
      if (date === undefined) return null;
      const day = localDayOf(date, timeZone);
      if (!day) throw badRequest('from and to must be dates');
      return day;
    };
    return { createdFrom: dayOf(from)?.start ?? null, createdBefore: dayOf(to)?.end ?? null };
  }

  private async readNames(
    ids: readonly string[],
  ): Promise<{ names: NamesById; namesUnavailable: boolean }> {
    if (ids.length === 0) return { names: new Map(), namesUnavailable: false };
    try {
      const names = await this.options.identity.staffNames([...new Set(ids)], CALL_MS);
      return { names, namesUnavailable: false };
    } catch (error) {
      logError('no names of staff', error, { dependency: 'identity' });
      return { names: new Map(), namesUnavailable: true };
    }
  }

  private async readUnits(
    cityIds: readonly string[],
  ): Promise<{ units: UnitsById; unitsUnavailable: boolean }> {
    const read = await Promise.all(
      [...new Set(cityIds)].map((cityId) =>
        this.options.catalog.units(cityId, CALL_MS).catch((error: unknown) => {
          logError('no names of units', error, { dependency: 'catalog' });
          return null;
        }),
      ),
    );
    return {
      units: new Map(read.flatMap((units) => units ?? []).map((unit) => [unit.id, unit])),
      unitsUnavailable: read.includes(null),
    };
  }
}
