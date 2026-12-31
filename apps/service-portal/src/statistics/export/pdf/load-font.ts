import address from './font/Roboto-Regular-cut.ttf?url';
import { readFont } from './ttf.ts';

/** Otherwise a request without an answer would keep the button busy for ever. */
const WAITS_MS = 30_000;

async function read(): Promise<Uint8Array> {
  const request = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new Error('The font did not arrive in time'));
      request.abort();
    }, WAITS_MS);
  });
  const answer = async () => {
    const response = await fetch(address, { signal: request.signal });
    if (!response.ok) throw new Error(`The font was refused with ${response.status}`);
    const bytes = new Uint8Array(await response.arrayBuffer());
    // After a new release the old address can give the page of the portal instead.
    readFont(bytes);
    return bytes;
  };
  try {
    return await Promise.race([answer(), late]);
  } finally {
    clearTimeout(timer);
  }
}

let kept: Promise<Uint8Array> | undefined;

/** The font of the PDF, read at the first need and then kept. A failure is not kept. */
export async function loadFont(): Promise<Uint8Array> {
  const own = (kept ??= read());
  try {
    return await own;
  } catch (error) {
    if (kept === own) kept = undefined;
    throw error;
  }
}

/** For tests: as when the portal has just been opened. */
export const forgetFont = () => {
  kept = undefined;
};
