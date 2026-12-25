import type { Complaint, LocalizedName, MediaFile, ObjectSnapshot } from './complaint.ts';
import { DomainError } from './errors.ts';
import { assertMediaCount, assertOwnFiles, fileProblem } from './media-rules.ts';
import { addHours, type Clock, type ComplaintSettings } from './settings.ts';
import type { Change } from './transitions.ts';

const DESCRIPTION_MIN = 10;
const DESCRIPTION_MAX = 2000;

export interface Submission {
  readonly id: string;
  readonly number: number;
  readonly authorId: string;
  readonly city: { readonly id: string; readonly timezone: string };
  readonly districtId: string;
  readonly object: { readonly id: string; readonly snapshot: ObjectSnapshot };
  readonly category: {
    readonly id: string;
    readonly name: LocalizedName;
    readonly isEnabled: boolean;
  };
  /** Result of routing by category and district. */
  readonly unitId: string | null;
  readonly description: string;
  readonly media: readonly MediaFile[];
  readonly submittedToday: number;
}

/** What is wrong with a description, without the spaces around it. */
export function descriptionProblem(text: string): 'TOO_SHORT' | 'TOO_LONG' | 'INVALID' | null {
  // The database cannot store either of them.
  if (text.includes('\0') || !text.isWellFormed()) return 'INVALID';
  // Counts characters, not UTF-16 units, so an emoji is one character.
  const length = [...text.trim()].length;
  if (length < DESCRIPTION_MIN) return 'TOO_SHORT';
  return length > DESCRIPTION_MAX ? 'TOO_LONG' : null;
}

/** CMP-10. `submittedToday` counts every saved complaint of the city's day, also rejected ones. */
export function assertDailyLimit(submittedToday: number, settings: ComplaintSettings): void {
  if (submittedToday >= settings.complaintsPerDay) {
    throw new DomainError('DAILY_LIMIT_REACHED', `limit ${settings.complaintsPerDay}`);
  }
}

export function submitComplaint(
  submission: Submission,
  settings: ComplaintSettings,
  clock: Clock,
): Change {
  const { id, number, authorId, city, districtId, object, category, unitId, media } = submission;
  if (descriptionProblem(submission.description)) {
    throw new DomainError('VALIDATION_FAILED', 'description');
  }
  if (!category.isEnabled) throw new DomainError('CATEGORY_DISABLED', category.id);
  if (media.length === 0) {
    throw new DomainError('VALIDATION_FAILED', 'a photo or video is required');
  }
  assertOwnFiles(media, authorId);
  if (media.some(fileProblem)) {
    throw new DomainError('FILE_NOT_ACCEPTED', 'a file is not uploaded or has failed');
  }
  assertMediaCount(media, settings);
  assertDailyLimit(submission.submittedToday, settings);

  const now = clock.now();
  const complaint: Complaint = {
    id,
    number,
    authorId,
    cityId: city.id,
    cityTimezone: city.timezone,
    districtId,
    objectId: object.id,
    objectSnapshot: object.snapshot,
    categoryId: category.id,
    categoryName: category.name,
    unitId,
    assigneeId: null,
    assigneeRevision: null,
    description: submission.description.trim(),
    status: 'OPEN',
    moderationStatus: 'PENDING',
    moderationVersion: 0,
    isPriority: false,
    slaStartedAt: now,
    dueAt: addHours(now, settings.resolutionHours),
    createdAt: now,
    closedAt: null,
    reopenUntil: null,
    resolutionNo: 0,
    closingComment: null,
    rejection: null,
    version: 1,
  };
  return {
    complaint,
    log: {
      complaintId: id,
      actor: { type: 'RESIDENT' },
      action: 'submit',
      fromStatus: null,
      toStatus: complaint.status,
      // IDs only: neither the text nor who wrote it.
      payload: {
        categoryId: category.id,
        districtId,
        unitId,
        mediaIds: media.map((file) => file.id),
      },
      createdAt: now,
    },
  };
}
