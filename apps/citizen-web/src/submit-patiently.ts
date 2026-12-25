import { ApiError } from './api.ts';

const PATIENCE_MS = 10_000;

/**
 * An earlier request with the same key may still be running. The server then says when to ask
 * again, and the resident need not know about it (spec 4.10).
 */
export async function submitPatiently<T>(
  send: () => Promise<T>,
  isWanted: () => boolean = () => true,
  wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms)),
  now = () => performance.now(),
): Promise<T> {
  const endsAt = now() + PATIENCE_MS;
  for (;;) {
    try {
      return await send();
    } catch (error) {
      if (!(error instanceof ApiError) || error.status !== 409 || !error.retryAfter) throw error;
      const pause = error.retryAfter * 1000;
      if (now() + pause > endsAt) throw error;
      await wait(pause);
      if (!isWanted()) throw error;
    }
  }
}
