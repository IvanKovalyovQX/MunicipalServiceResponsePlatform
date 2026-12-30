import { randomUUID } from 'node:crypto';
import { cp, truncate } from 'node:fs/promises';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { knownMigrations } from '../src/adapters/migrations.ts';
import { DATABASES, type Database } from '../src/domain/databases.ts';
import { allRows, objectsOf } from './support/compare.ts';
import { MIGRATE, type DataD } from './support/data-d.ts';
import { checkedSet } from './support/restored.ts';
import type { Result } from './support/run.ts';
import { buildFacts } from './support/statistics.ts';
import { World, type Case, type Target } from './support/world.ts';

/** Takes back the newest migration, so that a database is really one behind the code. */
const BEHIND: Partial<Record<Database, string>> = {
  complaint: 'DROP INDEX complaint_category',
  identity: 'ALTER TABLE staff DROP COLUMN revision',
  media: 'ALTER TABLE media DROP COLUMN last_claimed_at; DROP TABLE erased_owner',
  notification: 'DROP TABLE complaint_delivery, complaint_notice',
};
const T = new Date('2026-12-20T08:09:10.123Z');
const C = randomUUID();

let world: World;
let source: Case;
let target: Target;
let [older, newer, broken] = ['', '', ''];
let result: Result;
let known: Record<Database, string[]>;
let resident: string;
const applied = async (data: DataD, name: Database) =>
  (
    (await data.sql(name, 'SELECT hash FROM drizzle.__drizzle_migrations ORDER BY id')) as {
      hash: string;
    }[]
  ).map(({ hash }) => hash);

beforeAll(async () => {
  world = await World.create({ hasBroker: true });
  source = await world.case();
  known = await knownMigrations();
  const { data } = source;
  for (const [name, change] of Object.entries(BEHIND) as [Database, string][]) {
    await data.sql(name, change);
    await data.sql(
      name,
      'DELETE FROM drizzle.__drizzle_migrations WHERE id = (SELECT max(id) FROM drizzle.__drizzle_migrations)',
    );
    expect(await applied(data, name)).toEqual(known[name].slice(0, -1));
  }
  [{ id: resident }] = (await data.sql('identity', 'SELECT id FROM citizen')) as [{ id: string }];
  await data.sql(
    'complaint',
    `INSERT INTO complaint_subscriber (complaint_id, citizen_id, created_at) VALUES ($1, $2, now())`,
    [world.d.closed, resident],
  );
  older = await checkedSet(source);

  for (const name of DATABASES) await MIGRATE[name](data.urls[name]);
  await data.sql(
    'identity',
    `UPDATE citizen SET deleted_at = $2, email = NULL, locale = NULL, created_at = NULL WHERE id = $1`,
    [resident, T],
  );
  await data.sql('identity', 'INSERT INTO citizen (id, deleted_at) VALUES ($1, $2)', [C, T]);
  expect((await source.run('create')).code).toBe(0);
  newer = (await source.sets()).at(-1) ?? '';
  // The newest of all cannot be read.
  broken = '20991231T000000Z';
  const sets = join(source.folder, 'sets');
  await cp(join(sets, newer), join(sets, broken), { recursive: true });
  await truncate(join(sets, broken, 'manifest.enc'), 100);

  target = await world.target(source);
  result = await target.restore(older);
}, 240_000);
afterAll(() => world?.close());

test('AC-04 P-8: (b) the output names where the list comes from, before it asks', () => {
  const { code, output } = result;
  expect(code, output).toBe(0);
  const [before = '', after = ''] = output.split('Type the name');
  expect(before).toContain(`Deleted accounts are taken from ${newer}`);
  expect(before).toContain(`WARNING: ${broken} cannot be read`);
  expect(before).toContain('WARNING: there is a newer backup');
  expect(after).toContain(
    'Deleted accounts: 2 on the list, 1 erased again, 1 unknown to this backup',
  );
  for (const id of [resident, C]) expect(output).not.toContain(id);
});

test('AC-04 PRV-07 P-11: (b) both accounts are saved as deleted at their own time, with nothing else', async () => {
  const rows = await target.data.sql(
    'identity',
    'SELECT to_jsonb(c) - $1::text AS row, deleted_at FROM citizen c ORDER BY id = $2',
    ['deleted_at', C],
  );
  const empty = {
    email: null,
    locale: null,
    created_at: null,
    password_hash: null,
    email_verified_at: null,
  };
  expect(rows).toEqual([
    { row: { id: resident, ...empty }, deleted_at: T },
    { row: { id: C, ...empty }, deleted_at: T },
  ]);
  const events = await target.data.sql(
    'identity',
    `SELECT payload ->> 'citizenId' AS id, published_at FROM outbox WHERE type = 'citizen.deleted.v1' ORDER BY 1`,
  );
  expect(events).toHaveLength(2);
  expect(events).toEqual([resident, C].sort().map((id) => ({ id, published_at: null })));
});

