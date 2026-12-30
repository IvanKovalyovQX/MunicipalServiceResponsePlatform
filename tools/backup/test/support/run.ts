import { spawn, type ChildProcess } from 'node:child_process';
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { docker } from './containers.ts';
import { DockerShim, type Rule } from './docker-shim.ts';
import { assertOwnRecords, assertOwnTargets, type Env } from './targets.ts';

const here = (name: string) => fileURLToPath(new URL(name, import.meta.url));
const PACKAGE = here('../..');

export { assertOwnRecords, assertOwnTargets } from './targets.ts';
export type { Env } from './targets.ts';
export interface RunOptions {
  /** Added to the settings of the case. `undefined` takes one away. */
  readonly env?: Env;
  readonly envFile?: string;
  readonly now?: Date;
  readonly rules?: readonly Rule[];
  /** The env file holds an address that is refused before anything connects. */
  readonly isBrokenAddress?: boolean;
  /** What a person types. Without it the input stays open until the test writes or ends it. */
  readonly input?: string;
  /** The package of the tool in another version. Ours when missing. */
  readonly tool?: string;
}
export interface Result {
  readonly code: number | null;
  readonly output: string;
  readonly maxRssMb: number;
}

/** The options of Node that the command of the repository has. */
async function nodeOptions(command = ''): Promise<string[]> {
  const { scripts } = JSON.parse(await readFile(here('../../../../package.json'), 'utf8')) as {
    scripts: Record<string, string>;
  };
  const line = scripts[`backup:${command}`] ?? '';
  return /^node (.*)tools\/backup\/bin\.mjs /.exec(line)?.[1]?.split(' ').filter(Boolean) ?? [];
}

let dockerHost: Promise<string> | undefined;
export const hostOfDocker = () =>
  (dockerHost ??= process.env.DOCKER_HOST
    ? Promise.resolve(process.env.DOCKER_HOST)
    : docker('context', 'inspect', '-f', '{{.Endpoints.docker.Host}}'));

export class Running {
  output = '';
  readonly done: Promise<Result>;

  private constructor(
    readonly child: ChildProcess,
    readonly shim: DockerShim,
    /** Home, temporary folder and records of this run. */
    readonly folder: string,
    private readonly ports: ReadonlySet<number>,
  ) {
    for (const stream of [child.stdout, child.stderr]) {
      stream?.setEncoding('utf8').on('data', (text: string) => (this.output += text));
    }
    this.done = new Promise<number | null>((resolve) => child.on('close', resolve)).then((code) =>
      this.finish(code),
    );
    this.done.catch(() => undefined);
  }

  static async start(
    root: string,
    args: readonly string[],
    settings: Env,
    ports: ReadonlySet<number>,
    {
      env,
      envFile = '',
      now,
      rules = [],
      input,
      isBrokenAddress = false,
      tool = PACKAGE,
    }: RunOptions = {},
  ): Promise<Running> {
    const all = { ...settings, ...env };
    assertOwnTargets(all, ports);
    if (!isBrokenAddress && /^[A-Z_]+_(URL|ENDPOINT|PORT)=/m.test(envFile))
      throw new Error('Addresses go into env');
    const folder = await mkdtemp(join(root, 'run-'));
    for (const name of ['home', 'tmp']) await mkdir(join(folder, name));
    await writeFile(join(folder, 'env'), envFile);
    await writeFile(join(folder, 'probe'), '');
    const shim = await DockerShim.create(join(folder, 'bin'), rules);
    const child = spawn(
      process.execPath,
      [
        ...(await nodeOptions(args[0])),
        '--import',
        'tsx',
        '--import',
        pathToFileURL(here('probe.mjs')).href,
        join(tool, 'test/support/launcher.ts'),
        ...args,
      ],
      {
        cwd: tool,
        env: {
          ...{ PATH: `${shim.folder}:${process.env.PATH}`, DOCKER_HOST: await hostOfDocker() },
          ...{ HOME: join(folder, 'home'), TMPDIR: join(folder, 'tmp'), TSX_DISABLE_CACHE: '1' },
          ...{ BKTEST_PROBE: join(folder, 'probe'), BKTEST_ENV_FILE: join(folder, 'env') },
          ...(now && { BKTEST_NOW: now.toISOString() }),
          ...all,
        },
        stdio: ['pipe', 'pipe', 'pipe'],
      },
    );
    child.stdin.on('error', () => undefined);
    if (input !== undefined) child.stdin.end(input);
    return new Running(child, shim, folder, ports);
  }

  signal = (name: NodeJS.Signals) => void this.child.kill(name);

  /** Whatever became of the test, no tool goes on writing. */
  async stop(): Promise<void> {
    if (this.child.exitCode === null && this.child.signalCode === null) this.signal('SIGKILL');
    await this.done.catch(() => undefined);
  }

  private async finish(code: number | null): Promise<Result> {
    const records = (await readFile(join(this.folder, 'probe'), 'utf8'))
      .split('\n')
      .filter(Boolean)
      .map((line) => JSON.parse(line) as { maxRssMb?: number });
    await assertOwnRecords(join(this.folder, 'probe'), this.ports);
    if (await this.shim.refused()) throw new Error('The tool named a shared container');
    return { code, output: this.output, maxRssMb: records.at(-1)?.maxRssMb ?? 0 };
  }
}
