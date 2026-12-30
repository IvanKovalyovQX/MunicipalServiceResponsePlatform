import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { CreateBucketCommand, PutBucketPolicyCommand } from '@aws-sdk/client-s3';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { knownMigrations } from '../src/adapters/migrations.ts';
import { publicReadPolicy } from '../src/domain/content-types.ts';
import { DATABASES } from '../src/domain/databases.ts';
import { allRows, bytesOnly, databasesOf, objectsOf, treeOf } from './support/compare.ts';
import { allPassBut, verdicts } from './support/lines.ts';
import { buildFacts, factsIn, NO_FACTS } from './support/statistics.ts';
import { World, type Case, type Target } from './support/world.ts';
import type { Result } from './support/run.ts';

let world: World;
let source: Case;
let target: Target;
let set: string;
let result: Result;
let folderBefore: string[];
/** A video beside the photos of "D". */
async function addVideo(it: Case): Promise<string> {
  const id = await it.data.addPhoto();
  await it.data.sql('media', `UPDATE media SET kind = 'VIDEO' WHERE id = $1`, [id]);
  return id;
}
let video: string;

beforeAll(async () => {
  world = await World.create({ hasBroker: true });
  source = await world.case();
  video = await addVideo(source);
  // A complaint number as in the criteria.
  await source.data.sql('complaint', `SELECT setval('complaint_number', 100007)`);
  await buildFacts(source);
  await source.data.sql(
    'analytics',
    'INSERT INTO processed_event (event_id, processed_at) VALUES (gen_random_uuid(), now())',
  );
  expect((await source.run('create')).code).toBe(0);
  expect((await source.run('check')).code).toBe(0);
  [set = ''] = await source.sets();
  target = await world.target(source);
  folderBefore = await treeOf(source.folder);
  result = await target.restore(set);
});
afterAll(() => world?.close());

test('AC-01 D-07: the output names the target and what is lost before it asks, then the duration and the next steps', async () => {
  const { code, output } = result;
  expect(code, output).toBe(0);
  const [before = '', after = ''] = output.split('Type the name of the backup');
  const { takenAt } = (await source.manifest(set)).databases.complaint;
  const time = `${takenAt.slice(0, 19).replace('T', ' ')} UTC`;
  for (const part of [
    `container ${world.postgres.name}`,
    `databases ${DATABASES.map((name) => `${target.name}_${name}`).join(', ')}`,
    `Storage: 127.0.0.1:${world.minio.port}, buckets ${target.name}-media`,
    `Backup: ${set}, data time ${time}`,
    `Everything after ${time} will be lost`,
    `Deleted accounts are taken from ${set}`,
  ]) {
    expect(before).toContain(part);
  }
  expect(before).not.toContain('WARNING');
  expect(after).toMatch(/is restored in \d+ s\. Data time/);
  for (const part of ['pnpm dev', `pnpm backup:verify --set ${set}`, 'pnpm backup:create']) {
    expect(after).toContain(part);
  }
  // Here each database is named on its own instead.
  expect(verdicts(output)).toEqual({ ...allPassBut({ Databases: 'PASS' }), Databases: undefined });
  for (const name of DATABASES) expect(output).toContain(`Restored ${name}`);
});

test('AC-01 invariant 7: every row is as it was saved, but for what a restore has to change', async () => {
  const [want, have] = [await allRows(source.data.urls), await allRows(target.data.urls)];
  // The bulk of the imported map is not saved (9a), and events are marked for sending.
  for (const rows of [want, have]) {
    rows.geo['osm_import.object'] = [];
    for (const name of ['complaint', 'media', 'identity'] as const) {
      rows[name]['public.outbox'] = (rows[name]['public.outbox'] ?? []).map((row) => ({
        ...(row as object),
        published_at: null,
      }));
    }
  }
  // The facts are built again from the restored complaints.
  expect(await factsIn(source.data.sql)).toMatchObject({
    ...{ closings: 1, events: 1, isComplete: true, isRead: true },
  });
  expect(await factsIn(target.data.sql)).toEqual(NO_FACTS);
  for (const table of ['complaint_fact', 'complaint_closing', 'processed_event']) {
    want.analytics[`public.${table}`] = [];
  }
  want.analytics['public.history_state'] = (want.analytics['public.history_state'] ?? []).map(
    (row) => ({ ...(row as object), completed_at: null, last_read_at: null }),
  );
  const numbers = (rows: typeof want) =>
    (rows.complaint.sequences as { name: string; value: string }[]).find(
      ({ name }) => name === 'public.complaint_number',
    );
  expect(numbers(want)?.value).toBe('100007');
  expect(numbers(have)?.value).toBe('110007');
  Object.assign(numbers(have) ?? {}, { value: '100007' });
  expect(want.complaint['public.complaint_log']?.length).toBeGreaterThan(3);
  expect(have).toEqual(want);
});

