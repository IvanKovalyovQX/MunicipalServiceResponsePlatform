import { open } from 'node:fs/promises';

const HEAD = 16;
/** Real files have a handful of boxes at the top. */
const MOST_BOXES = 100;

/**
 * True for a HEIC whose picture data ends before the length that the file declares. libheif reads
 * such a file without an error and leaves parts of the picture empty. Only box headers are read;
 * anything else that looks wrong is left to the decoder, as phones append data of their own.
 */
export async function isCutOff(path: string): Promise<boolean> {
  const file = await open(path);
  try {
    const { size } = await file.stat();
    const head = Buffer.alloc(HEAD);
    let at = 0;
    for (let count = 0; count < MOST_BOXES && at + 8 <= size; count++) {
      head.fill(0);
      await file.read(head, 0, HEAD, at);
      const type = head.toString('latin1', 4, 8);
      if (count === 0 && type !== 'ftyp') return false;
      const short = head.readUInt32BE(0);
      // 1: a 64-bit length follows the type. 0: the box goes on to the end of the file.
      const length = short === 1 ? Number(head.readBigUInt64BE(8)) : short;
      if (length === 0) return false;
      if (at + length > size) return type === 'mdat' || type === 'meta';
      if (length < 8) return false;
      at += length;
    }
    return false;
  } finally {
    await file.close();
  }
}
