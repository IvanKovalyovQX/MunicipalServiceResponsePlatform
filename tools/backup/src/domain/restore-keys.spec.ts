import { randomBytes } from 'node:crypto';
import { expect, test } from 'vitest';
import { BackupKey } from './crypto.ts';
import { DATABASES, OLD_DATABASES, type Database } from './databases.ts';
import type { CheckRecord, Manifest } from './manifest.ts';
import { requireKnownMigrations, requireSameTotpKey } from './restore-keys.ts';
import { Settings } from './settings.ts';

const backupKey = new BackupKey(randomBytes(32));
const [kept, other] = [randomBytes(32), randomBytes(32)].map((it) => it.toString('base64url')) as [
  string,
  string,
];
const record = (key: string | null) =>
  ({ totpKeyFingerprint: key && backupKey.fingerprint(key) }) as CheckRecord;
const manifest = { totpKeyId: '1' } as Manifest;
const compare = (key: string, id: string, checked: string | null) => () =>
  requireSameTotpKey({ key, id }, record(checked), manifest, backupKey);

test('AC-03 D-12: the key in .env must be the proven one and have its ID', () => {
  expect(compare(kept, '1', kept)).not.toThrow();
  expect(compare(other, '1', kept)).toThrow('the 2FA key in .env is not the one of this backup');
  expect(compare(kept, '2', kept)).toThrow('the 2FA key in .env is not the one of this backup');
  // There was no secret to open, so there is nothing to compare.
  expect(compare(other, '2', null)).not.toThrow();
});

const env = { TOTP_ENCRYPTION_KEY: kept, TOTP_KEY_ID: '1' };
test('AC-03: the 2FA key of the restore comes from .env only', () => {
  expect(new Settings({}, env).servicesTotp).toEqual({ key: kept, id: '1' });
  expect(() => new Settings(env, {}).servicesTotp).toThrow('is not set in the .env file');
  expect(() => new Settings({}, { ...env, TOTP_ENCRYPTION_KEY: 'short' }).servicesTotp).toThrow(
    'must hold 32 bytes',
  );
});

test.each(['TOTP_ENCRYPTION_KEY', 'TOTP_KEY_ID'])(
  'AC-03: another %s in the terminal is refused, the same one is not',
  (name) => {
    expect(() => new Settings({ [name]: other }, env).requireNoOtherTotp()).toThrow(
      `Refused: ${name} in this terminal differs from .env. Run: unset ${name}`,
    );
    expect(() => new Settings(env, env).requireNoOtherTotp()).not.toThrow();
    expect(() => new Settings({}, env).requireNoOtherTotp()).not.toThrow();
  },
);

test('AC-03: a migration that the code does not have is refused with the commit to use', () => {
  const each = <T>(value: (name: Database) => T) =>
    Object.fromEntries(DATABASES.map((name) => [name, value(name)])) as Record<Database, T>;
  const made = (hash: string) =>
    ({
      databases: each((name) => ({ migrations: [{ hash: name === 'media' ? hash : 'a' }] })),
      git: { commit: 'abc123', hasLocalChanges: false },
    }) as unknown as Manifest;
  const known = each(() => ['a', 'b']);
  const { analytics, ...databases } = made('b').databases;
  expect(Object.keys(databases)).toEqual([...OLD_DATABASES]);
  expect(analytics).toBeDefined();
  expect(() => requireKnownMigrations({ ...made('b'), databases }, known)).not.toThrow();
  expect(() => requireKnownMigrations(made('b'), known)).not.toThrow();
  expect(() => requireKnownMigrations(made('c'), known)).toThrow(
    'Refused: this backup was made by newer code (media). Use commit abc123',
  );
});
