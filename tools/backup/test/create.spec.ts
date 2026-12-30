import { execFileSync } from 'node:child_process';
import { stat } from 'node:fs/promises';
import { join } from 'node:path';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { DATABASES } from '../src/domain/databases.ts';
import { CANARY } from './support/data-d.ts';
import { DatabaseGate, StorageGate } from './support/gates.ts';
import { allPassBut, verdicts } from './support/lines.ts';
import { filesOf } from './support/needles.ts';
import { addF, buildFacts } from './support/statistics.ts';
import { World } from './support/world.ts';

let world: World;
beforeAll(async () => {
  world = await World.create();
});
afterAll(() => world?.close());

const modeOf = async (path: string) => ((await stat(path)).mode & 0o777).toString(8);

test('AC-01 NFR-07: a set with seven dumps, the files and the map archives, private under any umask', async () => {
  const it = await world.case();
  await addF(it);
  await buildFacts(it);
  const gate = await StorageGate.open(world.minio.port, 'nothing is held');
  world.ports.add(gate.port);
  const umask = process.umask(0);
  const running = await it
    .start('create', { env: { S3_ENDPOINT: `http://127.0.0.1:${gate.port}` } })
    .finally(() => process.umask(umask));
  const { code, output } = await running.done;
  await gate.close();

  expect(output).toMatch(/^Source: container .*, databases .*_analytics$/m);
  expect(output).toContain('Run: pnpm backup:check');
  expect(code).toBe(0);
  const [set = ''] = await it.sets();
  expect(set).toMatch(/^\d{8}T\d{6}Z$/);
  expect(output).toMatch(new RegExp(`Backup ${set} finished in \\d+ s\\. Data time .* UTC\\.`));
  expect(output).toMatch(/Databases 7, files 12 \(0 reused\), .* Folder /);

  const { report, evidence, unattached, mapKeys } = world.d;
  const more = (await it.data.sql('media', 'SELECT id FROM media WHERE id <> ALL ($1)', [
    [report, evidence, unattached],
  ])) as { id: string }[];
  expect(more).toHaveLength(2);
  const ids = [report, evidence, unattached, ...more.map(({ id }) => id)];
  const expected = ids.flatMap((id) => [...[`${id}/1/file`, `${id}/1/preview`]]);
  const manifest = await it.manifest();
  expect(manifest.files.map(({ key }) => key).sort()).toEqual([...expected, ...mapKeys].sort());
  expect(await it.storedFiles()).toHaveLength(12);
  const files = await filesOf(it.folder);
  expect(files.filter((path) => path.endsWith('.dump.enc'))).toHaveLength(7);
  expect(files).toContain(join(it.folder, 'sets', set, 'analytics.dump.enc'));
  const { rows } = manifest.databases.analytics ?? {};
  expect(rows).toMatchObject({
    ...{ 'public.complaint_fact': 5, 'public.complaint_closing': 3, 'public.history_state': 1 },
  });

  const checked = await it.run('check');
  expect(verdicts(checked.output)).toEqual(allPassBut());
  expect(checked.output).toContain('PASS Databases (7');
  expect(checked.code).toBe(0);

  for (const path of files) expect(await modeOf(path), path).toBe('600');
  for (const name of ['', 'files', 'sets', `sets/${set}`]) {
    expect(await modeOf(join(it.folder, name)), name).toBe('700');
  }
  // The upload is there, and the tool never asked for it or its bucket.
  expect(gate.requests.length).toBeGreaterThan(8);
  expect(gate.requests.filter((line) => line.includes('uploads'))).toEqual([]);
});

