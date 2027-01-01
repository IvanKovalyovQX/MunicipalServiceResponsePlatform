import { spawn, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { createWriteStream } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { createServer, type AddressInfo } from 'node:net';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { until } from './containers.ts';
import type { DockerShim } from './docker-shim.ts';
import { assertOwnRecords, assertOwnTargets, SHARED_PORTS, type Env } from './targets.ts';

const at = (path: string) => fileURLToPath(new URL(`../../../../${path}`, import.meta.url));
const PROBE = pathToFileURL(fileURLToPath(new URL('probe.mjs', import.meta.url))).href;
const STOP_MS = 15_000;

/** The order of a start: each needs those before it. */
export const SERVICES = [
  'geo',
  'catalog',
  'identity',
  'media',
  'complaint',
  'analytics',
  'notification',
  'gateway',
] as const;
export type Service = (typeof SERVICES)[number];
/** The second process of `geo`, which prepares map updates. It has no address. */
export const IMPORT_PROCESS = 'src/import-main.ts';
const folderOf = (name: Service) =>
  at(name === 'gateway' ? 'services/api-gateway' : `services/${name}-service`);
export const portSetting = (name: Service) =>
  name === 'gateway' ? 'API_GATEWAY_PORT' : `${name.toUpperCase()}_SERVICE_PORT`;

export async function freePort(): Promise<number> {
  for (;;) {
    const server = createServer();
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address() as AddressInfo;
    await new Promise((resolve) => server.close(resolve));
    if (!SHARED_PORTS.includes(port)) return port;
  }
}

export interface Surroundings {
  /** Home, temporary folder, logs and records. In a folder that Docker can mount. */
  readonly folder: string;
  readonly shim: DockerShim;
  readonly dockerHost: string;
  readonly ports: ReadonlySet<number>;
  /** Names under which browsers reach this system over https. */
  readonly publicHosts?: readonly string[] | undefined;
  /** What `ps` shows for each program, so that others can find those of this system. */
  readonly title?: string | undefined;
}

/**
 * The processes of one system. They start from their source, never by a package script: those load
 * the `.env` of the repository and fill every missing setting from it.
 */
export class Processes {
  private readonly running = new Map<Service, ChildProcess[]>();
  private readonly all = new Set<ChildProcess>();

  constructor(
    readonly env: Env,
    private readonly around: Surroundings,
  ) {}

  private spawn(cwd: string, file: string, args: readonly string[], log: string, env: Env = {}) {
    const { folder, shim, dockerHost, ports, publicHosts, title } = this.around;
    const all = { ...this.env, ...env };
    assertOwnTargets(all, ports, publicHosts);
    const options = [...(title ? [`--title=${title}`] : []), '--import', 'tsx', '--import', PROBE];
    const child = spawn(process.execPath, [...options, file, ...args], {
      cwd,
      env: {
        ...{ PATH: `${shim.folder}:${process.env.PATH}`, DOCKER_HOST: dockerHost },
        ...{ HOME: join(folder, 'home'), TMPDIR: join(folder, 'tmp'), TSX_DISABLE_CACHE: '1' },
        ...{ BKTEST_PROBE: join(folder, 'probe') },
        ...all,
      },
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    this.all.add(child);
    child.on('close', () => this.all.delete(child));
    child.stdin.on('error', () => undefined);
    const output = createWriteStream(join(folder, `${log}.log`), { flags: 'a' });
    child.stdout.pipe(output, { end: false });
    child.stderr.pipe(output, { end: false });
    return child;
  }

  static async prepare(folder: string): Promise<void> {
    for (const name of ['home', 'tmp']) await mkdir(join(folder, name), { recursive: true });
    await writeFile(join(folder, 'probe'), '');
  }

  /** Runs a program of the repository to its end. */
  async command(path: string, args: readonly string[] = [], input = '', env: Env = {}) {
    const [, folder = ''] = /^((?:services|tools)\/[^/]+)\//.exec(path) ?? [];
    const child = this.spawn(at(folder), at(path), args, 'commands', env);
    let output = '';
    for (const stream of [child.stdout, child.stderr]) {
      stream.setEncoding('utf8').on('data', (text: string) => (output += text));
    }
    child.stdin.end(input);
    const [code] = (await once(child, 'close')) as [number | null];
    if (code !== 0) throw new Error(`${path} ended with ${code}: ${output}`);
    return output;
  }

  async start(name: Service, env: Env = {}): Promise<void> {
    const child = this.spawn(folderOf(name), join(folderOf(name), 'src/main.ts'), [], name, env);
    this.running.set(name, [child]);
    const url = `http://127.0.0.1:${this.env[portSetting(name)]}/health/ready`;
    await until(
      `${name} to be ready (${join(this.around.folder, `${name}.log`)})`,
      () => {
        if (child.exitCode !== null) throw new Error(`${name} ended with ${child.exitCode}`);
        return fetch(url).then(
          ({ ok }) => ok,
          () => false,
        );
      },
      60_000,
    );
    if (name !== 'geo') return;
    const own = { ...env, MAP_UPDATE_DIR: join(this.around.folder, 'map-updates') };
    const importing = join(folderOf('geo'), IMPORT_PROCESS);
    this.running.get('geo')?.push(this.spawn(folderOf('geo'), importing, [], 'geo-import', own));
  }

  async startAll(names: readonly Service[] = SERVICES, env: Env = {}): Promise<void> {
    for (const name of names) await this.start(name, env);
  }

  isRunning = (name: Service) => this.running.has(name);

  async stop(...names: readonly Service[]): Promise<void> {
    await Promise.all(
      names.map(async (name) => {
        const children = this.running.get(name) ?? [];
        this.running.delete(name);
        await Promise.all(children.map((child) => end(child, 'SIGTERM')));
      }),
    );
  }

  stopAll = () => this.stop(...this.running.keys());

  /** Every child that is still there, whatever became of the test. */
  async close(): Promise<void> {
    this.running.clear();
    await Promise.all([...this.all].map((child) => end(child, 'SIGKILL')));
  }

  /** Fails when a process has connected to a port that is not of this run. */
  async assertOwnConnections(): Promise<void> {
    const { folder, ports, shim } = this.around;
    await assertOwnRecords(join(folder, 'probe'), ports);
    if (await shim.refused()) throw new Error('A service named a shared container');
  }
}

export async function end(child: ChildProcess, signal: NodeJS.Signals): Promise<void> {
  if (child.exitCode !== null || child.signalCode !== null) return;
  const closed = once(child, 'close');
  child.kill(signal);
  const timer = setTimeout(() => child.kill('SIGKILL'), STOP_MS);
  await closed;
  clearTimeout(timer);
}
