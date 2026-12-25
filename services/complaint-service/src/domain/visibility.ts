import type { Complaint, MediaFile } from './complaint.ts';

/** A file of a complaint or of its closing, as complaint-service knows it. */
export interface ComplaintFile extends Pick<MediaFile, 'id' | 'type'> {
  readonly kind: 'REPORT' | 'EVIDENCE';
  /** The closing that it proves. Null for the resident's files. */
  readonly resolutionNo: number | null;
  readonly status: 'PROCESSING' | 'READY' | 'FAILED';
  readonly reason: string | null;
  readonly isHidden: boolean;
}

/** PRV-02: the text is public only after a moderator has approved it. */
export const isTextPublic = ({ moderationStatus }: Complaint) => moderationStatus === 'APPROVED';

/** HIS-07: nobody but the author learns of a rejected complaint. */
export const isPublic = ({ status }: Complaint) => status !== 'REJECTED';

const isReport = (file: ComplaintFile) => file.kind === 'REPORT';
const isReady = ({ status }: ComplaintFile) => status === 'READY';
const isShown = ({ isHidden }: ComplaintFile) => !isHidden;

/** The evidence of one closing. */
export interface Round {
  readonly resolutionNo: number;
  readonly files: readonly ComplaintFile[];
}
export interface FilesByUse {
  readonly files: readonly ComplaintFile[];
  /** Of the closing that is in force. */
  readonly evidence: readonly ComplaintFile[];
  /** Of closings before a reopening, newest first (D-07). */
  readonly earlier: readonly Round[];
}

/** Processed evidence of every closing so far, newest first. */
function roundsOf({ resolutionNo }: Complaint, files: readonly ComplaintFile[]): Round[] {
  const rounds = new Map<number, ComplaintFile[]>();
  for (const file of files) {
    const number = file.resolutionNo;
    if (file.kind !== 'EVIDENCE' || number === null || !isReady(file)) continue;
    // The complaint may have been read just before its next closing.
    if (number > resolutionNo) continue;
    rounds.set(number, [...(rounds.get(number) ?? []), file]);
  }
  return [...rounds]
    .map(([number, found]) => ({ resolutionNo: number, files: found }))
    .sort((one, other) => other.resolutionNo - one.resolutionNo);
}

/** The author and staff see everything, whatever the moderator decided. */
export function authorFiles(complaint: Complaint, files: readonly ComplaintFile[]): FilesByUse {
  const rounds = roundsOf(complaint, files);
  const isCurrent = ({ resolutionNo }: Round) =>
    complaint.status === 'CLOSED' && resolutionNo === complaint.resolutionNo;
  return {
    files: files.filter(isReport),
    evidence: rounds.find(isCurrent)?.files ?? [],
    earlier: rounds.filter((round) => !isCurrent(round)),
  };
}

/** What everybody may see (spec 4.5). Unprocessed files have nothing to show. */
export function publicFiles(complaint: Complaint, files: readonly ComplaintFile[]): FilesByUse {
  const shown = authorFiles(complaint, files.filter(isShown));
  const isDecided = complaint.moderationStatus !== 'PENDING';
  return { ...shown, files: isDecided ? shown.files.filter(isReady) : [] };
}

type HiddenContent = 'ALL' | 'DESCRIPTION' | 'FILES' | 'ALL_FILES' | 'DESCRIPTION_AND_FILES';
export interface NotShown {
  readonly content?: HiddenContent;
  readonly evidence?: 'SOME' | 'ALL';
}

/** D-14: what a decision keeps from the public, never why. Empty when nothing is. */
export function notShown(complaint: Complaint, files: readonly ComplaintFile[]): NotShown {
  const content = hiddenContent(complaint, files.filter(isReport).filter(isReady));
  const evidence = roundsOf(complaint, files).flatMap((round) => round.files);
  return {
    ...(content && { content }),
    ...(!evidence.every(isShown) && { evidence: evidence.some(isShown) ? 'SOME' : 'ALL' }),
  };
}

function hiddenContent(
  { moderationStatus }: Complaint,
  ready: readonly ComplaintFile[],
): HiddenContent | null {
  if (moderationStatus === 'PENDING') return null;
  const isAnyShown = ready.some(isShown);
  const isAnyHidden = !ready.every(isShown);
  if (moderationStatus === 'TEXT_HIDDEN') {
    if (!isAnyShown) return 'ALL';
    return isAnyHidden ? 'DESCRIPTION_AND_FILES' : 'DESCRIPTION';
  }
  if (!isAnyHidden) return null;
  return isAnyShown ? 'FILES' : 'ALL_FILES';
}

/** D-12, R-3: what the author is told. Nothing of a rejected complaint is public anyway. */
export const isTextMarked = (complaint: Complaint) =>
  isPublic(complaint) && complaint.moderationStatus === 'TEXT_HIDDEN';
export const isFileMarked = (complaint: Complaint, { isHidden }: ComplaintFile) =>
  isPublic(complaint) && isHidden;

export function failedFiles(files: readonly ComplaintFile[]): 'NONE' | 'SOME' | 'ALL' {
  const reported = files.filter(isReport);
  const failed = reported.filter(({ status }) => status === 'FAILED').length;
  if (failed === 0) return 'NONE';
  return failed === reported.length ? 'ALL' : 'SOME';
}