test('AC-01 invariant 7: the logs of the restored system cannot be changed', async () => {
  for (const [database, table] of [
    ['complaint', 'complaint_log'],
    ['identity', 'staff_audit_log'],
    ['catalog', 'catalog_audit_log'],
  ] as const) {
    await expect(target.data.sql(database, `DELETE FROM ${table}`), table).rejects.toThrow(
      'append-only',
    );
  }
});

test('AC-01 D-15: files have the same bytes and the right types; only the map can be read by anybody', async () => {
  const { s3, endpoint } = world.minio;
  const [media, tiles] = [`${target.name}-media`, `${target.name}-tiles`];
  const files = await objectsOf(s3, media);
  const maps = await objectsOf(s3, tiles);
  expect(bytesOnly(files)).toEqual(bytesOnly(await objectsOf(s3, source.data.buckets.media)));
  expect(bytesOnly(maps)).toEqual(bytesOnly(await objectsOf(s3, source.data.buckets.tiles)));
  for (const [key, { type }] of Object.entries(files ?? {})) {
    expect(type, key).toBe(key === `${video}/1/file` ? 'video/mp4' : 'image/jpeg');
  }
  expect(Object.keys(maps ?? {})).toHaveLength(2);
  for (const [key, { type, cache }] of Object.entries(maps ?? {})) {
    expect(type).toBe('application/vnd.pmtiles');
    expect(cache).toBe('public, max-age=31536000, immutable');
    expect((await fetch(`${endpoint}/${tiles}/${key}`)).status).toBe(200);
  }
  expect((await fetch(`${endpoint}/${media}/${world.d.evidence}/1/file`)).status).toBe(403);
});

test('AC-01 D-15: a media bucket that anybody could read before is private after the restore', async () => {
  const { s3, endpoint } = world.minio;
  const other = await world.target(source);
  const Bucket = `${other.name}-media`;
  await s3.send(new CreateBucketCommand({ Bucket }));
  await s3.send(new PutBucketPolicyCommand({ Bucket, Policy: publicReadPolicy(Bucket) }));
  const evidence = `${endpoint}/${Bucket}/${world.d.evidence}/1/file`;
  // Allowed to ask, and nothing there yet.
  expect((await fetch(evidence)).status).toBe(404);
  const { code, output } = await other.restore(set);
  expect(code, output).toBe(0);
  expect((await fetch(evidence)).status).toBe(403);
});

test('AC-01 D-14: all migrations of the code are there, nothing of the restore is left, the backup is unchanged', async () => {
  const known = await knownMigrations();
  for (const name of DATABASES) {
    const rows = await target.data.sql(
      name,
      'SELECT hash FROM drizzle.__drizzle_migrations ORDER BY id',
    );
    expect((rows as { hash: string }[]).map(({ hash }) => hash)).toEqual(known[name]);
  }
  const databases = await databasesOf(world.postgres.url('postgres'));
  expect(databases.filter((it) => /msrp_restore|closed/.test(it))).toEqual([]);
  expect(await treeOf(source.folder)).toEqual(folderBefore);
});

test('AC-02: the restored system is not empty any more', async () => {
  const { code, output } = await target.restore(set);
  expect(output).toContain(`Refused: the target is not empty (${target.name}_complaint)`);
  expect(code).toBe(2);
});

test('AC-01: the command of the repository passes the exit code on', async () => {
  const cwd = fileURLToPath(new URL('../../..', import.meta.url));
  const code = await new Promise((resolve) =>
    // Without a set nothing is read but the arguments.
    execFile('pnpm', ['--silent', 'backup:restore', randomUUID()], { cwd }, (error, stdout) =>
      resolve([error?.code, stdout.includes('pnpm backup:restore --set <name>')]),
    ),
  );
  expect(code).toEqual([2, true]);
});
