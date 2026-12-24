import type { Complaint, MediaFile } from './complaint.ts';
import { DomainError } from './errors.ts';
import { assertMediaCount, assertOwnFiles } from './media-rules.ts';
import { addHours, type Clock, type ComplaintSettings } from './settings.ts';

const DESCRIPTION_MIN = 10;
const DESCRIPTION_MAX = 2000;

export interface Submission {
  readonly id: string;
  readonly authorId: string;
  readonly cityId: string;
  readonly districtId: string;
  readonly objectId: string;
  readonly category: { readonly id: string; readonly isEnabled: boolean };
  /** Result of routing by category and district. */
  readonly unitId: string | null;
  readonly description: string;
  readonly media: readonly MediaFile[];
  readonly submittedToday: number;
}

export function submitComplaint(
  submission: Submission,
  settings: ComplaintSettings,
  clock: Clock,
): Complaint {
  const { id, authorId, cityId, districtId, objectId, category, unitId, media } = submission;
  const description = submission.description.trim();
  // Counts characters, not UTF-16 units, so an emoji is one character.
  const length = [...description].length;
  if (length < DESCRIPTION_MIN || length > DESCRIPTION_MAX) {
    throw new DomainError('VALIDATION_FAILED', 'description length');
  }
  if (!category.isEnabled) throw new DomainError('CATEGORY_DISABLED', category.id);
  if (media.length === 0)
    throw new DomainError('VALIDATION_FAILED', 'a photo or video is required');
  assertMediaCount(media, settings);
  assertOwnFiles(media, authorId);
  if (submission.submittedToday >= settings.complaintsPerDay) {
    throw new DomainError('DAILY_LIMIT_REACHED', `limit ${settings.complaintsPerDay}`);
  }

  const now = clock.now();
  return {
    id,
    authorId,
    cityId,
    districtId,
    objectId,
    categoryId: category.id,
    unitId,
    assigneeId: null,
    description,
    status: 'OPEN',
    isPriority: false,
    slaStartedAt: now,
    dueAt: addHours(now, settings.resolutionHours),
    createdAt: now,
    closedAt: null,
    resolutionNo: 0,
    version: 1,
  };
}
