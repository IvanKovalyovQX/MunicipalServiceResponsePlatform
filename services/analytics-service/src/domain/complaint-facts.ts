import type { DomainEvent } from '@msrp/contracts/events';

export type ComplaintEvent = Extract<DomainEvent, { type: `complaint.${string}` }>;
export const isComplaintEvent = (event: DomainEvent): event is ComplaintEvent =>
  event.type.startsWith('complaint.');

export type ComplaintState = 'OPEN' | 'IN_PROGRESS' | 'CLOSED' | 'REJECTED';

export interface ComplaintFact {
  readonly complaintId: string;
  readonly cityId: string;
  readonly submittedAt: Date | null;
  readonly firstDistrictId: string | null;
  readonly firstUnitId: string | null;
  readonly firstUnitVersion: number | null;
  readonly state: ComplaintState | null;
  readonly unitId: string | null;
  readonly districtId: string;
  readonly stateVersion: number;
  readonly placeVersion: number;
  readonly reopenedVersion: number;
  readonly overdueVersion: number | null;
  readonly isOverdue: boolean;
  readonly rejectedAt: Date | null;
  readonly rejectedUnitId: string | null;
  readonly rejectedDistrictId: string | null;
}

export interface Closing {
  readonly complaintId: string;
  readonly resolutionNo: number;
  readonly slaStartedAt: Date | null;
  readonly dueAt: Date | null;
  readonly closedAt: Date;
  readonly unitId: string | null;
  readonly districtId: string | null;
  readonly reopenedAt: Date | null;
}

/** All that is known about one complaint. */
export interface Facts {
  readonly complaint: ComplaintFact;
  readonly closings: readonly Closing[];
}

const STATES = {
  'complaint.created.v1': 'OPEN',
  'complaint.taken.v1': 'IN_PROGRESS',
  'complaint.released.v1': 'OPEN',
  'complaint.transferred.v1': 'OPEN',
  'complaint.rejected.v1': 'REJECTED',
  'complaint.closed.v1': 'CLOSED',
  'complaint.reopened.v1': 'OPEN',
  // Changes no state. Its version is that of the change before it.
  'complaint.overdue.v1': null,
} as const satisfies Record<ComplaintEvent['type'], ComplaintState | null>;

const versionOf = (event: ComplaintEvent) =>
  event.type === 'complaint.created.v1' ? 1 : event.data.version;

const nothingYet = ({ data }: ComplaintEvent): ComplaintFact => ({
  ...{ complaintId: data.complaintId, cityId: data.cityId, submittedAt: null },
  ...{ firstDistrictId: null, firstUnitId: null, firstUnitVersion: null, state: null },
  ...{ unitId: null, districtId: data.districtId, stateVersion: 0, placeVersion: 0 },
  ...{ reopenedVersion: 1, overdueVersion: null, isOverdue: false },
  ...{ rejectedAt: null, rejectedUnitId: null, rejectedDistrictId: null },
});

const earlier = (one: Date | null, other: Date) => (one && one <= other ? one : other);

function withClosing(
  closings: readonly Closing[],
  changed: Pick<Closing, 'complaintId' | 'resolutionNo' | 'closedAt'> & Partial<Closing>,
): Closing[] {
  const isIt = ({ resolutionNo }: Closing) => resolutionNo === changed.resolutionNo;
  const known = closings.find(isIt) ?? {
    ...{ slaStartedAt: null, dueAt: null, unitId: null, districtId: null, reopenedAt: null },
  };
  return [...closings.filter((it) => !isIt(it)), { ...known, ...changed }];
}

/**
 * The facts after an event. The result depends on the versions only, so events may arrive in any
 * order and more than once (spec 4.1).
 */
export function applyEvent(facts: Facts | undefined, event: ComplaintEvent): Facts {
  const { complaint: old, closings: oldClosings } = facts ?? {
    complaint: nothingYet(event),
    closings: [],
  };
  const { complaintId, districtId, unitId } = event.data;
  const version = versionOf(event);
  const at = new Date(event.occurredAt);
  let complaint: ComplaintFact = old;
  let closings = oldClosings;

  const state = STATES[event.type];
  if (state && version > old.stateVersion) {
    complaint = { ...complaint, state, stateVersion: version };
  }
  if (version > old.placeVersion) {
    complaint = { ...complaint, unitId, districtId, placeVersion: version };
  }
  if (unitId && (old.firstUnitVersion === null || version < old.firstUnitVersion)) {
    complaint = { ...complaint, firstUnitId: unitId, firstUnitVersion: version };
  }

  switch (event.type) {
    case 'complaint.created.v1':
      // The stored event of an old complaint and its history differ by milliseconds.
      complaint = {
        ...{ ...complaint, firstDistrictId: districtId },
        submittedAt: earlier(old.submittedAt, at),
      };
      break;
    case 'complaint.rejected.v1':
      complaint = {
        ...{ ...complaint, rejectedAt: at },
        ...{ rejectedUnitId: unitId, rejectedDistrictId: districtId },
      };
      break;
    case 'complaint.closed.v1': {
      const { resolutionNo, slaStartedAt, dueAt, closedAt } = event.data;
      closings = withClosing(closings, {
        ...{ complaintId, resolutionNo, unitId, districtId },
        ...{ slaStartedAt: new Date(slaStartedAt), dueAt: new Date(dueAt) },
        closedAt: new Date(closedAt),
      });
      break;
    }
    case 'complaint.reopened.v1': {
      // Its other times are those of the new round, not of the closing that was undone.
      const { resolutionNo, closedAt } = event.data;
      closings = withClosing(closings, {
        ...{ complaintId, resolutionNo, closedAt: new Date(closedAt), reopenedAt: at },
      });
      const reopenedVersion = Math.max(old.reopenedVersion, version);
      complaint = { ...complaint, reopenedVersion };
      break;
    }
    case 'complaint.overdue.v1': {
      const overdueVersion = Math.max(old.overdueVersion ?? 0, version);
      complaint = { ...complaint, overdueVersion };
      break;
    }
  }
  const isActive = complaint.state === 'OPEN' || complaint.state === 'IN_PROGRESS';
  const { overdueVersion, reopenedVersion } = complaint;
  const isOverdue = isActive && overdueVersion !== null && overdueVersion >= reopenedVersion;
  return { complaint: { ...complaint, isOverdue }, closings };
}
