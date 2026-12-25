import { constants } from 'node:fs';
import { open, type FileHandle } from 'node:fs/promises';

/** Five minutes at the highest bit rate need about 300 MB. */
export const MAX_RESULT_BYTES = 512 * 1024 * 1024;

/**
 * Opens a file that a container has written. The container also decodes hostile files, so a result
 * may be a link to a file of the host, or a pipe that never answers. Everything is decided on the
 * open file, and read from it.
 */
export async function openResult(path: string): Promise<{ handle: FileHandle; size: number }> {
  const { O_RDONLY, O_NOFOLLOW, O_NONBLOCK } = constants;
  const handle = await open(path, O_RDONLY | O_NOFOLLOW | O_NONBLOCK);
  try {
    const facts = await handle.stat();
    if (!facts.isFile() || facts.size === 0 || facts.size > MAX_RESULT_BYTES) {
      throw new Error('The result is not an ordinary file');
    }
    return { handle, size: facts.size };
  } catch (error) {
    await handle.close();
    throw error;
  }
}
