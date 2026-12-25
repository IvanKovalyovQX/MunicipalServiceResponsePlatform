import type { FieldError } from '@msrp/contracts';
import type { MediaFacts } from '@msrp/contracts/internal';
import type { MediaFile } from '../domain/complaint.ts';
import { fileProblem } from '../domain/media-rules.ts';
import { conflict, notFound } from './problems.ts';

export const toMediaFile = ({ id, kind, status, ownerId, ownerType }: MediaFacts): MediaFile => ({
  id,
  type: kind,
  status,
  // An account ID means a person only together with its side.
  ownerId: ownerType === 'RESIDENT' ? (ownerId ?? null) : null,
});

export const unavailableFile = (position: number): FieldError => ({
  field: `mediaIds[${position}]`,
  reason: 'FILE_UNAVAILABLE',
});

export interface FileOwner {
  readonly citizenId: string;
  readonly cityId: string;
  /** Files that an unfinished attempt attached to its own complaint are still usable. */
  readonly complaintId: string | null;
}

/** The files in the order of the request, or a problem that names each bad one (spec 4.2). */
export function checkFiles(
  mediaIds: readonly string[],
  facts: readonly MediaFacts[],
  { citizenId, cityId, complaintId }: FileOwner,
): MediaFile[] {
  const found = mediaIds.map((id) => {
    const fact = facts.find((item) => item.id === id);
    if (fact?.cityId !== cityId) return null;
    if (fact.attachment && fact.attachment.complaintId !== complaintId) return null;
    const file = toMediaFile(fact);
    return file.ownerId === citizenId ? file : null;
  });
  // One answer for every kind of unavailable, so that it tells nothing about files of others.
  const missing = found.flatMap((file, position) => (file ? [] : [unavailableFile(position)]));
  if (missing.length > 0) throw notFound(missing);
  const files = found.filter((file) => file !== null);
  const bad = files.flatMap((file, position) => {
    const reason = fileProblem(file);
    return reason ? [{ field: `mediaIds[${position}]`, reason }] : [];
  });
  if (bad.length > 0) throw conflict('A file is not uploaded or has failed', bad);
  return files;
}
