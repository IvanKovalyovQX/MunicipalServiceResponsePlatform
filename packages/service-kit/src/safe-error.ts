const FRAME = /^\s+at .*(:\d+:\d+\)?|\(<anonymous>\)|\(native\))$/;
const CODE = /^[A-Za-z0-9_]{1,40}$/;
const MAX_CAUSES = 5;

export interface SafeError {
  readonly type: string;
  readonly code?: string;
  readonly at: string[];
  readonly cause?: SafeError;
}

/** Stack frames only. The message is cut out first, because it can contain lines like a frame. */
function frames({ stack = '', message }: Error): string[] {
  const start = message ? stack.indexOf(message) : -1;
  const afterMessage = start === -1 ? stack : stack.slice(start + message.length);
  return afterMessage
    .split('\n')
    .filter((line) => FRAME.test(line))
    .map((line) => line.trim());
}

/**
 * Describes an error for the log without its message. Messages can hold request values: a
 * database error, for example, repeats the query parameters (invariant 8).
 */
export function describeError(error: unknown, depth = 0): SafeError {
  if (!(error instanceof Error)) return { type: typeof error, at: [] };
  const { code } = error as { code?: unknown };
  return {
    type: error.constructor.name,
    ...(typeof code === 'string' && CODE.test(code) ? { code } : {}),
    at: frames(error),
    ...(error.cause !== undefined && depth < MAX_CAUSES
      ? { cause: describeError(error.cause, depth + 1) }
      : {}),
  };
}
