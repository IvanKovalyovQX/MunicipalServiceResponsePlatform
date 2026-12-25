import type { FieldError } from '@msrp/contracts';
import type { MediaFacts } from '@msrp/contracts/internal';
import type { MediaFile } from '../domain/complaint.ts';
import { evidenceRequired, notFound } from './problems.ts';

const fieldOf = (position: number) => `evidenceMediaIds[${position}]`;
export const unavailableEvidence = (position: number): FieldError => ({
  field: fieldOf(position),
  reason: 'FILE_UNAVAILABLE',
});

/** Whose files can prove which closing. */
export interface EvidenceOwner {
  readonly staffId: string;
  readonly cityId: string;
  readonly complaintId: string;
  readonly resolutionNo: number;
}

const NOT_READY = {
  UPLOADING: 'FILE_UPLOADING',
  PROCESSING: 'FILE_PROCESSING',
  FAILED: 'FILE_FAILED',
} as const;

function isUsable(fact: MediaFacts, { staffId, cityId, complaintId, resolutionNo }: EvidenceOwner) {
  // An account ID means a person only together with its side.
  if (fact.ownerType !== 'STAFF' || fact.ownerId !== staffId || fact.cityId !== cityId)
    return false;
  const { attachment } = fact;
  // An earlier attempt at this very closing may have attached it.
  return (
    !attachment ||
    (attachment.purpose === 'EVIDENCE' &&
      attachment.complaintId === complaintId &&
      attachment.resolutionNo === resolutionNo)
  );
}

/** Invariant 1: the files in the order of the request, all of them processed (spec 4.3). */
export function checkEvidence(
  ids: readonly string[],
  facts: readonly MediaFacts[],
  owner: EvidenceOwner,
): MediaFile[] {
  const found = ids.map((id) => facts.find((fact) => fact.id === id && isUsable(fact, owner)));
  // One answer for every kind of unavailable, so that it tells nothing about files of others.
  const missing = found.flatMap((fact, position) => (fact ? [] : [unavailableEvidence(position)]));
  if (missing.length > 0) throw notFound(missing);
  const files = found.filter((fact) => fact !== undefined);
  const unfinished = files.flatMap(({ status }, position): FieldError[] =>
    status === 'READY' ? [] : [{ field: fieldOf(position), reason: NOT_READY[status] }],
  );
  if (files.length === 0 || unfinished.length > 0) throw evidenceRequired(unfinished);
  return files.map(({ id, kind, status }) => ({ id, type: kind, status, ownerId: owner.staffId }));
}
