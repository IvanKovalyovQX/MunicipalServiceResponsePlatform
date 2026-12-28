/* What this tool asks the computer. Tests give stand-ins. */
import { spawn } from 'node:child_process';
import { connect } from 'node:net';
import { setTimeout as pause } from 'node:timers/promises';

/** Docker that hangs must not hang this tool. */
const ANSWER_MS = 30_000;

export interface Program {
  readonly pid: number;
  /** As `ps` shows it. */
  readonly command: string;
}
export interface Machine {
  docker(...args: string[]): Promise<string>;
  programs(): Promise<Program[]>;
  kill(pid: number, signal: NodeJS.Signals): void;
  listens(port: number): Promise<boolean>;
  /** Names of the certificates in the keychains that contain this text. */
  certificates(text: string): Promise<string[]>;
  pause(ms: number): Promise<unknown>;
}

/** The text of the program. Fails when it fails, and when it has not ended in time. */
export function run(
  file: string,
  args: readonly string[],
  ms = ANSWER_MS,
  options: { cwd?: string; env?: NodeJS.ProcessEnv } = {},
): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(file, args, { ...options, stdio: ['ignore', 'pipe', 'pipe'] });
    let [output, errors] = ['', ''];
    child.stdout.setEncoding('utf8').on('data', (text: string) => (output += text));
    child.stderr.setEncoding('utf8').on('data', (text: string) => (errors += text));
    const timer = setTimeout(() => {
      child.kill('SIGKILL');
      // A child of it may still hold these open.
      child.stdout.destroy();
      child.stderr.destroy();
      child.unref();
      reject(new Error(`${file} did not answer`));
    }, ms);
    child.on('error', (error) => (clearTimeout(timer), reject(error)));
    child.on('close', (code) => {
      clearTimeout(timer);
      if (code === 0) resolve(output.trim());
      else reject(new Error(`${file} ended with ${code}: ${errors.trim().slice(-300)}`));
    });
  });
}

function listensAt(port: number, host: string): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = connect({ port, host, timeout: 2000 });
    const end = (answer: boolean) => (socket.destroy(), resolve(answer));
    socket.on('connect', () => end(true));
    socket.on('error', () => end(false));
    socket.on('timeout', () => end(false));
  });
}

async function certificates(text: string): Promise<string[]> {
  if (process.platform !== 'darwin') return [];
  const found = await run('security', ['find-certificate', '-a', '-c', text]).catch(
    (error: unknown) => {
      // 44: there is none.
      if (error instanceof Error && error.message.includes('ended with 44')) return '';
      throw error;
    },
  );
  const names = [...found.matchAll(/"labl"<blob>="([^"]*)"/g)].map(([, name = '']) => name);
  return [...new Set(names)];
}

export const thisMachine: Machine = {
  docker: (...args) => run('docker', args),
  programs: async () =>
    (await run('ps', ['-axww', '-o', 'pid=,command='])).split('\n').flatMap((line) => {
      const [, pid, command = ''] = /^\s*(\d+)\s+(.*?)\s*$/.exec(line) ?? [];
      return pid ? [{ pid: Number(pid), command }] : [];
    }),
  kill: (pid, signal) => {
    try {
      process.kill(pid, signal);
    } catch {
      // It has ended in the meantime.
    }
  },
  listens: async (port) =>
    (await Promise.all(['127.0.0.1', '::1'].map((host) => listensAt(port, host)))).includes(true),
  certificates,
  pause,
};
