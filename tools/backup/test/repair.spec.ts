import { spawnSync } from 'node:child_process';
import { chmod, mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { DATABASES, type Database } from '../src/domain/databases.ts';
import { databasesOf, rowsOf } from './support/compare.ts';
import { PREFIX } from './support/containers.ts';
import { DataD, type Urls, withPool } from './support/data-d.ts';
import { filesOf, findIn } from './support/needles.ts';
import { addF, buildFacts } from './support/statistics.ts';
import { Case, World } from './support/world.ts';

const REPOSITORY = fileURLToPath(new URL('../../..', import.meta.url));
/** The repair needs none of these. The first two would lead it to the shared containers. */
const NOT_COPIED = ['.env', '.git', '.cache', '.turbo', '.playwright-mcp', 'reviews'];
const REPAIR = 'ANALYTICS_DATABASE_URL: the analytics database is missing or damaged';

let world: World;
/** Its databases have the names of a real installation, because `pnpm infra:up` knows only those. */
let it: Case;
let tree: string;
let bin: string;

const byName = <T>(value: (name: Database) => T) =>
  Object.fromEntries(DATABASES.map((name) => [name, value(name)])) as Record<Database, T>;

/** A copy of the working tree, as an operator has it. Its env file holds only this run. */
async function copyTree(urls: Urls): Promise<void> {
  tree = join(world.folder, 'tree');
  await mkdir(tree);
  const names = (await readdir(REPOSITORY)).filter((name) => !NOT_COPIED.includes(name));
  const paths = names.map((name) => join(REPOSITORY, name));
  // Copies of APFS share their blocks, so this needs almost no space.
  const copied = spawnSync('cp', ['-cR', ...paths, tree], { encoding: 'utf8' });
  expect(copied.status, copied.stderr).toBe(0);
  const lines = DATABASES.map((name) => `${name.toUpperCase()}_DATABASE_URL=${urls[name]}\n`);
  await writeFile(join(tree, '.env'), lines.join(''));
  // It would complete the env file with the addresses of the development stack.
  await writeFile(join(tree, 'scripts/ensure-env.mjs'), '');
}

/**
 * A `docker` for the printed commands: the container of this run only. Starting the compose project
 * and building images are left out. Every other call fails.
 */
async function makeDocker(): Promise<void> {
  bin = join(world.folder, 'bin');
  await mkdir(bin);
  const real = spawnSync('which', ['docker'], { encoding: 'utf8' }).stdout.trim();
  const own = world.postgres.name;
  await writeFile(
    join(bin, 'docker'),
    [
      '#!/bin/sh',
      `printf '%s\\n' "$*" >> '${bin}/calls'`,
      `if [ "$1 $2" = "exec ${own}" ]; then exec '${real}' "$@"; fi`,
      'if [ "$1" = build ]; then exit 0; fi',
      'if [ "$1" = compose ]; then',
      '  case " $* " in',
      '    *" up "*) exit 0;;',
      '    *" exec -T postgres "*)',
      '      while [ "$1" != postgres ]; do shift; done; shift',
      `      exec '${real}' exec -i '${own}' "$@";;`,
      '  esac',
      'fi',
      `printf '%s\\n' "$*" >> '${bin}/refused'; exit 97`,
    ].join('\n'),
  );
  await chmod(join(bin, 'docker'), 0o755);
  await writeFile(join(bin, 'refused'), '');
}

beforeAll(async () => {
  world = await World.create({ hasBroker: false });
  const source = await world.case();
  await addF(source);
  await buildFacts(source);
  await source.data.sql(
    'identity',
    `UPDATE citizen SET deleted_at = now(), email = NULL, locale = NULL, created_at = NULL`,
  );
  const urls = byName((name) => world.postgres.url(name));
  for (const name of DATABASES) {
    const template = new URL(source.data.urls[name]).pathname.slice(1);
    await world.administer(`CREATE DATABASE ${name} TEMPLATE ${template}`);
    for (const suffix of ['test', 'api']) {
      await world.administer(`CREATE DATABASE ${name}_${suffix}`);
    }
  }
  it = new Case(world, source.root, new DataD(urls, source.data.s3, source.data.buckets));
  await copyTree(urls);
  await makeDocker();
}, 240_000);
afterAll(() => world?.close());

/** Of every database but `analytics`. */
const others = async () => {
  const rows = {} as Record<string, unknown>;
  for (const name of DATABASES.filter((it) => it !== 'analytics')) {
    rows[name] = await rowsOf(it.data.urls[name]);
  }
  return rows;
};
const databases = () => databasesOf(world.postgres.url('postgres'));

/** Runs the printed lines as a person does: copied as they are, in the repository. */
function follow(output: string): void {
  const lines = output
    .slice(output.indexOf(REPAIR))
    .split('\n')
    .filter((line) => line.startsWith('  '))
    .map((line) => line.trim());
  expect(world.postgres.name.startsWith(PREFIX)).toBe(true);
  expect(lines).toEqual([
    `docker exec ${world.postgres.name} sh -c 'dropdb -U "$POSTGRES_USER" --if-exists --force analytics'`,
    'pnpm infra:up',
    'pnpm --filter analytics-service db:migrate',
  ]);
  const { HOME, TMPDIR } = process.env;
  const env = { HOME, TMPDIR, PATH: `${bin}:${process.env.PATH}` };
  for (const line of lines) {
    const done = spawnSync('sh', ['-c', line], { cwd: tree, env, encoding: 'utf8' });
    expect(done.status, `${line}: ${done.stdout}${done.stderr}`).toBe(0);
  }
}

const damages: [string, () => Promise<unknown>][] = [
  ['(a) there is no database', () => world.administer('DROP DATABASE analytics')],
  ['(b) a table is gone', () => it.data.sql('analytics', 'DROP TABLE complaint_fact CASCADE')],
  [
    'no migration is recorded',
    () => it.data.sql('analytics', 'DELETE FROM drizzle.__drizzle_migrations'),
  ],
  [
    'the list of migrations is gone',
    () => it.data.sql('analytics', 'DROP TABLE drizzle.__drizzle_migrations'),
  ],
];
test.each(damages)(
  'AC-02 B-5: the three printed commands repair the statistics when %s',
  async (what, damage) => {
    await damage();
    const files = await filesOf(it.folder);
    const refused = await it.run('create');
    expect(refused.output).toContain(`${REPAIR}, so nothing was saved.`);
    expect(refused.code).toBe(2);
    expect(findIn('the output', refused.output, world.needles)).toEqual([]);
    const written = (await filesOf(it.folder)).filter((path) => !files.includes(path));
    // The folder itself may be marked as ours. No set and no stored file.
    expect(written.filter((path) => /\/(sets|files)\//.test(path))).toEqual([]);

    // Something still uses the damaged database, as a running service does.
    const client = new pg.Client({ connectionString: it.data.urls.analytics });
    client.on('error', () => undefined);
    const hasDatabase = !what.startsWith('(a)');
    if (hasDatabase) await client.connect();
    const before = await others();
    const names = (await databases()).filter((name) => name !== 'analytics');
    follow(refused.output);
    expect(await others()).toEqual(before);
    expect((await databases()).filter((name) => name !== 'analytics')).toEqual(names);
    expect(await readFile(join(bin, 'refused'), 'utf8')).toBe('');

    const saved = await it.run('create');
    expect(saved.output).toContain('Databases 7,');
    expect(saved.code, saved.output).toBe(0);
    const { deletedAccounts, databases: entries } = await it.manifest();
    expect(deletedAccounts.count).toBe(1);
    expect(entries.analytics?.rows['public.complaint_fact']).toBe(0);
  },
);

test('B-5: the repair never names a database that holds something else', async () => {
  const { complaint, analytics } = it.data.urls;
  const named = (name: string) => {
    const url = new URL(analytics);
    url.pathname = `/${name}`;
    return url.href;
  };
  await world.administer('CREATE DATABASE stranger');
  const wrong: [string, string][] = [
    [complaint, 'Two of the seven databases have the same name'],
    [named('compl%61int'), 'ANALYTICS_DATABASE_URL is not an address of the expected kind'],
    [named('complaint_old'), 'ANALYTICS_DATABASE_URL is not a migrated analytics database'],
  ];
  await world.administer('CREATE DATABASE complaint_old TEMPLATE complaint');
  for (const [url, wanted] of wrong) {
    const { code, output } = await it.run('create', { env: { ANALYTICS_DATABASE_URL: url } });
    expect(output).toContain(wanted);
    expect(output).not.toContain('dropdb');
    expect(code).toBe(2);
  }
  // A database without any table is still one to repair, and one with a strange table is not.
  const empty = await it.run('create', { env: { ANALYTICS_DATABASE_URL: named('stranger') } });
  expect(empty.output).toContain('--force stranger');
  await withPool(named('stranger'), (pool) => pool.query('CREATE TABLE notes (id int)'));
  const used = await it.run('create', { env: { ANALYTICS_DATABASE_URL: named('stranger') } });
  expect(used.output).not.toContain('dropdb');
  expect(used.code).toBe(2);
});

test('AC-02 B-5: a dump of the statistics that fails ends with 1, leaves no set and names the repair', async () => {
  const sets = await it.sets();
  const files = await it.storedFiles();
  const stderr = 'pg_dump: error: could not open file "base/1/2": canary-text';
  const rule = { match: '--dbname=analytics', action: 'fail' as const, stderr };
  const { code, output } = await it.run('create', { rules: [rule] });
  expect(output).toContain('Failed: saving the database analytics: exit code 1');
  expect(output).toContain(`${REPAIR}, so nothing was saved.`);
  expect(output).toContain('  pnpm --filter analytics-service db:migrate');
  expect(findIn('the output', output, world.needles)).toEqual([]);
  expect(code).toBe(1);
  expect(await it.sets()).toEqual(sets);
  expect(await it.storedFiles()).toEqual(files);
});

test('B-5: a later failure names no repair when the statistics share their database', async () => {
  const [stderr, action] = ['pg_dump: error: canary-text', 'fail' as const];
  const rules = [{ match: '--dbname=analytics', action, stderr }];
  await it.data.sql('analytics', 'CREATE TABLE notes (id int)');
  try {
    const dump = await it.run('create', { rules });
    expect(dump.output).toContain('Failed: saving the database analytics: exit code 1');
    expect(dump.output).not.toContain('dropdb');
    expect(dump.code).toBe(1);
    await it.data.sql(
      'analytics',
      'ALTER TABLE drizzle.__drizzle_migrations RENAME TO kept_migrations',
    );
    const count = await it.run('create');
    expect(count.output).toContain('Failed: counting the rows of analytics');
    expect(count.output).not.toContain('dropdb');
    expect(count.code).toBe(1);
  } finally {
    await it.data.sql(
      'analytics',
      'ALTER TABLE IF EXISTS drizzle.kept_migrations RENAME TO __drizzle_migrations',
    );
    await it.data.sql('analytics', 'DROP TABLE notes');
  }
  // Without the strange table the same failure names it.
  expect((await it.run('create', { rules })).output).toContain('--force analytics');
});

test.each([
  ['no connection is free', 'FATAL: sorry, too many clients already', 'no free connection'],
  ['a table is locked', 'ERROR: canceling statement due to lock timeout', 'was locked'],
  ['the disk is full', 'ERROR: No space left on device', 'no space left'],
])('B-5: %s, so the statistics are not called damaged', async (_, stderr, wanted) => {
  const rule = { match: '--dbname=analytics', action: 'fail' as const, stderr };
  const { code, output } = await it.run('create', { rules: [rule] });
  expect(output).toContain(wanted);
  expect(output).not.toContain('missing or damaged');
  expect(code).toBe(1);
});
