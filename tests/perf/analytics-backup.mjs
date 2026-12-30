// stage2-facts-backup, AC-NFR-01 (b): a backup of 100,000 complaints with their events and facts is
// checked with the default memory, restored, and `verify` ends within 2 minutes once the facts are
// built. Uses containers, databases and services of its own and removes them. Run it alone:
//   cd tests/perf && MEDIA_TOOLS_IMAGE=msrp-media-tools pnpm exec tsx analytics-backup.mjs
import { randomBytes, randomUUID } from 'node:crypto';
import { mkdir, stat } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { setTimeout as pause } from 'node:timers/promises';
import { DATABASES } from 'backup/src/domain/databases.ts';
import { until } from 'backup/test/support/containers.ts';
import { MIGRATE, withPool } from 'backup/test/support/data-d.ts';
import { Running } from 'backup/test/support/run.ts';
import { SystemWorld } from 'backup/test/support/system.ts';
import { fillHistory, makeForBackup } from './analytics-history-data.mjs';

const require = createRequire(new URL('../../tools/backup/package.json', import.meta.url));
const { CreateBucketCommand, PutObjectCommand } = require('@aws-sdk/client-s3');

const TOTAL = Number(process.env.TOTAL ?? 100_000);
const VERIFY_LIMIT_S = 120;
const results = {};
const wrong = [];
const seconds = (from) => Math.round((performance.now() - from) / 100) / 10;

const world = await SystemWorld.create();
/** One command of the tool, with the default memory of the check. */
async function tool(side, args, input) {
  const env = {
    ...{ ...side.env, BACKUP_DIR: join(world.folder, 'backups'), BACKUP_KEY: key },
    BACKUP_POSTGRES_CONTAINER: world.parts.postgres.name,
  };
  const envFile = `TOTP_ENCRYPTION_KEY=${totp.key}\nTOTP_KEY_ID=${totp.id}\n`;
  const startedAt = performance.now();
  const running = await Running.start(world.folder, args, env, world.ports, { envFile, input });
  const { code, output, maxRssMb } = await running.done;
  const [name] = args;
  results[`${name}, s`] = seconds(startedAt);
  results[`${name}, peak memory of the tool, MB`] = maxRssMb;
  if (code !== 0) wrong.push(`${name} ended with ${code}: ${output}`);
  return output;
}
const rowOf = (side, database, text) =>
  withPool(
    side.env[`${database.toUpperCase()}_DATABASE_URL`],
    async (pool) => (await pool.query(text)).rows[0],
  );
/** Starts the two services and waits until the history is read. */
async function read(side, label) {
  const startedAt = performance.now();
  await side.processes.startAll(['complaint', 'analytics']);
  await until(
    'the reading',
    async () =>
      (await rowOf(side, 'analytics', 'SELECT completed_at IS NOT NULL AS done FROM history_state'))
        .done,
    600_000,
  );
  results[label] = seconds(startedAt);
}

const key = randomBytes(32).toString('base64');
const totp = { key: randomBytes(32).toString('base64url'), id: '1' };
let isWatching = true;
let watcher;
try {
  await mkdir(join(world.folder, 'backups'), { mode: 0o700 });
  const source = await world.side('src', totp);
  for (const name of DATABASES) {
    await MIGRATE[name](source.env[`${name.toUpperCase()}_DATABASE_URL`]);
  }
  const { s3 } = world.parts.minio;
  for (const kind of ['media', 'tiles', 'uploads']) {
    await s3.send(new CreateBucketCommand({ Bucket: `src-${kind}` }));
  }

  /** The evidence as media-service has it: a row and two objects. */
  const store = (media) => async (built) => {
    const files = built.flatMap(({ complaint, files: own }) =>
      own.map(({ id, ownerId }) => ({ id, ownerId, complaint })),
    );
    await media.query(
      `INSERT INTO media (id, owner_type, owner_id, city_id, kind, status, size, limit_bytes, file_key,
         preview_key, created_at, upload_expires_at, completed_at, complaint_id, purpose, resolution_no)
       SELECT id, 'STAFF', "ownerId", "cityId", 'PHOTO', 'READY', 1000, 10485760, id || '/1/file',
         id || '/1/preview', now(), now(), now(), "complaintId", 'EVIDENCE', 1
       FROM jsonb_to_recordset($1::jsonb)
         AS t (id uuid, "ownerId" uuid, "cityId" uuid, "complaintId" uuid)`,
      [
        JSON.stringify(
          files.map(({ id, ownerId, complaint }) => ({
            ...{ id, ownerId, cityId: complaint.cityId, complaintId: complaint.id },
          })),
        ),
      ],
    );
    await Promise.all(
      files.flatMap(({ id }) =>
        ['file', 'preview'].map((name) => {
          const object = { Bucket: 'src-media', Key: `${id}/1/${name}` };
          return s3.send(new PutObjectCommand({ ...object, Body: randomBytes(1_000) }));
        }),
      ),
    );
  };
  const place = Object.fromEntries(
    ['unit', 'district', 'category', 'city', 'object'].map((name) => [name, randomUUID()]),
  );
  let startedAt = performance.now();
  results.events = await withPool(source.env.COMPLAINT_DATABASE_URL, (pool) =>
    withPool(source.env.MEDIA_DATABASE_URL, async (media) => {
      const client = await pool.connect();
      try {
        return await fillHistory(client, place, TOTAL, makeForBackup, store(media));
      } finally {
        client.release();
      }
    }),
  );
  results['filling, s'] = seconds(startedAt);
  await read(source, 'first reading, s');

  const peaks = {};
  watcher = withPool(world.parts.postgres.url('postgres'), async (pool) => {
    while (isWatching) {
      const { rows } = await pool.query(
        `SELECT backend_type AS type, count(*)::int AS n FROM pg_stat_activity
         WHERE application_name IN ('msrp-backup', 'pg_dump') GROUP BY backend_type`,
      );
      for (const { type, n } of rows) peaks[type] = Math.max(peaks[type] ?? 0, n);
      await pause(20);
    }
  });
  const created = await tool(source, ['create']);
  isWatching = false;
  await watcher;
  for (const [type, n] of Object.entries(peaks)) results[`create, peak of ${type}`] = n;
  const connections = peaks['client backend'];
  if (!(connections <= 8)) wrong.push(`${connections} connections, limit 8`);
  const set = /\b\d{8}T\d{6}Z\b/.exec(created)?.[0] ?? '';
  for (const name of ['analytics', 'complaint']) {
    const { size } = await stat(join(world.folder, 'backups/sets', set, `${name}.dump.enc`));
    results[`dump of ${name}, MB`] = Math.round(size / 100_000) / 10;
  }
  console.log(await tool(source, ['check']));
  await source.processes.stopAll();

  const target = await world.side('dst', totp, source);
  await tool(target, ['restore', '--set', set], `${set}\n`);
  await read(target, 'reading after the restore, s');
  const verified = await tool(target, ['verify', '--set', set]);
  console.log(verified);
  if (!verified.includes(`the statistics agree with ${TOTAL} complaints`))
    wrong.push('Not verified');
  if (results['verify, s'] > VERIFY_LIMIT_S) wrong.push(`verify took over ${VERIFY_LIMIT_S} s`);
} finally {
  isWatching = false;
  await watcher?.catch(() => undefined);
  await world.close();
}
console.table(results);
for (const line of wrong) console.error(line);
console.log(wrong.length === 0 ? 'PASSED' : 'FAILED');
process.exitCode = wrong.length === 0 ? 0 : 1;