test('AC-04 D-14: (b) every database has the migrations of the code', async () => {
  for (const name of DATABASES) expect(await applied(target.data, name), name).toEqual(known[name]);
});

const verify = () => target.run(['verify', '--set', older]);

test('AC-04 PRV-07: verify says "Not finished" before the services have started, and changes nothing', async () => {
  const state = async () => [
    await allRows(target.data.urls),
    await objectsOf(world.minio.s3, target.data.buckets.media),
  ];
  const before = await state();
  const { code, output } = await verify();
  expect(output).toContain(
    'Not finished: 1 accounts still linked, 0 files still processing, the statistics are still being built. Start the services and run this again in a few minutes',
  );
  expect(output).not.toContain(resident);
  expect(code).toBe(1);
  expect(await state()).toEqual(before);
});

const places: [string, Database, string][] = [
  [
    'the author of a complaint',
    'complaint',
    'UPDATE complaint SET author_id = NULL WHERE author_id = $1',
  ],
  ['a subscriber', 'complaint', 'DELETE FROM complaint_subscriber WHERE citizen_id = $1'],
  ['the owner of a file', 'media', 'UPDATE media SET owner_id = NULL WHERE owner_id = $1'],
];
test('AC-04 PRV-07: verify counts an account until the last place has forgotten it', async () => {
  await buildFacts(target);
  for (const [place, database, forget] of places) {
    const { code, output } = await verify();
    expect(output, place).toContain('Not finished: 1 accounts');
    expect(code).toBe(1);
    await target.data.sql(database, forget, [resident]);
  }
  const { code, output } = await verify();
  expect(output).toContain(
    'Verified: 2 deleted accounts are unlinked, no file hangs, the statistics agree with 2 complaints',
  );
  expect(code).toBe(0);
});

test('AC-06: verify names a file that hangs, with its complaint', async () => {
  const { report, open } = world.d;
  const set = (status: string) =>
    target.data.sql('complaint', 'UPDATE complaint_media SET status = $2 WHERE media_id = $1', [
      report,
      status,
    ]);
  await set('PROCESSING');
  const { code, output } = await verify();
  expect(output).toContain('Not finished: 0 accounts still linked, 1 files still processing');
  expect(output).toContain(`file ${report} of complaint ${open}`);
  expect(code).toBe(1);
  await set('READY');
  expect((await verify()).code).toBe(0);
});

test('AC-04 P-11: a backup of the restored system still knows both deletions', async () => {
  // Without the damaged copy, whose name lies in the future.
  const own = await target.copy();
  const env = { BACKUP_DIR: join(own.root, 'backups') };
  const { code, output } = await target.run('create', { env });
  expect(code, output).toBe(0);
  const made = (await own.sets()).filter((name) => name !== broken).at(-1) ?? '';
  expect([older, newer]).not.toContain(made);
  const list = spawnSync(
    ...([
      'docker',
      ['exec', '-i', world.postgres.id, 'pg_restore', '-f', '-', '--data-only', '--table=citizen'],
    ] as const),
    { input: await own.dump('identity', made), encoding: 'utf8' },
  );
  for (const id of [resident, C]) expect(list.stdout).toContain(id);
});

test('AC-04 PRV-07 D-11: a newest backup of a system that had lost its accounts brings nobody back', async () => {
  // What an operator does first after a loss, or what a daily backup does without knowing.
  await source.data.sql('identity', 'TRUNCATE citizen CASCADE');
  const { code: made, output: making } = await source.run('create');
  expect(made, making).toBe(0);
  const damaged = (await source.sets()).filter((name) => name !== broken).at(-1) ?? '';
  expect(damaged > newer).toBe(true);
  expect((await source.manifest(damaged)).databases.identity.rows['public.citizen']).toBe(0);

  const other = await world.target(source);
  const { code, output } = await other.restore(older);
  expect(code, output).toBe(0);
  const count = (await source.sets()).filter((name) => name !== broken).length - 1;
  expect(output).toContain(`Deleted accounts are taken from ${damaged} and ${count} older backups`);
  expect(output).toContain(
    'Deleted accounts: 2 on the list, 1 erased again, 1 unknown to this backup',
  );
  const rows = await other.data.sql('identity', 'SELECT id, email, deleted_at FROM citizen');
  expect(rows).toHaveLength(2);
  for (const id of [resident, C]) {
    expect(rows).toContainEqual({ id, email: null, deleted_at: T });
  }
  // The proof after the start looks for the same accounts.
  const proof = await other.run(['verify', '--set', older]);
  expect(proof.output).toContain('Not finished: 1 accounts still linked');
  expect(proof.code).toBe(1);
}, 120_000);
