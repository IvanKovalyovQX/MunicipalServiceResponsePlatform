import { randomBytes } from 'node:crypto';
import { expect, test } from 'vitest';
import { Failure } from './failure.ts';
import { Settings, type Values } from './settings.ts';

const KEY = randomBytes(32).toString('base64');
const SOURCE = {
  ...Object.fromEntries(
    ['COMPLAINT', 'IDENTITY', 'CATALOG', 'GEO', 'MEDIA', 'NOTIFICATION', 'ANALYTICS'].map(
      (name) => [
        ...[
          `${name}_DATABASE_URL`,
          `postgres://user:very-secret@127.0.0.1:1/${name.toLowerCase()}`,
        ],
      ],
    ),
  ),
  ...{ S3_ENDPOINT: 'http://127.0.0.1:2', S3_REGION: 'r', S3_ACCESS_KEY: 'a', S3_SECRET_KEY: 's' },
  ...{ MEDIA_BUCKET: 'm', TILES_BUCKET: 't', TOTP_KEY_ID: '1' },
} as Values;

const refusal = (work: () => unknown): string => {
  try {
    work();
  } catch (error) {
    if (error instanceof Failure && error.exitCode === 2) return error.message;
    throw error;
  }
  return 'accepted';
};
const settings = (env: Values, file: Values = {}) => new Settings(env, file);

test.each([
  ['missing', undefined],
  ['empty', ''],
  ['of 16 bytes', randomBytes(16).toString('base64')],
  ['of 33 bytes', randomBytes(33).toString('base64')],
  ['not base64', 'not a key at all, but forty-four letters...='],
  ['in hex', randomBytes(32).toString('hex')],
])('AC-05 D-6: a backup key that is %s is refused by name, without its value', (_, value) => {
  const message = refusal(() => settings({ BACKUP_KEY: value }).backupKey);
  expect(message).toContain('BACKUP_KEY');
  if (value) expect(message).not.toContain(value);
  expect(refusal(() => settings({ BACKUP_KEY: KEY }).backupKey)).toBe('accepted');
});

test('AC-05 D-6: BACKUP_KEY in the env file is refused, also when it is in the environment too', () => {
  for (const env of [{}, { BACKUP_KEY: KEY }]) {
    const message = refusal(() => settings(env, { BACKUP_KEY: KEY }));
    expect(message).toContain('BACKUP_KEY must not be in the .env file');
    expect(message).not.toContain(KEY);
  }
});

test('AC-05 D-6: the 2FA key of the env file is not used', () => {
  const TOTP_ENCRYPTION_KEY = randomBytes(32).toString('base64url');
  const message = refusal(() => settings({}, { TOTP_ENCRYPTION_KEY }).totpKey);
  expect(message).toContain('TOTP_ENCRYPTION_KEY');
  expect(message).not.toContain(TOTP_ENCRYPTION_KEY);
  expect(settings({ TOTP_ENCRYPTION_KEY }).totpKey).toBe(TOTP_ENCRYPTION_KEY);
  expect(refusal(() => settings({ TOTP_ENCRYPTION_KEY: 'short' }).totpKey)).toContain('32 bytes');
});

test.each(['0', '3651', '1.5', '-1', 'text', '', ' 5', '1e2'])(
  'AC-05 D-4: a retention of %j days is refused',
  (value) => {
    expect(refusal(() => settings({ BACKUP_RETENTION_DAYS: value }).retentionDays)).toBe(
      'BACKUP_RETENTION_DAYS must be a whole number from 1 to 3650',
    );
  },
);

test('AC-05 D-4: a retention from 1 to 3650 days is taken, 30 is the default', () => {
  expect(settings({ BACKUP_RETENTION_DAYS: '1' }).retentionDays).toBe(1);
  expect(settings({ BACKUP_RETENTION_DAYS: '3650' }).retentionDays).toBe(3650);
  expect(settings({}).retentionDays).toBe(30);
});

test('AC-05 P-8: the memory of the check starts at 512 MB', () => {
  expect(refusal(() => settings({ BACKUP_CHECK_MEMORY_MB: '511' }).checkMemoryMb)).toContain('512');
  expect(settings({ BACKUP_CHECK_MEMORY_MB: '512' }).checkMemoryMb).toBe(512);
  expect(settings({}).checkMemoryMb).toBe(4096);
});

test('AC-05: the environment wins over the env file', () => {
  const file = { BACKUP_RETENTION_DAYS: '10', BACKUP_DIR: '/from/file' };
  expect(settings({ BACKUP_RETENTION_DAYS: '20' }, file).retentionDays).toBe(20);
  expect(settings({}, file).retentionDays).toBe(10);
  expect(settings({ BACKUP_DIR: '/from/env' }, file).folder).toBe('/from/env');
  expect(settings({}, file).folder).toBe('/from/file');
  expect(settings({}).folder).toBeNull();
});

test('AC-05: a missing or wrong setting of the source is named without its value', () => {
  expect(settings(SOURCE).source).toMatchObject({ container: 'msrp-postgres-1', totpKeyId: '1' });
  for (const name of Object.keys(SOURCE)) {
    const message = refusal(() => settings({ ...SOURCE, [name]: undefined }).source);
    expect(message).toBe(`${name} is not set`);
  }
  for (const over of [
    { GEO_DATABASE_URL: 'very-secret' },
    { S3_ENDPOINT: 'ftp://very-secret' },
    { BACKUP_POSTGRES_CONTAINER: '--privileged very-secret' },
    { BACKUP_DIR: 'very-secret/relative' },
  ]) {
    const wrong = settings({ ...SOURCE, ...over });
    const message = refusal(() => [wrong.source, wrong.folder]);
    expect(message).toContain(Object.keys(over)[0]);
    expect(message).not.toContain('very-secret');
  }
});
