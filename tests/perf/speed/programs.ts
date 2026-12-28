/* The measuring programs and the build: own processes that get no setting of the caller. */
import { spawn, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { readFile, rm } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertOwnTargets, type Env } from 'backup/test/support/targets.ts';

export const FOLDER = fileURLToPath(new URL('..', import.meta.url));
const KEPT = ['PATH', 'HOME', 'TMPDIR', 'LANG'];
/** The browser is looked up in the home folder. */
export const plainEnv = (from: Env = process.env): Env =>
  Object.fromEntries(KEPT.flatMap((name) => (from[name] ? [[name, from[name]]] : [])));

export class Programs {
  private readonly running = new Set<ChildProcess>();

  /** Runs to its end. The exit code is not enough to know that it has measured something. */
  async run(file: string, args: readonly string[] = [], env: Env = {}, ports?: Set<number>) {
    assertOwnTargets(env, ports);
    const child = spawn(process.execPath, ['--import', 'tsx', resolve(FOLDER, file), ...args], {
      ...{ cwd: FOLDER, stdio: ['ignore', 'pipe', 'pipe'] },
      env: { ...plainEnv(), ...env },
    });
    this.running.add(child);
    let output = '';
    for (const stream of [child.stdout, child.stderr]) {
      stream.setEncoding('utf8').on('data', (text: string) => (output += text));
    }
    const [code] = (await once(child, 'close')) as [number | null];
    this.running.delete(child);
    return { code, output };
  }

  /** The figures that a program has written. One that ends without them has proved nothing. */
  async measure<T>(file: string, resultFile: string, env: Env, ports: Set<number>): Promise<T> {
    await rm(resultFile, { force: true });
    const { output } = await this.run(file, [], { ...env, RESULT_FILE: resultFile }, ports);
    const text = await readFile(resultFile, 'utf8').catch(() => '');
    if (!text) throw new Error(`${file} wrote no figures: ${output.trim().slice(-500)}`);
    return JSON.parse(text) as T;
  }

  async build(outDir: string): Promise<void> {
    const { code, output } = await this.run('build-app.mjs', [outDir]);
    if (code !== 0) {
      throw new Error(`the resident application was not built: ${output.trim().slice(-500)}`);
    }
  }

  async stop(): Promise<void> {
    await Promise.all(
      [...this.running].map(async (child) => {
        const closed = once(child, 'close');
        // The map program closes its browser on this signal.
        child.kill('SIGTERM');
        const timer = setTimeout(() => child.kill('SIGKILL'), 5000);
        await closed;
        clearTimeout(timer);
      }),
    );
  }
}
