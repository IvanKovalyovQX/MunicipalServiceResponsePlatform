import { randomUUID } from 'node:crypto';
import { spawn } from 'node:child_process';
import { join } from 'node:path';
import type { MediaKind } from '@msrp/contracts';
import { OutageError } from '../application/ports.ts';
import { containerArgs, JOB_LABEL } from './container-args.ts';
import { isOverLimit } from './output-limit.ts';

const LONGEST_OUTPUT = 4 * 1024 * 1024;
const LONGEST_COMMAND_MS = 30_000;
const WATCH_MS = 500;

interface Finished {
  readonly code: number | null;
  readonly stdout: string;
  readonly stderr: string;
}

/** Runs the Docker client. Rejects only when it cannot be started. */
function docker(args: readonly string[], timeoutMs?: number): Promise<Finished> {
  return new Promise((resolve, reject) => {
    const child = spawn('docker', args, {
      stdio: ['ignore', 'pipe', 'pipe'],
      ...(timeoutMs && { timeout: timeoutMs, killSignal: 'SIGKILL' }),
    });
    const texts = { stdout: '', stderr: '' };
    for (const name of ['stdout', 'stderr'] as const) {
      child[name].setEncoding('utf8').on('data', (data: string) => {
        if (texts[name].length < LONGEST_OUTPUT) texts[name] += data;
      });
    }
    child.on('error', reject);
    child.on('close', (code) => resolve({ code, ...texts }));
  });
}

/** A tool ended with an error. Its output can quote tags of the file, so it is never logged. */
export class ToolError extends Error {
  constructor(
    readonly tool: string,
    readonly code: string,
    readonly output: string,
  ) {
    super(`${tool} failed`);
  }
}

export interface ContainerToolsOptions {
  readonly image: string;
  readonly instance: string;
  readonly timeoutSeconds: Readonly<Record<MediaKind, number>>;
}

export type RunTool = (tool: string, ...args: string[]) => Promise<Finished>;

/** One container per file. Docker is a local and test solution (ARCHITECTURE: Kubernetes later). */
export class ContainerTools {
  private hostCpus: number | undefined;

  constructor(private readonly options: ContainerToolsOptions) {}

  /** Containers that an earlier process of this instance left running. */
  async removeLeftovers(): Promise<void> {
    const label = `label=${JOB_LABEL}=${this.options.instance}`;
    const { stdout } = await docker(['ps', '-aq', '--filter', label], LONGEST_COMMAND_MS);
    const ids = stdout.split('\n').filter(Boolean);
    if (ids.length > 0) await docker(['rm', '-f', ...ids], LONGEST_COMMAND_MS);
  }

  async use<T>(
    kind: MediaKind,
    folder: string,
    signal: AbortSignal,
    work: (run: RunTool) => Promise<T>,
  ): Promise<T> {
    const { image, instance, timeoutSeconds } = this.options;
    const name = `msrp-media-${randomUUID()}`;
    const seconds = timeoutSeconds[kind];
    const hostCpus = await this.cpus();
    const userId = process.getuid?.() ?? 0;
    const plan = { name, instance, image, kind, folder, hostCpus, userId };
    let isTimeUp = false;
    // Killing the client would leave the container running, so it is removed by its name.
    const remove = () => docker(['rm', '-f', name], LONGEST_COMMAND_MS).catch(() => undefined);
    let stopping: Promise<unknown> = Promise.resolve();
    let isStopping = false;
    // One removal at a time: a second one is refused at once and would look like the end.
    const stop = () => {
      if (isStopping) return;
      isStopping = true;
      stopping = remove().finally(() => (isStopping = false));
    };
    const timer = setTimeout(() => {
      isTimeUp = true;
      stop();
    }, seconds * 1000);
    let isTooMuch = false;
    const watch = setInterval(() => {
      // Not readable counts as well: no tool of ours locks its output folder.
      isOverLimit(join(folder, 'out'))
        .catch(() => true)
        .then((isOver) => {
          if (!isOver) return;
          isTooMuch = true;
          // Again at the next look when the removal has failed.
          stop();
        }, stop);
    }, WATCH_MS);
    signal.addEventListener('abort', stop, { once: true });
    try {
      signal.throwIfAborted();
      await this.start(containerArgs({ ...plan, seconds: seconds + 30 }));
      // Stopped before there was a container to remove.
      signal.throwIfAborted();
      return await work(async (tool, ...args) => {
        const finished = await docker(['exec', name, tool, ...args]);
        signal.throwIfAborted();
        if (isTooMuch) throw new Error('The output is over its limit');
        if (isTimeUp) throw new Error('The time for one file is over');
        if (finished.code !== 0) await this.explain(name, tool, finished);
        return finished;
      });
    } finally {
      clearTimeout(timer);
      clearInterval(watch);
      signal.removeEventListener('abort', stop);
      // A second removal does not wait for one that is under way.
      await stopping;
      await remove();
    }
  }

  private async start(args: readonly string[]): Promise<void> {
    const { code } = await docker(args, LONGEST_COMMAND_MS).catch((error: unknown) => {
      throw new OutageError('converter', error);
    });
    // Also when the image is missing: that is never the fault of the file.
    if (code !== 0) throw new OutageError('converter');
  }

  /** Is the file, the tool or Docker the reason? */
  private async explain(name: string, tool: string, { code, stderr }: Finished): Promise<never> {
    const state = await docker(['inspect', '-f', '{{.State.Running}}', name], LONGEST_COMMAND_MS);
    if (state.stdout.trim() !== 'true') {
      const { code: answer } = await docker(['version'], LONGEST_COMMAND_MS);
      if (answer !== 0) throw new OutageError('converter');
      throw new Error('The container ended early');
    }
    // 137: killed, for lack of memory. 126 and 127: the tool itself is missing.
    if (code === null || code >= 126) throw new Error(`${tool} was stopped with ${code}`);
    throw new ToolError(tool, String(code), stderr);
  }

  private async cpus(): Promise<number> {
    if (this.hostCpus === undefined) {
      const { code, stdout } = await docker(
        ['info', '--format', '{{.NCPU}}'],
        LONGEST_COMMAND_MS,
      ).catch((error: unknown) => {
        throw new OutageError('converter', error);
      });
      const cpus = Number(stdout.trim());
      if (code !== 0 || !cpus) throw new OutageError('converter');
      this.hostCpus = cpus;
    }
    return this.hostCpus;
  }
}
