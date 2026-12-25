import { lstat, opendir } from 'node:fs/promises';
import { join } from 'node:path';

export const MAX_OUTPUT_FILES = 10;
/** A result of the largest accepted size, and room for a second one that is being written. */
export const MAX_OUTPUT_BYTES = 1024 * 1024 * 1024;

/**
 * Has a container written more than a conversion ever does? Docker limits one file, not all of
 * them together. A conversion writes a few ordinary files, so anything else is over the limit too.
 */
export async function isOverLimit(folder: string): Promise<boolean> {
  let files = 0;
  let bytes = 0;
  // Read bit by bit: there may be millions of entries.
  for await (const entry of await opendir(folder)) {
    files += 1;
    if (!entry.isFile() || files > MAX_OUTPUT_FILES) return true;
    // A temporary file may be gone by now.
    bytes += (await lstat(join(folder, entry.name)).catch(() => ({ size: 0 }))).size;
  }
  return bytes > MAX_OUTPUT_BYTES;
}
