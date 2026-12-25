import { OutageError, type Dependency } from '../application/ports.ts';

export interface CallOptions {
  readonly dependency: Dependency;
  readonly limitMs: number;
  /** Statuses that mean something to the caller. Every other one is an outage. */
  readonly accept: readonly number[];
  readonly headers?: Record<string, string>;
  /** Makes it a `POST`. */
  readonly body?: object;
}
export interface Reply {
  readonly status: number;
  readonly body: unknown;
}

/** One call with a time limit that also covers reading the answer. */
export async function call(url: string, options: CallOptions): Promise<Reply> {
  const { dependency, limitMs, accept, headers, body } = options;
  let reply: Reply;
  try {
    const response = await fetch(url, {
      method: body ? 'POST' : 'GET',
      headers: { ...headers, ...(body && { 'content-type': 'application/json' }) },
      ...(body && { body: JSON.stringify(body) }),
      redirect: 'error',
      signal: AbortSignal.timeout(Math.round(limitMs)),
    });
    const text = await response.text();
    const isRead = accept.includes(response.status) && text !== '';
    reply = { status: response.status, body: isRead ? (JSON.parse(text) as unknown) : null };
  } catch (error) {
    throw new OutageError(dependency, error);
  }
  if (!accept.includes(reply.status)) {
    throw new OutageError(dependency, new Error(`status ${reply.status}`), reply.status);
  }
  return reply;
}
