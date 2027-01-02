/** From the press on, with every request that belongs to it. Then the page can be used again. */
export const TASK_LIMIT_MS = 30_000;

/** Gives a request up at the limit, and when nobody waits for it any more. */
export async function inTime<T>(
  signal: AbortSignal,
  request: (signal: AbortSignal) => Promise<T>,
): Promise<T> {
  const own = new AbortController();
  const stop = () => own.abort(signal.reason);
  signal.addEventListener('abort', stop);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      const reason = new DOMException('No answer in time', 'TimeoutError');
      reject(reason);
      own.abort(reason);
    }, TASK_LIMIT_MS);
  });
  try {
    return await Promise.race([request(own.signal), late]);
  } finally {
    clearTimeout(timer);
    signal.removeEventListener('abort', stop);
  }
}
