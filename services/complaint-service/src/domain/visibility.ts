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
const provesClosing = (file: ComplaintFile, { status, resolutionNo }: Complaint) =>
  status === 'CLOSED' &&
  file.kind === 'EVIDENCE' &&
  file.resolutionNo === resolutionNo &&
  file.status === 'READY';

/** What everybody may see (spec 4.8). Unprocessed files have nothing to show. */
export function publicFiles(complaint: Complaint, files: readonly ComplaintFile[]) {
  const shown = files.filter(({ isHidden }) => !isHidden);
  return {
    files:
      complaint.moderationStatus === 'PENDING'
        ? []
        : shown.filter((file) => isReport(file) && file.status === 'READY'),
    evidence: shown.filter((file) => provesClosing(file, complaint)),
  };
}

/** The author sees everything, whatever the moderator decided. */
export const authorFiles = (complaint: Complaint, files: readonly ComplaintFile[]) => ({
  files: files.filter(isReport),
  evidence: files.filter((file) => provesClosing(file, complaint)),
});

export function failedFiles(files: readonly ComplaintFile[]): 'NONE' | 'SOME' | 'ALL' {
  const reported = files.filter(isReport);
  const failed = reported.filter(({ status }) => status === 'FAILED').length;
  if (failed === 0) return 'NONE';
  return failed === reported.length ? 'ALL' : 'SOME';
}
