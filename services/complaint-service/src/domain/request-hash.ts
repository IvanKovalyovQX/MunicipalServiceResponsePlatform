import { createHash } from 'node:crypto';

export interface SubmissionContent {
  readonly objectId: string;
  readonly categoryId: string;
  readonly description: string;
  readonly mediaIds: readonly string[];
}

/** Equal for the same content (DF-04): spaces around the text and the order of files do not count. */
export function contentHash(content: SubmissionContent): string {
  const { objectId, categoryId, description, mediaIds } = content;
  const parts = [objectId, categoryId, description.trim(), [...mediaIds].sort()];
  return createHash('sha256').update(JSON.stringify(parts)).digest('hex');
}
