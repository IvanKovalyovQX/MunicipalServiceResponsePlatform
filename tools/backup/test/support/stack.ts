/*
 * A disposable system for people and agents who try the backup commands:
 *   pnpm --filter backup test:stack up <name> <folder> [--ages 45,40] [--large]
 *   pnpm --filter backup test:stack up <name> <folder> --system [--variant losses] [--ages 2]
 *   pnpm --filter backup test:stack up <name> <folder> --system --from <folder of another one>
 *   pnpm --filter backup test:stack start <name> <folder> [--code <folder of another copy>]
 *   pnpm --filter backup test:stack stop <name> <folder>
 *   pnpm --filter backup test:stack down <name> [<folder>]
 * `up` starts PostgreSQL and MinIO of its own, fills them with invented data and writes two files
 * into the folder: `.env` for a copy of the repository, and `keys.sh` with the keys to export.
 * With `--system` it builds the whole platform, saves it, and leaves an empty target for a restore.
 * Then `people.md` tells who is in the backup, and `start` runs the services on the target: those of
 * this copy of the repository, or with `--code` those of another one, for example an older version.
 */
import { randomBytes } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { isAbsolute, join } from 'node:path';
import { parseArgs } from 'node:util';
import { CreateBucketCommand } from '@aws-sdk/client-s3';
import { DATABASES, type Database } from '../../src/domain/databases.ts';
import { PREFIX, startMinio, startPostgres } from './containers.ts';
import { DataD, MIGRATE, withPool, type Urls } from './data-d.ts';
import { fillLarge } from './large-data.ts';
import { Running } from './run.ts';
import { downSystem, lines, startServices, stopServices, upSystem } from './stack-system.ts';

const DAY = 24 * 60 * 60 * 1000;
const { values, positionals } = parseArgs({
  args: process.argv.slice(2).filter((it) => it !== '--'),
  options: {
    ...{ ages: { type: 'string', default: '' }, large: { type: 'boolean', default: false } },
    ...{ system: { type: 'boolean', default: false }, from: { type: 'string' } },
    ...{ variant: { type: 'string', default: 'platform' }, code: { type: 'string' } },
  },
  allowPositionals: true,
});
const [action, name = '', folder = ''] = positionals;
if (!/^[a-z][a-z0-9-]{1,20}$/.test(name)) throw new Error('A name of small letters is needed');

if (action !== 'down' && !isAbsolute(folder)) throw new Error('An absolute folder is needed');
if (action !== 'start' && values.code !== undefined) throw new Error('--code is for start only');
if (action === 'up' && values.system) await upWhole();
else if (action === 'up') await up();
else if (action === 'start') await startServices(name, folder, values.code);
else if (action === 'stop') await stopServices(folder);
else if (action === 'down') await down();
else throw new Error('Use up, start, stop or down');

async function upWhole(): Promise<void> {
  if (!['platform', 'losses'].includes(values.variant)) throw new Error('An unknown variant');
  await mkdir(folder, { recursive: true, mode: 0o700 });
  const olderDays = Number(values.ages) || undefined;
  await upSystem(name, folder, { variant: values.variant, olderDays, from: values.from });
  // Connections to the containers that stay would keep this program alive.
  process.exit(0);
}

async function up(): Promise<void> {
  await mkdir(join(folder, 'backups'), { recursive: true, mode: 0o700 });
  const options = { isKept: true };
  const [postgres, minio] = await Promise.all([
    startPostgres(`${PREFIX}${name}-pg`, [], options),
    startMinio(`${PREFIX}${name}-s3`, options),
  ]);
  const urls = Object.fromEntries(DATABASES.map((it) => [it, postgres.url(it)])) as Urls;
  for (const database of DATABASES) {
    await withPool(postgres.url('postgres'), (pool) => pool.query(`CREATE DATABASE ${database}`));
    await MIGRATE[database](urls[database]);
  }
  const buckets = { media: 'media-files', tiles: 'map-tiles' };
  for (const Bucket of [...Object.values(buckets), 'media-uploads']) {
    await minio.s3.send(new CreateBucketCommand({ Bucket }));
  }
  const totpKey = randomBytes(32).toString('base64url');
  const backupKey = randomBytes(32).toString('base64');
  const data = new DataD(urls, minio.s3, buckets);
  await data.fill(totpKey);
  if (values.large) await fillLarge(data, totpKey);

  const settings: Record<string, string> = {
    ...Object.fromEntries(
      DATABASES.map((it: Database) => [`${it.toUpperCase()}_DATABASE_URL`, urls[it]]),
    ),
    ...{ S3_ENDPOINT: minio.endpoint, S3_REGION: 'us-east-1', TOTP_KEY_ID: '1' },
    ...{ S3_ACCESS_KEY: minio.accessKeyId, S3_SECRET_KEY: minio.secretAccessKey },
    ...{ MEDIA_BUCKET: buckets.media, TILES_BUCKET: buckets.tiles },
    ...{ MEDIA_UPLOAD_BUCKET: 'media-uploads', BACKUP_DIR: join(folder, 'backups') },
    ...{ BACKUP_POSTGRES_CONTAINER: postgres.name, BACKUP_CHECK_MEMORY_MB: '1024' },
  };
  const keys = { BACKUP_KEY: backupKey, TOTP_ENCRYPTION_KEY: totpKey };
  // The services keep the 2FA key in `.env`. The check must not take it from there.
  const env = { ...settings, TOTP_ENCRYPTION_KEY: totpKey };
  await writeFile(join(folder, '.env'), lines(env), { mode: 0o600 });
  await writeFile(join(folder, 'keys.sh'), lines(keys, 'export '), { mode: 0o600 });

  const ports = new Set([postgres.port, minio.port]);
  const runs = join(folder, 'runs');
  await mkdir(runs);
  for (const days of values.ages.split(',').filter(Boolean).map(Number)) {
    const now = new Date(Date.now() - days * DAY);
    const run = await Running.start(runs, ['create'], { ...settings, ...keys }, ports, { now });
    const { code, output } = await run.done;
    if (code !== 0) throw new Error(output);
  }
  minio.s3.destroy();
  console.log(`Ready. Settings: ${join(folder, '.env')}. Keys: ${join(folder, 'keys.sh')}`);
}

/** Only what has this name. The folder stays. */
async function down(): Promise<void> {
  if (folder) await stopServices(folder);
  await downSystem(name);
  console.log('Removed');
}
