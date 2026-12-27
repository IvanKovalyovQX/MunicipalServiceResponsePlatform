import { spawn, type ChildProcess } from 'node:child_process';
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { docker, PREFIX } from './containers.ts';
import { DockerShim, type Rule } from './docker-shim.ts';

const here = (name: string) => fileURLToPath(new URL(name, import.meta.url));
const PACKAGE = here('../..');
const SHARED_PORTS = ['5432', '9000'];

export type Env = Readonly<Record<string, string | undefined>>;
export interface RunOptions {
  /** Added to the settings of the case. `undefined` takes one away. */
  readonly env?: Env;
  readonly envFile?: string;
  readonly now?: Date;
  readonly rules?: readonly Rule[];
}
export interface Result {
  readonly code: number | null;
  readonly output: string;
  readonly maxRssMb: number;
}

/** Refuses anything that could reach the shared development containers. */
export function assertOwnTargets(env: Env): void {
  const container = env.BACKUP_POSTGRES_CONTAINER;
  if (container !== undefined && !container.startsWith(PREFIX)) {
    throw new Error('Refusing to use a container that is not of these tests');
  }
  for (const [name, value] of Object.entries(env)) {
    if (value === undefined || !/(_DATABASE_URL|^S3_ENDPOINT)$/.test(name)) continue;
    if (!URL.canParse(value)) continue;
    const { hostname, port } = new URL(value);
    if (hostname !== '127.0.0.1' || port === '' || SHARED_PORTS.includes(port)) {
      throw new Error(`Refusing to use the address in ${name}`);
    }
  }
}

let dockerHost: Promise<string> | undefined;
const hostOfDocker = () =>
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
    { env, envFile = '', now, rules = [] }: RunOptions = {},
  ): Promise<Running> {
    const all = { ...settings, ...env };
    assertOwnTargets(all);
    const folder = await mkdtemp(join(root, 'run-'));
    for (const name of ['home', 'tmp']) await mkdir(join(folder, name));
    await writeFile(join(folder, 'env'), envFile);
    await writeFile(join(folder, 'probe'), '');
    const shim = await DockerShim.create(join(folder, 'bin'), rules);
    const child = spawn(
      process.execPath,
      [
        '--import',
        'tsx',
        '--import',
        pathToFileURL(here('probe.mjs')).href,
        here('launcher.ts'),
        ...args,
      ],
      {
        cwd: PACKAGE,
        env: {
          ...{ PATH: `${shim.folder}:${process.env.PATH}`, DOCKER_HOST: await hostOfDocker() },
          ...{ HOME: join(folder, 'home'), TMPDIR: join(folder, 'tmp'), TSX_DISABLE_CACHE: '1' },
          ...{ BKTEST_PROBE: join(folder, 'probe'), BKTEST_ENV_FILE: join(folder, 'env') },
          ...(now && { BKTEST_NOW: now.toISOString() }),
          ...all,
        },
        stdio: ['ignore', 'pipe', 'pipe'],
      },
    );
    return new Running(child, shim, folder, ports);
  }

  signal = (name: NodeJS.Signals) => void this.child.kill(name);

  private async finish(code: number | null): Promise<Result> {
    const records = (await readFile(join(this.folder, 'probe'), 'utf8'))
      .split('\n')
      .filter(Boolean)
      .map(
        (line) =>
          JSON.parse(line) as { connect?: { host?: string; port?: unknown }; maxRssMb?: number },
      );
    for (const { connect } of records) {
      if (connect && !(connect.host === '127.0.0.1' && this.ports.has(Number(connect.port)))) {
        throw new Error(`The tool connected to ${connect.host}:${String(connect.port)}`);
      }
    }
    if (await this.shim.refused()) throw new Error('The tool named a shared container');
    return { code, output: this.output, maxRssMb: records.at(-1)?.maxRssMb ?? 0 };
  }
}
