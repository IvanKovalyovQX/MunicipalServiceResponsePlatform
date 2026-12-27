/*
 * A disposable system for people and agents who try the backup commands:
 *   pnpm --filter backup test:stack up <name> <folder> [--ages 45,40] [--large]
 *   pnpm --filter backup test:stack down <name>
 * `up` starts PostgreSQL and MinIO of its own, fills them with invented data and writes two files
 * into the folder: `.env` for a copy of the repository, and `keys.sh` with the keys to export.
 */
import { randomBytes } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { isAbsolute, join } from 'node:path';
import { parseArgs } from 'node:util';
import { CreateBucketCommand } from '@aws-sdk/client-s3';
import { DATABASES, type Database } from '../../src/domain/databases.ts';
import { docker, PREFIX, startMinio, startPostgres } from './containers.ts';
import { DataD, MIGRATE, withPool, type Urls } from './data-d.ts';
import { fillLarge } from './large-data.ts';
import { Running } from './run.ts';

const DAY = 24 * 60 * 60 * 1000;
const { values, positionals } = parseArgs({
  args: process.argv.slice(2).filter((it) => it !== '--'),
  options: { ages: { type: 'string', default: '' }, large: { type: 'boolean', default: false } },
  allowPositionals: true,
});
const [action, name = '', folder = ''] = positionals;
if (!/^[a-z][a-z0-9-]{1,20}$/.test(name)) throw new Error('A name of small letters is needed');

if (action === 'up') await up();
else if (action === 'down') await down();
else throw new Error('Use up or down');

async function up(): Promise<void> {
  if (!isAbsolute(folder)) throw new Error('An absolute folder is needed');
  await mkdir(join(folder, 'backups'), { recursive: true, mode: 0o700 });
  const options = { isKept: true };
  const [postgres, minio] = await Promise.all([
    startPostgres(`${PREFIX}${name}-pg`, [], options),
    startMinio(`${PREFIX}${name}-s3`),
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
  const lines = (all: Record<string, string>, before = '') =>
    Object.entries(all)
      .map(([key, value]) => `${before}${key}=${value}\n`)
      .join('');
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

/** Only the two containers of this name. The folder stays. */
async function down(): Promise<void> {
  for (const part of ['pg', 's3']) {
    await docker('rm', '-f', '-v', `${PREFIX}${name}-${part}`);
  }
  console.log('Removed');
}
