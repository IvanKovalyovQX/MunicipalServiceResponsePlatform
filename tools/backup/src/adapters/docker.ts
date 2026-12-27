import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { once } from 'node:events';
import { setTimeout as pause } from 'node:timers/promises';

const ERROR_LIMIT = 64 * 1024;
const STOP_MS = 10_000;

/** Holds the error text for our own classification only. It is never printed. */
export class ChildError extends Error {
  override readonly name = 'ChildError';
  constructor(
    readonly exitCode: number | null,
    readonly stderr: string,
  ) {
    super('A child process failed');
  }
}

/** Keys and passwords of this process are not passed on. */
export const childEnv = () =>
  Object.fromEntries(
    Object.entries(process.env).filter(
      ([name]) => ['PATH', 'HOME', 'TMPDIR', 'LANG'].includes(name) || name.startsWith('DOCKER_'),
    ),
  );

interface Child {
  readonly process: ChildProcessWithoutNullStreams;
  /** Throws a ChildError when the exit code is not 0. */
  readonly finished: Promise<void>;
}

/** Arguments are a list and never pass through a shell of this computer. */
function start(args: readonly string[]): Child {
  // A group of its own: Ctrl+C reaches this tool only, and the tool ends its children in order.
  const child = spawn('docker', args, { env: childEnv(), stdio: 'pipe', detached: true });
  let stderr = '';
  child.stderr.setEncoding('utf8').on('data', (text: string) => {
    if (stderr.length < ERROR_LIMIT) stderr += text;
  });
  // A child that ends early breaks the pipe. Its exit code says more.
  child.stdin.on('error', () => undefined);
  const finished = new Promise<void>((resolve, reject) => {
    child.on('error', reject);
    child.on('close', (code) => (code === 0 ? resolve() : reject(new ChildError(code, stderr))));
  });
  finished.catch(() => undefined);
  return { process: child, finished };
}

/** Closing the input ends the program in the container too, see WHILE_INPUT_IS_OPEN. */
async function stop({ process: child }: Child): Promise<void> {
  if (child.exitCode !== null || child.signalCode !== null) return;
  child.stdin.destroy();
  child.stdout.resume();
  const closed = once(child, 'close').then(() => true);
  if (await Promise.race([closed, pause(STOP_MS, false, { ref: false })])) return;
  child.kill('SIGKILL');
  await closed;
}

/** Runs a command to its end and returns its output. `input` is given to it. */
export async function docker(
  args: readonly string[],
  { input = '', signal }: { readonly input?: string; readonly signal?: AbortSignal } = {},
): Promise<string> {
  signal?.throwIfAborted();
  const child = start(args);
  const onAbort = () => child.process.kill('SIGTERM');
  signal?.addEventListener('abort', onAbort, { once: true });
  try {
    const chunks: Buffer[] = [];
    child.process.stdout.on('data', (chunk: Buffer) => chunks.push(chunk));
    child.process.stdin.end(input);
    await child.finished;
    return Buffer.concat(chunks).toString('utf8');
  } catch (error) {
    signal?.throwIfAborted();
    throw error;
  } finally {
    signal?.removeEventListener('abort', onAbort);
  }
}

/** The output of a command as it comes. The command ends with the reader. */
export async function* dockerOutput(
  args: readonly string[],
  signal: AbortSignal,
): AsyncGenerator<Buffer> {
  signal.throwIfAborted();
  const child = start(args);
  const onAbort = () => void stop(child);
  signal.addEventListener('abort', onAbort, { once: true });
  try {
    for await (const chunk of child.process.stdout) yield chunk as Buffer;
    await child.finished;
  } catch (error) {
    signal.throwIfAborted();
    throw error;
  } finally {
    signal.removeEventListener('abort', onAbort);
    await stop(child);
  }
}

/** Feeds a command from a stream. */
export async function dockerInput(
  args: readonly string[],
  source: AsyncIterable<Buffer>,
  signal: AbortSignal,
): Promise<void> {
  signal.throwIfAborted();
  const child = start(args);
  const { stdin } = child.process;
  const onAbort = () => void stop(child);
  signal.addEventListener('abort', onAbort, { once: true });
  const ended = child.finished.then(
    () => undefined,
    () => undefined,
  );
  try {
    child.process.stdout.resume();
    for await (const chunk of source) {
      if (child.process.exitCode !== null || stdin.destroyed) break;
      if (stdin.write(chunk)) continue;
      // A broken pipe only says that the program has ended. Its exit code and words say why.
      const drained = once(stdin, 'drain').catch(() => undefined);
      await Promise.race([drained, ended]);
    }
    stdin.end();
    await child.finished;
  } catch (error) {
    signal.throwIfAborted();
    throw error;
  } finally {
    signal.removeEventListener('abort', onAbort);
    await stop(child);
  }
}

/**
 * Ending `docker exec` does not end the program in the container. This wrapper does it as soon as
 * the input closes, also when this tool is killed. pg_dump then cancels its query on the server.
 *
 * PostgreSQL is the first process of its container, so it inherits every process that loses its
 * parent. When such a process ends by a signal, PostgreSQL takes it for a crash of its own and
 * restarts, which breaks every connection. So both processes here are waited for, and the watcher
 * ends with code 0.
 */
export const WHILE_INPUT_IS_OPEN = `exec 3<&0
"$@" </dev/null & main=$!
(trap 'exit 0' TERM; read -r _ <&3; kill "$main"; exit 0) >/dev/null 2>&1 & watch=$!
wait "$main"; code=$?
kill "$watch" 2>/dev/null
wait "$watch"
exit "$code"`;
