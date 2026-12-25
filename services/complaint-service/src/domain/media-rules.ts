import type { MediaFile } from './complaint.ts';
import { DomainError } from './errors.ts';
import type { ComplaintSettings } from './settings.ts';

/** The number of files only. media-service checks the size and format of each file. */
export function assertMediaCount(files: readonly MediaFile[], settings: ComplaintSettings): void {
  const videos = files.filter(({ type }) => type === 'VIDEO').length;
  if (files.length - videos > settings.maxPhotos || videos > settings.maxVideos) {
    throw new DomainError('MEDIA_LIMIT_EXCEEDED', 'too many files');
  }
}

/** Why a complaint cannot be submitted with this file. Processing may still go on (CMP-02). */
export function fileProblem({ status }: MediaFile): 'FILE_UPLOADING' | 'FILE_FAILED' | null {
  if (status === 'UPLOADING') return 'FILE_UPLOADING';
  return status === 'FAILED' ? 'FILE_FAILED' : null;
}

export function assertOwnFiles(files: readonly MediaFile[], ownerId: string): void {
  if (files.some((file) => file.ownerId !== ownerId)) {
    throw new DomainError('FORBIDDEN', 'a file belongs to another account');
  }
}
