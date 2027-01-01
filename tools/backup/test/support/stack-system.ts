/* `test:stack` with the whole platform: `up --system`, `start`, `stop` and `down`. */
import { spawn } from 'node:child_process';
import { existsSync, openSync } from 'node:fs';
import { cp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { isAbsolute, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';
import { docker, PREFIX, until } from './containers.ts';
import { hostOfDocker } from './run.ts';
import { CITY, Scenario } from './scenario.ts';
import { folderNameOf, serviceFoldersIn, servicesOf } from './service-list.ts';
import { IMPORT_PROCESS, portSetting } from './services.ts';
import { tellStory } from './story.ts';
import { SystemWorld, type Side } from './system.ts';
import type { Env } from './targets.ts';

export interface SystemOptions {
  readonly variant: string;
  readonly olderDays?: number | undefined;
  /** The folder of another stack. Its backups are taken, and no platform is built. */
  readonly from?: string | undefined;
}
interface Keys {
  readonly BACKUP_KEY: string;
  readonly TOTP_ENCRYPTION_KEY: string;
}

export const lines = (all: Env, before = '') =>
  Object.entries(all)
    .map(([key, value]) => `${before}${key}=${value}\n`)
    .join('');

const OWN = (name: string) => ({ id: name, isKept: true });

/** The web applications have fixed ports, so only one system at a time can use them. */
const WEB: Env = {
  CITIZEN_WEB_URL: 'http://localhost:5173',
  SERVICE_PORTAL_URL: 'http://localhost:5174',
  ADMIN_PANEL_URL: 'http://localhost:5175',
  ALLOWED_ORIGINS: 'http://localhost:5173,http://localhost:5174',
  VITE_SERVICE_PORTAL_URL: 'http://localhost:5174',
  VITE_DEFAULT_CITY_ID: CITY,
};

export async function upSystem(name: string, folder: string, options: SystemOptions) {
  try {
    if (options.from) await takeBackups(name, folder, options.from);
    else await buildPlatform(name, folder, options);
  } catch (error) {
    await downSystem(name);
    throw error;
  }
}

async function buildPlatform(name: string, folder: string, { variant, olderDays }: SystemOptions) {
  const it = await Scenario.build({}, OWN(name));
  try {
    await fillAndSave(it, name, folder, { variant, olderDays });
  } catch (error) {
    // Services and the scanner are not known by the name of this system yet.
    await it.close();
    throw error;
  }
}

async function fillAndSave(
  it: Scenario,
  name: string,
  folder: string,
  { variant, olderDays }: SystemOptions,
) {
  const story = await tellStory(it, { hasLosses: variant === 'losses', olderDays });
  await it.loseSource();
  const target = await it.target('dst');
  await cp(it.backups, join(folder, 'backups'), { recursive: true });
  await writeFile(join(folder, 'people.md'), story.text, { mode: 0o600 });
  await writeSettings(name, folder, it.world, target, {
    BACKUP_KEY: it.backupKey,
    TOTP_ENCRYPTION_KEY: it.totp.key,
  });
}

async function takeBackups(name: string, folder: string, from: string) {
  const text = (await readFile(join(from, 'keys.sh'), 'utf8')).replaceAll('export ', '');
  const keys = parseEnv(text) as unknown as Keys;
  await cp(join(from, 'backups'), join(folder, 'backups'), { recursive: true });
  const world = await SystemWorld.create(OWN(name));
  const target = await world.side('dst', { key: keys.TOTP_ENCRYPTION_KEY, id: '1' });
  await writeSettings(name, folder, world, target, keys);
}

async function writeSettings(
  name: string,
  folder: string,
  { parts }: SystemWorld,
  { env }: Side,
  keys: Keys,
) {
  const settings: Env = {
    ...{ ...env, ...WEB, COMPOSE_PROJECT_NAME: `${PREFIX}${name}` },
    VITE_API_PROXY_TARGET: `http://localhost:${env.API_GATEWAY_PORT}`,
    ...{ BACKUP_DIR: join(folder, 'backups'), BACKUP_CHECK_MEMORY_MB: '1024' },
    BACKUP_POSTGRES_CONTAINER: parts.postgres.name,
  };
  await writeFile(join(folder, '.env'), lines(settings), { mode: 0o600 });
  await writeFile(join(folder, 'keys.sh'), lines({ ...keys }, 'export '), { mode: 0o600 });
  const [scanner = ''] = (
    await docker('ps', '-q', '--filter', `publish=${parts.scanner.port}`)
  ).split('\n');
  await docker('rename', scanner, `${PREFIX}${name}-clamav`);
  parts.minio.s3.destroy();
  console.log(
    `Ready. Read the files in ${folder}. Emails: http://127.0.0.1:${parts.mail.httpPort}`,
  );
}

const pidsOf = (folder: string) => join(folder, 'pids');

const THIS_COPY = fileURLToPath(new URL('../../../..', import.meta.url));

/** The back-end services of one copy of the repository, with the settings in the folder. */
export async function startServices(name: string, folder: string, code = THIS_COPY): Promise<void> {
  const folders = isAbsolute(code) ? await serviceFoldersIn(code) : [];
  if (folders.length === 0) {
    throw new Error('--code has to be the absolute folder of a copy of the repository');
  }
  const { present, missing } = servicesOf(folders, relative(THIS_COPY, code) === '');
  const env = parseEnv(await readFile(join(folder, '.env'), 'utf8'));
  if (env.BACKUP_POSTGRES_CONTAINER !== `${PREFIX}${name}-pg`) {
    throw new Error('The folder belongs to another system');
  }
  await stopServices(folder);
  for (const it of ['logs', 'home', 'tmp']) await mkdir(join(folder, it), { recursive: true });
  const pids: number[] = [];
  for (const service of present) {
    const cwd = join(code, 'services', folderNameOf(service));
    const dockerHost = await hostOfDocker();
    const run = async (file: string, name: string) => {
      const log = openSync(join(folder, 'logs', `${name}.log`), 'a');
      const child = spawn(process.execPath, ['--import', 'tsx', file], {
        ...{ cwd, detached: true, stdio: ['ignore', log, log] },
        env: {
          ...{ PATH: process.env.PATH, DOCKER_HOST: dockerHost },
          ...{ HOME: join(folder, 'home'), TMPDIR: join(folder, 'tmp') },
          ...{ ...env, MAP_UPDATE_DIR: join(folder, 'map-updates') },
        },
      });
      child.unref();
      pids.push(child.pid ?? 0);
      await writeFile(pidsOf(folder), pids.join('\n'));
    };
    await run('src/main.ts', service);
    const url = `http://127.0.0.1:${env[portSetting(service)]}/health/ready`;
    const isReady = () =>
      fetch(url).then(
        ({ ok }) => ok,
        () => false,
      );
    await until(`${service} to be ready`, isReady, 60_000);
    // Older copies do not have it.
    if (service === 'geo' && existsSync(join(cwd, IMPORT_PROCESS))) {
      await run(IMPORT_PROCESS, 'geo-import');
    }
  }
  if (missing.length > 0) console.log(`Not in this copy: ${missing.map(folderNameOf).join(', ')}`);
  console.log(`Running from ${code}. API: http://127.0.0.1:${env.API_GATEWAY_PORT}/api/v1`);
}

/** Only processes that `start` has written down, and that are still those. */
export async function stopServices(folder: string): Promise<void> {
  const text = await readFile(pidsOf(folder), 'utf8').catch(() => '');
  for (const pid of text.split('\n').filter(Boolean).map(Number)) {
    if (!(await isService(pid))) continue;
    process.kill(pid, 'SIGTERM');
    await until(`process ${pid} to end`, async () => !(await isService(pid)), 20_000);
  }
  await writeFile(pidsOf(folder), '').catch(() => undefined);
}
async function isService(pid: number): Promise<boolean> {
  const child = spawn('ps', ['-o', 'command=', '-p', String(pid)]);
  let output = '';
  for await (const part of child.stdout) output += String(part);
  return /--import tsx src\/(import-)?main\.ts/.test(output);
}

/** Only the containers and volumes of this name. The folder stays. */
export async function downSystem(name: string): Promise<void> {
  for (const part of ['pg', 's3', 'mq', 'redis', 'mail', 'clamav']) {
    await docker('rm', '-f', '-v', `${PREFIX}${name}-${part}`).catch(() => undefined);
  }
  for (const part of ['postgres', 'minio']) {
    await docker('volume', 'rm', '-f', `${PREFIX}${name}_${part}`).catch(() => undefined);
  }
}