test('AC-01 4.7: the manifest records what a later restore needs', async () => {
  const it = await world.case();
  await it.data.sql(
    'identity',
    `INSERT INTO citizen (id, deleted_at) VALUES (gen_random_uuid(), '2026-12-01T00:00:00Z')`,
  );
  expect((await it.run('create')).code).toBe(0);
  const manifest = await it.manifest();
  expect(manifest.git?.commit).toMatch(/^[0-9a-f]{40}$/);
  expect(manifest).toMatchObject({
    ...{ version: 2, totpKeyId: '1', removed: [], missing: [] },
    deletedAccounts: { count: 1, latest: '2026-12-01T00:00:00.000Z' },
  });
  const { complaint, geo } = manifest.databases;
  expect(complaint.rows['public.complaint']).toBe(2);
  expect(complaint.serverVersion).toMatch(/^18\.1/);
  expect(complaint.migrations.length).toBeGreaterThan(1);
  expect(complaint.sequences['public.complaint_log_id_seq']).toBeGreaterThan(0);
  expect(geo.extensions.postgis).toMatch(/^3\.6/);
  const times = DATABASES.map((name) => manifest.databases[name]?.takenAt);
  expect(times).toHaveLength(7);
  expect(times).not.toContain(undefined);
  expect(times).toEqual([...times].sort());
});

test('AC-01 NFR-07: a second run copies only new and changed files', async () => {
  const it = await world.case();
  expect((await it.run('create')).code).toBe(0);
  const before = await it.storedFiles();
  const added = await it.data.addPhoto();
  // The same name and size with other content, as after an outage of media-service.
  const changed = `${world.d.unattached}/1/file`;
  await it.data.put(it.data.buckets.media, changed, Buffer.alloc(4_000, 'x'));

  const { code, output } = await it.run('create', { now: new Date(Date.now() + 5_000) });
  expect(code).toBe(0);
  expect(output).toContain('files 10 (7 reused)');
  const after = await it.storedFiles();
  expect(after).toEqual(expect.arrayContaining(before));
  expect(after).toHaveLength(before.length + 3);
  const names = new Map((await it.manifest()).files.map((file) => [file.key, file.storedName]));
  for (const key of [changed, `${added}/1/file`, `${added}/1/preview`]) {
    expect(before).not.toContain(names.get(key));
  }
});

test('AC-01 4.3: a second run in the same second fails and changes nothing', async () => {
  const it = await world.case();
  const now = new Date('2026-12-27T10:15:00.000Z');
  expect((await it.run('create', { now })).code).toBe(0);
  expect(await it.sets()).toEqual(['20261227T101500Z']);
  const files = await filesOf(it.folder);
  const { code, output } = await it.run('create', { now: new Date('2026-12-27T10:15:00.999Z') });
  expect(output).toContain('a backup 20261227T101500Z already exists');
  expect(code).toBe(1);
  expect(await filesOf(it.folder)).toEqual(files);
});

test('AC-01 NFR-07: the dump of geo has the import table without its rows', async () => {
  const it = await world.case();
  expect(await it.data.sql('geo', 'SELECT 1 FROM osm_import.object')).toHaveLength(3);
  expect((await it.run('create')).code).toBe(0);
  const list = execFileSync('docker', ['exec', '-i', world.postgres.id, 'pg_restore', '-l'], {
    ...{ input: await it.dump('geo'), encoding: 'utf8' },
  });
  expect(list).toMatch(/ TABLE osm_import object /);
  expect(list).toMatch(/ TABLE DATA public map_release /);
  expect(list).not.toMatch(/ TABLE DATA osm_import /);
});

test('AC-01 invariant 1: a complaint closed while the snapshots open stays restorable', async () => {
  const it = await world.case();
  const gate = await DatabaseGate.open(world.postgres.port, 'REPEATABLE READ');
  world.ports.add(gate.port);
  const name = new URL(it.data.urls.complaint).pathname.slice(1);
  const running = await it.start('create', {
    env: { COMPLAINT_DATABASE_URL: world.postgres.url(name, gate.port) },
  });
  await gate.gate.arrived(1, 30_000);
  const evidence = await it.data.close(world.d.open);
  gate.gate.release();
  expect((await running.done).code).toBe(0);
  await gate.close();

  // The closing is in the backup, so its evidence has to be there too.
  expect((await it.dump('complaint')).length).toBeGreaterThan(0);
  expect((await it.manifest()).files.map(({ key }) => key)).toContain(`${evidence}/1/file`);
  const { code, output } = await it.run('check');
  expect(verdicts(output)).toEqual(allPassBut());
  expect(output).toContain('PASS Evidence (2 closed complaints)');
  expect(code).toBe(0);
  expect(output).not.toContain(CANARY.text);
});
