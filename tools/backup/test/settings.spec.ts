import { execFile } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { PREFIX, startPostgres, type PostgresContainer } from './support/containers.ts';
import { withPool } from './support/data-d.ts';
import type { RunOptions } from './support/run.ts';
import { World } from './support/world.ts';

let world: World;
let second: PostgresContainer;
beforeAll(async () => {
  [world, second] = await Promise.all([
    World.create(),
    startPostgres(`${PREFIX}${randomBytes(4).toString('hex')}-second`),
  ]);
});
afterAll(() => Promise.all([world?.close(), second?.remove()]));

const KEY = randomBytes(32).toString('base64');
const SHORT = randomBytes(16).toString('base64');
const TOTP = randomBytes(32).toString('base64url');
type Row = [string, readonly string[], string, RunOptions, string[]];
const ALL = ['create', 'check', 'prune'];
const rows: Row[] = [
  ['(a) no BACKUP_KEY', ALL, 'BACKUP_KEY', { env: { BACKUP_KEY: undefined } }, []],
  ['(b) a key of 16 bytes', ALL, 'BACKUP_KEY', { env: { BACKUP_KEY: SHORT } }, [SHORT]],
  ['(c) BACKUP_KEY in .env', ALL, 'BACKUP_KEY', { envFile: `BACKUP_KEY=${KEY}\n` }, [KEY]],
  [
    ...(['(d) the 2FA key only in .env', ['check'], 'TOTP_ENCRYPTION_KEY'] as const),
    { env: { TOTP_ENCRYPTION_KEY: undefined }, envFile: `TOTP_ENCRYPTION_KEY=${TOTP}\n` },
    [TOTP],
  ],
  [
    ...(['(e) a retention of 0 days', ['prune'], 'BACKUP_RETENTION_DAYS'] as const),
    ...([{ env: { BACKUP_RETENTION_DAYS: '0' } }, []] as const),
  ] as unknown as Row,
];

test.each(
  rows.flatMap(([name, commands, ...rest]) => commands.map((it) => [name, it, ...rest] as const)),
)(
  'AC-05 D-6: exit 2, nothing created, env file unchanged: %s, %s',
  async (_, command, setting, options, secrets) => {
    const it = await world.case({ isEmpty: true });
    const running = await it.start(command, options);
    const { code, output } = await running.done;
    expect(output).toContain(setting);
    for (const value of secrets) expect(output).not.toContain(value);
    expect(code).toBe(2);
    expect(await readdir(it.folder)).toEqual([]);
    expect(await readFile(join(running.folder, 'env'), 'utf8')).toBe(options.envFile ?? '');
    expect(await running.shim.calls()).toEqual([]);
  },
);

test('AC-05 4.4: (f) a container of another server exits 2 and creates nothing', async () => {
  const it = await world.case();
  const env = { BACKUP_POSTGRES_CONTAINER: second.name };
  const unknown = await it.run('create', { env });
  expect(unknown.output).toContain('BACKUP_POSTGRES_CONTAINER');
  expect(unknown.code).toBe(2);
  // The same database name and user there: only the identity of the server differs.
  const name = new URL(it.data.urls.complaint).pathname.slice(1);
  await withPool(second.url('postgres'), (pool) => pool.query(`CREATE DATABASE ${name}`));
  const { code, output } = await it.run('create', { env });
  expect(output).toContain('name different servers');
  expect(code).toBe(2);
  expect(await readdir(it.folder)).toEqual([]);
  // With the right container the same settings work.
  expect((await it.run('create')).code).toBe(0);
});

test('AC-05 4.4: two addresses in each other’s place exit 2', async () => {
  const it = await world.case();
  const { GEO_DATABASE_URL, MEDIA_DATABASE_URL } = it.env;
  const { code, output } = await it.run('create', {
    env: { GEO_DATABASE_URL: MEDIA_DATABASE_URL, MEDIA_DATABASE_URL: GEO_DATABASE_URL },
  });
  expect(output).toContain('GEO_DATABASE_URL is not a migrated geo database');
  expect(code).toBe(2);
});

test('AC-05 4.1: the root script passes the exit code through', async () => {
  // A wrong parameter is refused before any setting is read, so nothing can be opened.
  const root = fileURLToPath(new URL('../../..', import.meta.url));
  const run = (script: string) =>
    new Promise<{ code: unknown; text: string }>((resolve) => {
      const args = ['--silent', script, '--no-such-parameter'];
      execFile('pnpm', args, { cwd: root }, (error, stdout, stderr) =>
        resolve({ code: error?.code ?? 0, text: stdout + stderr }),
      );
    });
  for (const script of ['backup:create', 'backup:check', 'backup:prune']) {
    const { code, text } = await run(script);
    expect(text).toContain('Usage: pnpm backup:create');
    expect(code, script).toBe(2);
  }
});
